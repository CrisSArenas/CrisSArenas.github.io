import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { META, TRUSTED, best, fingerprint, infer, requant, toDigits } from './engine';
import raw from './model.json';

const ref = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../tools/edge-ai/model.json'), 'utf8')) as { tests: { x: number[]; y: number; out: number[] }[] };

describe('the 8-bit network', () => {
  it('matches the Python reference bit for bit on every test image', () => {
    let right = 0;
    for (const t of ref.tests) { const { scores } = infer(t.x); expect(scores).toEqual(t.out); if (best(scores) === t.y) right++; }
    expect(ref.tests).toHaveLength(META.test);
    expect(right / ref.tests.length).toBeCloseTo(META.int8Acc, 10);
  });
  it('rejects a model with a single changed weight', () => {
    expect(TRUSTED).toBe(true);
    const l = structuredClone(raw.layers); l.f1.b[3] += 1;
    expect(fingerprint(l)).not.toBe(raw.sha256);
  });
  it('rounds exactly like 64-bit integer arithmetic', () => {
    let a = 11; const rnd = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
    for (let i = 0; i < 5000; i++) {
      const acc = Math.round((rnd() - .5) * 2 ** 25), m = 2 ** 30 + Math.floor(rnd() * 2 ** 30), s = 32 + Math.floor(rnd() * 14);
      expect(requant(acc, m, s)).toBe(Number((BigInt(acc) * BigInt(m) + (1n << BigInt(s - 1))) >> BigInt(s)));
    }
  });
  it('prepares a drawing the way the dataset was made', () => {
    expect(toDigits(new Uint8Array(4096), 64)).toBeNull();
    const ink = new Uint8Array(4096); for (let y = 8; y < 56; y++) for (let x = 30; x < 35; x++) ink[y * 64 + x] = 1; /* a vertical bar */
    const d = toDigits(ink, 64)!;
    expect(d).toHaveLength(64);
    expect(Math.max(...d)).toBeLessThanOrEqual(16);
    expect(best(infer(d).scores)).toBe(1);
  });
});
