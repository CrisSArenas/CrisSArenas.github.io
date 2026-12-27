import { describe, expect, it } from 'vitest';
import { Program } from './tinyc.ts';

const run = (body: string, args: number[] = [], sig = 'int32_t f(int32_t a, int32_t b)') => new Program(`${sig} { ${body} }`, {}).call('f', args);
describe('C on a small machine', () => {
  it('overflows exactly like the real types', () => {
    expect(run('uint16_t x = 65535; x++; return x;')).toBe(0); expect(run('int16_t x = 32767; x = x + 1; return x;')).toBe(-32768); expect(run('uint8_t x = 250; x += 10; return x;')).toBe(4);
    expect(run('uint16_t now = 5, then = 65530; return (uint16_t)(now - then);')).toBe(11); expect(run('uint16_t now = 5, then = 65530; return now - then;')).toBe(-65525); expect(run('uint32_t x = 0; x--; return x > 5;')).toBe(1);
  });
  it('follows the rules of C for mixed types', () => {
    expect(run('return a / b;', [7, 2])).toBe(3); expect(run('return -7 / 2;')).toBe(-3); expect(run('return -7 % 3;')).toBe(-1); expect(run('float x = 7; return (int32_t)(x / 2 * 10);')).toBe(35); expect(run('return (int32_t)-2.7f;')).toBe(-2); expect(run('return (1 << 4) | 3;')).toBe(19); expect(run('return a > 3 ? 10 : 20;', [4])).toBe(10); expect(run('return -1 < 1u;')).toBe(0);
  });
  it('runs loops, arrays, functions and globals', () => {
    const p = new Program('#define N 4\nstatic int16_t t[N] = {4, 1, 3, 2}; uint8_t n = 0;\nstatic int sum(void) { int s = 0; for (int i = 0; i < N; i++) { if (t[i] == 3) continue; s += t[i]; } return s; }\nint go(int k) { n++; while (k > 0) { k -= 2; if (k == 1) break; } return sum() * 10 + k; }', {});
    expect(p.call('go', [5])).toBe(71); p.call('go', [4]); expect(p.read('n')).toBe(2);
  });
  it('reports what a compiler or a board would report', () => {
    expect(() => run('return c;')).toThrow(/"c" is not declared/); expect(() => run('return a')).toThrow(/expected ";"/); expect(() => run('while (1) { }')).toThrow(/does not end/); expect(() => run('int16_t t[2]; return t[a];', [2])).toThrow(/outside/); expect(() => run('return 1 / 0;')).toThrow(/zero/);
  });
});
