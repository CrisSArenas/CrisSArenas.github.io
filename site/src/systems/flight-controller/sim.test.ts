import { describe, expect, it } from 'vitest';
import { interpret, load, trace, translate, type Chip } from './chip.ts';
import { SOURCE, checked, fingerprint, gyros, pushes, silence, starts } from './proof.ts';
import { GEAR, HEIGHT, MODE, RUN, WHY, flying, random, ready } from './sim.ts';

const motors = (c: Chip) => [0, 1, 2, 3].map(i => c.read('motor', i));
const c = (body: string, args: number[] = [], sig = 'int32_t f(int32_t a, int32_t b)') => load(`${sig} { ${body} }`).call('f', args);

describe('C in the browser', () => {
  it('overflows and converts like a real chip', () => {
    expect(c('uint16_t x = 65535; x++; return x;')).toBe(0); expect(c('int16_t x = 32767; x = x + 1; return x;')).toBe(-32768); expect(c('uint8_t x = 250; x += 10; return x;')).toBe(4);
    expect(c('uint16_t now = 5, then = 65530; return (uint16_t)(now - then);')).toBe(11); expect(c('uint32_t x = 0; x--; return x > 5;')).toBe(1); expect(c('return -1 < 1u;')).toBe(0);
    expect(c('return a / b;', [7, 2])).toBe(3); expect(c('return -7 / 2;')).toBe(-3); expect(c('return -7 % 3;')).toBe(-1); expect(c('float x = 7; return (int32_t)(x / 2 * 10);')).toBe(35); expect(c('return (int32_t)-2.7f;')).toBe(-2); expect(c('return (1 << 4) | 3;')).toBe(19);
    expect(c('int32_t x = 5; int32_t y = x++; return y * 10 + x;')).toBe(56); expect(c('return a > 3 ? 10 : 20;', [4])).toBe(10); expect(c('return a * b;', [123456789, 1000])).toBe(Math.imul(123456789, 1000));
    expect(load('float f(float x) { return x * 0.1f; }').call('f', [3])).toBe(Math.fround(3 * Math.fround(.1)));
  });
  it('reports mistakes instead of guessing', () => {
    expect(() => c('return c;')).toThrow(/"c" is not declared/); expect(() => c('return a')).toThrow(/expected ";"/); expect(() => c('int16_t t[2]; return t[a];', [2])).toThrow(/outside/); expect(() => c('return 1 / 0;')).toThrow(/zero/); expect(() => c('return f(a, b);')).toThrow(/calls itself/);
  });
  it('gives the same bits as the interpreter, run after run', () => {
    const pair = (o: Chip, p: Chip): Chip => ({ call: (n, a) => { o.call(n, a); p.call(n, a); return 0; }, read: (n, i) => { const x = o.read(n, i); if (!Object.is(x, p.read(n, i))) throw new Error(`${n} differs`); return x; } });
    const f = ready(pair(load(SOURCE), interpret(SOURCE)), 4);
    f.takeOff(); f.run(2.6); f.push([.41, .1, .37], [10, -30, 10], .1); f.run(.6); f.failGyro(0, 'wrong'); f.run(.4);
    for (const n of ['up', 'rate', 'bias', 'trim', 'speed']) for (let i = 0; i < 3; i++) f.chip.read(n, i);
    for (const n of ['height', 'climb', 'thrust', 'mode', 'reason', 'alive', 'late_points']) f.chip.read(n);
    expect(f.mode).toBe(MODE.land);
  }, 30000);
  it('notes which lines have run, without changing the result', () => {
    const t = trace(SOURCE), a = ready(load(SOURCE, t), 2), b = ready(SOURCE, 2), line = (s: string) => SOURCE.split('\n').findIndex(l => l.includes(s)) + 1;
    for (const f of [a, b]) { f.takeOff(); f.run(3); }
    expect(motors(a.chip)).toEqual(motors(b.chip));
    expect(t.seen[line('mode = HOLD; reason = BY_RADIO;')]).toBe(0);
    t.run[0] = 7; a.run(.01); expect(t.seen[line('turn[i] = RATE_P')]).toBe(7);
    a.radio = false; a.run(.5); expect(t.seen[line('mode = HOLD; reason = BY_RADIO;')]).toBe(7);
  });
  it('was compared with a C compiler, and has not changed since', () => {
    const r = checked();
    expect(r.source).toBe(fingerprint()); expect(r.different).toBe(0); expect(r.calls).toBeGreaterThan(100000);
    expect(translate(SOURCE).js).not.toMatch(/undefined|NaN/);
  });
});

describe('the firmware', () => {
  it('hovers where the pilot wants it, and is quiet', () => {
    const f = flying(SOURCE, 5, 6), m: number[] = []; let far = 0;
    for (let i = 0; i < 4000; i++) { f.update(RUN); m.push(f.chip.read('motor', 0)); far = Math.max(far, Math.hypot(f.p[0], f.p[2]), Math.abs(f.height - HEIGHT)); }
    const mean = m.reduce((a, b) => a + b) / m.length;
    expect(far).toBeLessThan(.35); expect(Math.sqrt(m.reduce((a, b) => a + (b - mean) ** 2, 0) / m.length)).toBeLessThan(25);
  });
  it('catches every shove', () => { const r = pushes(60); expect(r.caught).toBe(60); expect(r.slowest).toBeLessThan(1.5); }, 30000);
  it('keeps its margin: half the gain and twice the gain still fly', () => {
    for (const k of [.5, 2]) { const f = flying(SOURCE.replace(/(#define RATE_[PID]\s+)([\d.]+)f/g, (_, a, b) => `${a}${(Number(b) * k).toFixed(6)}f`), 3); f.push([.41, .1, .37], [8, -18, 8], .1); f.run(2.5); expect(f.caught!.time, String(k)).toBeLessThan(2); expect(f.on).toBe(true); }
  });
  it('falls over without the balance, and catches itself when it is back', () => {
    const f = flying(SOURCE, 1, 6); f.letGo(1); f.run(1); expect(f.tilt).toBeGreaterThan(.35); f.run(3); expect(f.on).toBe(true); expect(f.caught!.time).toBeLessThan(2.5);
    const g = flying(SOURCE, 1, 6); g.letGo(8); g.run(8); expect(g.height).toBeLessThan(.8); expect(g.wrecked).toBe(true);
  });
  it('lands when the radio is silent, and gives the controls back when it returns in time', () => {
    const s = silence(10); expect(s.landed).toBe(10); expect(s.speed).toBeLessThan(.8);
    const f = flying(SOURCE, 9, 6); f.radio = false; f.run(1); expect(f.mode).toBe(MODE.hold); f.run(1.5); expect(f.mode).toBe(MODE.land); f.radio = true; f.run(.1); expect(f.mode).toBe(MODE.fly); f.run(4); expect(f.height).toBeGreaterThan(1.2);
  });
  it('lands on the second gyro, and stops when both are gone', () => {
    const r = gyros(12); expect(r.landed).toBe(12); expect(r.slowest).toBeLessThanOrEqual(.0201);
    const f = flying(SOURCE, 8, 6); f.failGyro(0, 'wrong'); f.run(.5); f.failGyro(1, 'frozen'); f.run(.1); expect(f.mode).toBe(MODE.off); expect(f.reason).toBe(WHY.gyro); expect(motors(f.chip)).toEqual([0, 0, 0, 0]);
  });
  it('is not fooled by a hard shove into rejecting a good gyro', () => { const f = flying(SOURCE, 3, 6); f.push([.41, .1, .37], [0, -60, 0], .06); f.run(1); expect(f.chip.read('gyro_ok', 0) + f.chip.read('gyro_ok', 1)).toBe(2); });
  it('starts only when it is safe', () => { const r = starts(50); expect(r.refused).toBe(r.unsafe); expect(r.started).toBe(r.safe); }, 30000);
  it('will not start on its side, and turns its motors off there', () => {
    const f = flying(SOURCE, 1, 6); f.letGo(8); f.run(10); expect(f.on).toBe(false); if (f.tilt > .4) { f.takeOff(); f.run(1.5); expect(f.on).toBe(false); expect(f.chip.read('refused')).toBeGreaterThan(0); }
  });
  it('shrugs off one late run, and lands when they keep coming', () => {
    const f = flying(SOURCE, 6, 6); f.stall = 9; f.run(1); expect(f.mode).toBe(MODE.fly); expect(f.chip.read('late_total')).toBe(1); expect(f.tilt).toBeLessThan(.1);
    for (let i = 0; i < 12; i++) { f.stall = 4; f.run(.02); } expect(f.mode).toBe(MODE.land); expect(f.reason).toBe(WHY.timing); f.run(8); expect(f.on).toBe(false); expect(f.wrecked).toBe(false);
  });
  it('names a weak motor, and no healthy one', () => {
    for (let m = 0; m < 4; m++) { const f = flying(SOURCE, 10 + m, 6); f.push([.41, .1, .37], [10, -25, 10], .1); f.run(4); expect(f.chip.read('weak_motor')).toBe(0); f.strength[m] = .6; f.run(4); expect(f.chip.read('weak_motor')).toBe(m + 1); expect(f.height).toBeGreaterThan(1.1); f.strength[m] = 1; f.run(5); expect(f.chip.read('weak_motor')).toBe(0); }
  });
  it('keeps its promises through random trouble', () => {
    const r = random(77);
    for (let n = 0; n < 40; n++) {
      const f = flying(SOURCE, 300 + n); let silent = 0;
      for (let i = 0; i < 40; i++) {
        const x = r(), a = r() * 6.28;
        if (x < .3) f.push([(r() - .5) * .8, .1, (r() - .5) * .7], [Math.cos(a) * 25 * r(), -20 * r(), Math.sin(a) * 25 * r()], .1); else if (x < .4) f.radio = !f.radio; else if (x < .43) f.failGyro(r() < .5 ? 0 : 1, 'wrong'); else if (x < .5) f.strength[Math.floor(r() * 4)] = .6 + .4 * r(); else if (x < .55) f.stall = Math.floor(r() * 6);
        f.run(.25);
        silent = f.radio ? 0 : silent + .25;
        for (const m of motors(f.chip)) { expect(m).toBeGreaterThanOrEqual(0); expect(m).toBeLessThanOrEqual(1000); }
        expect(Number.isFinite(f.p[1])).toBe(true); expect(f.p[1]).toBeGreaterThan(-.05 + GEAR - .35);
        if (f.on && silent > .75) expect(f.mode).toBeGreaterThanOrEqual(MODE.hold);
        const up = f.chip.read('up', 0) ** 2 + f.chip.read('up', 1) ** 2 + f.chip.read('up', 2) ** 2; expect(up).toBeCloseTo(1, 2);
      }
      f.radio = false; f.run(12); expect(f.on, `flight ${n}`).toBe(false); expect(motors(f.chip)).toEqual([0, 0, 0, 0]);
    }
  }, 60000);
});
