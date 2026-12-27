import { describe, expect, it, vi } from 'vitest';
import { GRIP, LIMITS, ROBOT, Robot, STEP, describe as say, direction } from './sim.ts';
import { HIPS, forward, inverse, type V3 } from './leg.ts';
import { G, Machine } from './machine.ts';
import { cost, distribute } from './forces.ts';

/* these tests simulate minutes of motion, and a busy computer may need a while */
vi.setConfig({ testTimeout: 60000 });

const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const run = (r: Robot, seconds: number, each?: () => void) => { for (let i = Math.round(seconds / STEP); i--;) { r.step(); each?.(); } };
/* push, and wait for the outcome */
const push = (r: Robot, angle: number, strength: number) => { r.hit(angle, strength); for (let i = 0; i < 4000 && r.shove!.result === 'open'; i++) r.step(); return r.shove!; };
const walking = (forward: number, right = 0, ground: 'dry' | 'ice' = 'dry') => { const r = new Robot(ground); r.wish = [forward, right]; run(r, 1.5); return r; };

describe('legs', () => {
  it('inverse kinematics undoes forward kinematics for every leg, below the hip and over the back', () => {
    const rnd = random(3);
    let worst = 0;
    for (let i = 0; i < 20000; i++) {
      const leg = i % 4, q = LIMITS.map(([a, b]) => a + (b - a) * rnd()), foot = forward(leg, q).foot;
      const best = Math.min(...[false, true].map(up => { const back = forward(leg, inverse(leg, foot, up)).foot; return Math.hypot(...back.map((v, k) => v - foot[k]!)); }));
      worst = Math.max(worst, best);
    }
    expect(worst).toBeLessThan(1e-9);
  });
  it('a point out of reach gives the nearest pose inside the limits, never an error', () => {
    const rnd = random(9);
    for (let i = 0; i < 4000; i++) inverse(i % 4, [rnd() * 4 - 2, rnd() * 4 - 2, rnd() * 4 - 2] as V3, i % 3 === 0).forEach((v, k) => {
      expect(v).toBeGreaterThanOrEqual(LIMITS[k]![0]);
      expect(v).toBeLessThanOrEqual(LIMITS[k]![1]);
    });
  });
});

describe('physics', () => {
  const flying = () => { const m = new Machine(); m.place([0, 5, 0], [.1, -.7, 1.5, 0, -.6, 1.4, .2, -.8, 1.6, 0, -.7, 1.5]); m.u.set([.3, 0, .2, 1, -.5, .7]); m.look(); return m; };
  /* momentum of the body and the four leg masses, straight and turning, about their common center */
  const momentum = (m: Machine) => {
    const o = { c: [0, 0, 0] as V3, v: [0, 0, 0] as V3 }, L = [0, 0, 0], R = m.R, I = ROBOT.inertia;
    m.center(o);
    const add = (mass: number, r: V3, v: number[]) => { const a = r.map((x, k) => x - o.c[k]!), b = v.map((x, k) => x - o.v[k]!); for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3; L[k]! += mass * (a[i]! * b[j]! - a[j]! * b[i]!); } };
    add(ROBOT.mass - 4 * ROBOT.foot, m.p, [...m.u.slice(0, 3)]);
    for (let i = 0; i < 4; i++) add(ROBOT.foot, m.footAt(i), [...m.vf.slice(3 * i, 3 * i + 3)]);
    for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) L[k]! += R[3 * k + j]! * I[j]! * (R[j]! * m.u[3]! + R[3 + j]! * m.u[4]! + R[6 + j]! * m.u[5]!);
    return { v: [...o.v], L };
  };
  it('in the air only gravity changes its momentum, whatever the motors do', () => {
    const m = flying(), a = momentum(m);
    /* small steps, so that what is left is the physics and not the step size */
    for (let i = 0; i < 6000; i++) { for (let k = 0; k < 12; k++) m.tau[k] = 4 * Math.sin(i * .002 + k); m.step(1 / 10000); }
    const b = momentum(m);
    expect(b.v[0]).toBeCloseTo(a.v[0]!, 3);
    expect(b.v[1]).toBeCloseTo(a.v[1]! - G * .6, 3);
    expect(b.v[2]).toBeCloseTo(a.v[2]!, 3);
    b.L.forEach((v, k) => expect(Math.abs(v - a.L[k]!)).toBeLessThan(.01));
  });
  it('the speed of a foot is what its position really does', () => {
    const m = flying(), before = [0, 1, 2, 3].map(i => m.footAt(i));
    m.step(1e-5);
    for (let i = 0; i < 4; i++) m.footAt(i).forEach((v, k) => expect((v - before[i]![k]!) / 1e-5).toBeCloseTo(m.vf[3 * i + k]!, 2));
  });
  it('without motors it collapses onto the ground and lies still, and never sinks in', () => {
    const m = new Machine();
    m.place([0, .5, 0], [0, -.75, 1.5, 0, -.75, 1.5, 0, -.75, 1.5, 0, -.75, 1.5]);
    m.u[2] = .8;
    m.drag.fill(3);
    let deepest = 1;
    for (let i = 0; i < 3000; i++) { m.step(); for (let k = 0; k < 4; k++) deepest = Math.min(deepest, m.footAt(k)[1]); }
    expect(deepest).toBeGreaterThan(ROBOT.radius - .004);
    expect(m.p[1]).toBeLessThan(.3);
    expect(m.p[1]).toBeGreaterThan(.09);
    expect(Math.hypot(...m.u.slice(0, 6))).toBeLessThan(.05);
  });
});

describe('forces on the feet', () => {
  const rnd = random(5), hi = [420, 420, 420, 420];
  const problems = Array.from({ length: 200 }, (_, k) => {
    const j = () => (rnd() - .5) * .2, r = new Float64Array(HIPS.flatMap(([x, , z]) => [x + j(), -.44, Math.sign(z) * .21 + j()])), s = (a: number) => (rnd() - .5) * a;
    return { want: [s(250), 300 + s(200), s(250), s(60), s(30), s(80)], r, down: k % 3 ? [1, 1, 1, 1] : [1, 0, 0, 1] };
  });
  const solve = (p: typeof problems[number], rounds: number, times = 1) => { const f = new Float64Array(12), d = new Float64Array(12); for (let i = 0; i < times; i++) distribute(p.want, p.r, p.down, .6, hi, f, d, rounds); return f; };
  it('push, never pull, and stay inside the friction cone', () => {
    for (const p of problems) { const f = solve(p, 15); for (let o = 0; o < 12; o += 3) { expect(f[o + 1]).toBeGreaterThanOrEqual(0); expect(f[o + 1]).toBeLessThanOrEqual(420); expect(Math.hypot(f[o]!, f[o + 2]!)).toBeLessThanOrEqual(.6 * f[o + 1]! + 1e-9); } }
  });
  it('fifteen rounds come within a few newtons of the exact answer', () => {
    const off = problems.map(p => Math.sqrt(2 * Math.max(0, cost(p.want, p.r, solve(p, 15, 2)) - cost(p.want, p.r, solve(p, 6000))))).sort((a, b) => a - b);
    expect(off[100]).toBeLessThan(.2);
    expect(off[190]).toBeLessThan(2);
  });
  it('gives exactly what is asked for when the limits leave room', () => {
    const f = solve({ want: [20, 294, -15, 2, 0, 3], r: new Float64Array([.31, -.44, -.21, .31, -.44, .21, -.31, -.44, -.21, -.31, -.44, .21]), down: [1, 1, 1, 1] }, 60, 4);
    expect(f[0]! + f[3]! + f[6]! + f[9]!).toBeCloseTo(20, 1);
    expect(f[1]! + f[4]! + f[7]! + f[10]!).toBeCloseTo(294, 1);
  });
});

describe('balance', () => {
  it('stands still, and the feet carry exactly its weight', () => {
    const r = new Robot();
    run(r, 2);
    expect(r.mode).toBe('standing');
    expect(r.m.force[1]! + r.m.force[4]! + r.m.force[7]! + r.m.force[10]!).toBeCloseTo(ROBOT.mass * G, 0);
    expect(Math.hypot(...r.m.u.slice(0, 6))).toBeLessThan(.002);
  });
  it('leans against a small push without moving a foot', () => {
    for (let d = 0; d < 8; d++) { const s = push(new Robot(), d * Math.PI / 4, 10); expect(s.result).toBe('held'); expect(s.steps).toBe(0); }
  });
  it('catches a firm push from twelve directions with a few steps, standing and walking', () => {
    for (let d = 0; d < 12; d++) for (const r of [new Robot(), walking(.6), walking(0, -.4)]) {
      const s = push(r, d * Math.PI / 6, 40);
      expect(s.result, `${d}`).toBe('caught');
      expect(s.steps).toBeLessThanOrEqual(8);
      expect(s.time).toBeLessThan(2);
    }
  });
  it('catches a push on ice, with more steps, because friction can only slow it gently', () => {
    for (let d = 0; d < 8; d++) {
      const s = push(new Robot('ice'), d * Math.PI / 4, 30);
      expect(s.result, `${d}`).toBe('caught');
      /* physics sets the shortest possible time: speed divided by friction times gravity */
      expect(s.time).toBeGreaterThan(.75 * 30 / ROBOT.mass / (GRIP.ice * G));
    }
  });
  it('walks at the speed it is told, in every direction', () => {
    for (const [f, s] of [[.8, 0], [-.6, 0], [0, .5], [.4, -.4]] as const) {
      const r = walking(f, s), [x, , z] = r.m.p;
      run(r, 3);
      expect((r.m.p[0] - x) / 3).toBeCloseTo(f, 0);
      expect(Math.hypot((r.m.p[0] - x) / 3 - f, (r.m.p[2] - z) / 3 - s)).toBeLessThan(.12);
      expect(r.m.R[4]).toBeGreaterThan(.995);
    }
  });
  it('a standing foot stays where it was put', () => {
    for (let d = 0; d < 8; d++) {
      const r = new Robot(), at = [0, 1, 2, 3].map(i => r.m.footAt(i));
      run(r, .1);
      r.hit(d * Math.PI / 4, 40);
      run(r, 1.5, () => r.legs.forEach((l, i) => {
        const p = r.m.footAt(i);
        if (l.swing || l.since < .01) at[i] = p;
        else expect(Math.hypot(p[0] - at[i]![0], p[2] - at[i]![2])).toBeLessThan(.01);
      }));
    }
  });
  it('the same push always gives the same answer', () => {
    const once = () => { const r = walking(.5); push(r, 1.1, 45); return [...r.m.p, ...r.m.q]; };
    expect(once()).toEqual(once());
  });
});

describe('when things go wrong', () => {
  it('no foot pulls, friction is never exceeded, joints and motors stay inside their limits, also during a fall', () => {
    for (const ground of ['dry', 'ice'] as const) for (const strength of [30, 60, 100, 140]) {
      const r = new Robot(ground);
      r.hit(1.9, strength);
      run(r, 6);
      expect(r.seen.pull).toBeGreaterThanOrEqual(0);
      expect(r.seen.friction).toBeLessThanOrEqual(GRIP[ground] + 1e-9);
      expect(r.seen.limit).toBeGreaterThanOrEqual(0);
      expect(r.seen.torque).toBeLessThanOrEqual(1 + 1e-9);
    }
  });
  it('a push that is too strong makes it fall, and it gets up again from any side', () => {
    for (let d = 0; d < 12; d++) for (const ground of ['dry', 'ice'] as const) {
      const r = new Robot(ground), s = push(r, d * Math.PI / 6, 180);
      expect(s.result, `${ground} ${d}`).toBe('fell');
      for (let i = 0; i < 10000 && r.mode !== 'standing'; i++) r.step();
      expect(r.mode, `${ground} ${d}`).toBe('standing');
      expect(r.m.p[1]).toBeCloseTo(ROBOT.height, 1);
    }
  });
  it('notices ice when a foot slides, and then asks for less side force', () => {
    const r = walking(.6);
    expect(r.grip).toBeCloseTo(.6, 5);
    r.setGround('ice');
    r.hit(Math.PI / 2, 30);
    run(r, .25);
    expect(r.grip).toBeLessThan(.15);
    run(r, 3);
    expect(r.mode).toBe('stepping');
  });
  it('a foot that finds no ground reaches further down, and the robot walks on', () => {
    for (const deep of [.04, .08]) for (const at of [.9, 1, 1.1]) {
      const r = new Robot();
      r.wish = [.6, 0];
      r.m.ground = (x, z) => x > at && x < at + .35 && z > 0 ? -deep : 0;
      run(r, 5);
      expect(r.mode).toBe('stepping');
      expect(r.m.p[0]).toBeGreaterThan(1.9);
    }
  });
});

describe('words', () => {
  it('says what it does', () => {
    expect(direction(0)).toBe('forward');
    expect(direction(-Math.PI / 2)).toBe('to its left');
    expect(direction(Math.PI)).toBe('backward');
    const r = new Robot();
    expect(say(r).text).toBe('Standing still.');
    push(r, -Math.PI / 2, 30);
    expect(say(r).text).toMatch(/^Pushed to its left\. It needed \d steps to stop\.$/);
  });
});
