import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { Detector } from './detector.ts';
import { FAULTS, KNOCKS, record, vibration } from './signal.ts';
import type { Result } from './proof.ts';

const dir = path.resolve(__dirname, '../../../../firmware/fault-detector'), source = fs.readFileSync(path.join(dir, 'detector.gen.c'), 'utf8'), result = JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')) as Result, d = new Detector(source);
describe('the detector', () => {
  it('names clear damage at every speed, and stays calm about healthy motors', () => {
    let wrong = 0, n = 0;
    FAULTS.forEach(fault => { for (let i = 0; i < 12; i++) { n++; const speed = 18 + i * 1.2; if (d.hear(record({ fault, damage: fault === 'healthy' ? 0 : .8, speed, noise: .2, seed: 900 + i }), speed).fault !== fault) wrong++; } });
    expect(n).toBe(48); expect(wrong).toBeLessThanOrEqual(1);
  }, 30000);
  it('reads the C code the same with Linux and with Windows line endings', () => {
    const unix = source.replace(/\r/g, ''), x = record({ fault: 'outer', damage: .8, speed: 25, noise: .2, seed: 7 });
    expect(new Detector(unix.replace(/\n/g, '\r\n')).hear(x, 25)).toEqual(new Detector(unix).hear(x, 25));
  }, 30000);
  it('sees the knocks where the geometry of the bearing puts them', () => {
    const r = d.hear(record({ fault: 'outer', damage: 1, speed: 25, noise: 0, seed: 4 }), 25).rhythm, at = Math.round(KNOCKS.outer / .25) - 1;
    expect(r.indexOf(Math.max(...r.slice(2, 20)))).toBe(at);
  });
  it('gives the same scores as the compiled C program', () => {
    for (const s of result.samples.slice(0, 20)) { const [k, damage, speed, noise, seed] = s.motor as [number, number, number, number, number]; expect(new Detector(source).hear(record({ fault: FAULTS[k]!, damage, speed, noise, seed }), speed).scores).toEqual(s.scores); }
  }, 30000);
  it('was built from the C file that is in the repository', () => {
    const plain = fs.readFileSync(path.join(dir, 'detector.c'), 'utf8').replace(/\r\n/g, '\n'), [a, b] = plain.split('/*WEIGHTS*/') as [string, string], gen = source.replace(/\r\n/g, '\n');
    expect(gen.startsWith(a)).toBe(true); expect(gen.endsWith(b)).toBe(true);
  });
  it('makes the same motor from the same number', () => { const m = { fault: 'inner' as const, damage: .5, speed: 22, noise: .5, seed: 3 }; expect([...vibration(m)(500)]).toEqual([...vibration(m)(500)]); });
});
