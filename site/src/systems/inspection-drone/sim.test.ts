import { describe, expect, it } from 'vitest';
import { DRONE, Flight, Guard, LENS, RULES, Wind, cruise, facing, project, rotorPower, shear } from './sim.ts';
import { FLY, OVER, PAD, SHOTS, inspection, wayHome } from './plan.ts';
import { BLADES, TURBINE, clearLine, clearance, damageFor, normal, skin, toWorld, type Side, type Vec } from './turbine.ts';
import { fly, home } from './proof.ts';
import { say, where } from './say.ts';
import { text } from './text.ts';

const far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe('the turbine', () => {
  it('measures the distance to the skin that is drawn', () => {
    /* brute force over the drawn skin, against the fast formula the drone uses */
    const pts: Vec[] = [];
    for (let b = 0; b < 3; b++) for (const s of [1, -1] as Side[]) for (let r = TURBINE.root; r <= TURBINE.length; r += .1) for (let u = 0; u <= 1; u += .05) pts.push(toWorld(b, skin(r, u, s)));
    for (const s of SHOTS) for (const [dx, dy, dz] of [[0, 0, 0], [1, -.7, 1.5], [-.8, 1.2, -1]] as Vec[]) {
      const p: Vec = [s.at[0] + dx, s.at[1] + dy, s.at[2] + dz], real = Math.min(...pts.map(q => far(p, q))), fast = clearance(...p);
      /* never too optimistic, except for a few centimeters of rounding */
      expect(fast).toBeLessThan(real + .06);
      if (s.r > 9) expect(fast).toBeGreaterThan(real - .35);
    }
  });
  it('has blade axes at right angles, and normals that point outward', () => {
    const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const b of BLADES) { expect(dot(b.chord, b.span)).toBeCloseTo(0, 9); expect(dot(b.span, b.out)).toBeCloseTo(0, 9); expect(dot(b.out, b.out)).toBeCloseTo(1, 9); }
    for (let r = 2; r < 25; r += 1) for (const u of [.1, .5, .8]) { expect(normal(r, u, 1)[2]).toBeGreaterThan(.4); expect(normal(r, u, -1)[2]).toBeLessThan(-.4); }
  });
  it('places damage the same way for the same seed', () => {
    expect(damageFor(4)).toEqual(damageFor(4));
    expect(damageFor(4)).not.toEqual(damageFor(5));
    expect(damageFor(9)).toHaveLength(4);
  });
});

describe('the plan', () => {
  const { path, stops } = inspection(0);
  it('keeps its distance everywhere, and passes every picture', () => {
    for (let s = 0; s < path.length; s += .2) expect(clearance(...path.at(s))).toBeGreaterThan(5.2);
    expect(stops).toHaveLength(SHOTS.length);
    SHOTS.forEach((x, i) => { expect(far(path.at(stops[i]!), x.at)).toBeLessThan(.9); if (i) expect(stops[i]!).toBeGreaterThanOrEqual(stops[i - 1]!); });
  });
  it('never asks for more speed or acceleration than allowed', () => {
    for (let i = 1; i < path.n - 1; i++) {
      const v = path.speed[i]!, w = path.speed[i + 1]!, [t] = path.slope(i * .1);
      expect(Math.abs(w * w - v * v) / .2).toBeLessThan(FLY.accel + 1e-6);
      expect(t[1] * v).toBeLessThan(FLY.up + .3); expect(t[1] * v).toBeGreaterThan(-FLY.down - .3);
      expect(v).toBeLessThanOrEqual(FLY.open);
    }
  });
  it('knows a clear way home from every point of it', () => {
    for (let s = 5; s < path.length; s += 1) {
      const p = path.at(s), route = wayHome(p);
      expect(route.at(-1)).toEqual(OVER);
      let a = p;
      for (const b of route) { expect(clearLine(a, b)).toBeGreaterThan(4.9); a = b; }
    }
  });
  it('can start again from any picture', () => {
    for (let k = 1; k < SHOTS.length; k += 5) { const { path: q, stops: at } = inspection(k); for (let s = 6; s < q.length; s += .5) expect(clearance(...q.at(s))).toBeGreaterThan(4.4); expect(far(q.at(at[k]!), SHOTS[k]!.at)).toBeLessThan(1.4); }
  });
});

describe('the physics', () => {
  it('needs believable power', () => {
    /* ideal power from momentum theory is a lower bound; a real rotor of this kind loses roughly a third to a half */
    const w = DRONE.mass * 9.81 / 4, disk = Math.PI * DRONE.radius ** 2, ideal = w * Math.sqrt(w / (2 * 1.2 * disk)), real = rotorPower(w, 0, 0);
    expect(ideal / real).toBeGreaterThan(.45); expect(ideal / real).toBeLessThan(.7);
    /* moderate forward speed is cheaper than hovering, high speed is dearer */
    expect(cruise(7, 0, 0)).toBeLessThan(cruise(0, 0, 0));
    expect(cruise(20, 0, 0)).toBeGreaterThan(cruise(0, 0, 0));
    /* climbing costs its height, less what the faster air saves in the rotors */
    expect(cruise(0, 4, 0)).toBeGreaterThan(cruise(0, 0, 0) + DRONE.mass * 9.81 * 4 * .5); expect(cruise(0, 4, 0)).toBeLessThan(cruise(0, 0, 0) + DRONE.mass * 9.81 * 4 * 1.3);
    expect(cruise(0, -3, 0)).toBeLessThanOrEqual(cruise(0, 0, 0) * 1.01);
  });
  it('has wind that grows with height, on average what was asked for, and a gust of 6 m/s', () => {
    expect(shear(45)).toBeCloseTo(1, 9); expect(shear(5)).toBeLessThan(.75);
    const w = new Wind(8, 3); let sum = 0, n = 0;
    for (let i = 0; i < 60000; i++) { w.step(.02, 45, 8); sum += Math.hypot(w.now[0], w.now[2]); n++; }
    expect(sum / n).toBeGreaterThan(7.6); expect(sum / n).toBeLessThan(8.6);
    let top = 0; w.gust(); for (let i = 0; i < 400; i++) { w.step(.02, 45, 8); top = Math.max(top, w.extra); }
    expect(top).toBeCloseTo(6, 1); expect(w.extra).toBe(0);
  });
  it('keeps every motor, the lean and the attitude inside their limits, through gusts', () => {
    const f = new Flight({ wind: 10, seed: 12 }), most = Math.sqrt(DRONE.fmax / DRONE.kf);
    f.start();
    for (let i = 0; i < 90 * 250 && f.flying; i++) {
      if (i % 3000 === 2000) f.wind.gust();
      f.step();
      for (const o of f.omega) { expect(o).toBeGreaterThanOrEqual(0); expect(o).toBeLessThanOrEqual(most + 1e-6); }
      if (i % 25 === 0) { expect(Math.hypot(...f.q)).toBeCloseTo(1, 9); expect(f.tiltNow).toBeLessThan(DRONE.tilt + .12); }
    }
  });
  it('gives the same flight for the same seed', () => {
    const a = fly(7, 21), b = fly(7, 21);
    expect(a.p).toEqual(b.p); expect(a.energy).toBe(b.energy); expect(a.photos.length).toBe(b.photos.length);
    expect(fly(7, 22).energy).not.toBe(a.energy);
  });
});

describe('an inspection', () => {
  const f = fly(6, 1);
  it('photographs everything, finds the damage and lands on its pad', () => {
    expect(f.reason).toBe('done'); expect(home(f)).toBe(true);
    expect(f.photos).toHaveLength(SHOTS.length); expect(f.found).toHaveLength(f.damage.length); expect(f.coverage).toBeGreaterThan(.97);
    expect(f.log.closest).toBeGreaterThan(RULES.warn); expect(f.log.error).toBeLessThan(1.5); expect(f.charge).toBeGreaterThan(.25);
  });
  it('takes only sharp pictures, with the blade in the middle', () => {
    for (const p of f.photos) { expect(p.blur).toBeLessThan(LENS.blur); const q = project(p.eye, p.yaw, p.pitch, SHOTS[p.shot]!.aim); expect(q).not.toBeNull(); expect(Math.hypot(...q!)).toBeLessThan(.35); }
  });
  it('projects a point ahead of the camera to the center', () => {
    const { ahead } = facing(.7, -.4);
    const q = project([1, 2, 3], .7, -.4, [1 + 5 * ahead[0], 2 + 5 * ahead[1], 3 + 5 * ahead[2]])!;
    expect(Math.hypot(...q)).toBeLessThan(1e-9);
    expect(project([0, 0, 0], 0, 0, [-5, 0, 0])).toBeNull();
  });
});

describe('getting home', () => {
  it('plans enough energy for it: the flight home never costs more than was set aside', () => {
    for (let k = 0; k < 24; k++) {
      const f = new Flight({ wind: k % 11, seed: 90 + k });
      f.start();
      while (f.flying && f.time < 14 + k * 2.6) f.update(.02);
      if (f.phase !== 'inspect') continue;
      const before = f.energy, need = f.need;
      f.recall('person');
      while (f.flying) f.update(.02);
      expect(before - f.energy, `${k}`).toBeLessThan(need); expect(before - f.energy).toBeGreaterThan(need * .3);
    }
  });
  it('refuses to start above the wind limit, and starts again when the wind drops', () => {
    const f = new Flight({ wind: 11 });
    expect(f.start()).toBe(false); expect(f.phase).toBe('refused'); f.update(3); expect(f.p).toEqual(PAD);
    f.wind.target = 5; f.update(8); expect(f.start()).toBe(true);
  });
  it('comes home when the battery fails, whenever that happens, and can finish later', () => {
    for (let t = 4; t < 80; t += 9) { const f = fly(t % 10, 60 + t, [[t, x => x.weaken(600)]]); expect(home(f), `${t}`).toBe(true); expect(f.charge).toBeGreaterThan(.03); }
    const f = fly(5, 3, [[30, x => x.weaken()]]), n = f.next;
    expect(f.reason).toBe('battery'); expect(n).toBeLessThan(SHOTS.length);
    f.start(); expect(f.charge).toBe(1);
    while (f.flying) f.update(1 / 50);
    expect(f.reason).toBe('done'); expect(f.photos).toHaveLength(SHOTS.length); expect(home(f)).toBe(true);
  });
  it('comes home when the wind rises, the link is lost, or a person asks', () => {
    for (const [why, act] of [['wind', f => { f.wind.target = 15; }], ['link', f => f.cutLink()], ['person', f => f.recall('person')]] as [string, (f: Flight) => void][]) { const f = fly(5, 8, [[31, act]]); expect(f.reason).toBe(why); expect(home(f)).toBe(true); }
  });
  it('is pushed away by the monitor when its position is false', () => {
    for (let t = 15; t < 75; t += 8) { const f = fly(6, 300 + t, [[t, x => x.disturb()]]); expect(f.log.closest, `${t}`).toBeGreaterThan(RULES.keep); expect(home(f)).toBe(true); }
  });
  it('the monitor needs nothing but a distance', () => {
    const g = new Guard();
    expect(g.check(6)).toBe(false); expect(g.check(4.4)).toBe(true); expect(g.check(5)).toBe(true); expect(g.check(5.4)).toBe(false); expect(g.pushes).toBe(1);
  });
  it('survives everything at once', () => {
    for (let t = 5; t < 80; t += 10) { const f = fly(9, 700 + t, [[t, x => { x.wind.target = 15; x.wind.gust(); x.weaken(); x.cutLink(); x.disturb(); }]]); expect(home(f), `${t}`).toBe(true); }
  });
});

describe('the words', () => {
  it('always say something, in plain characters', () => {
    const lines = new Set<string>(), f = new Flight({ wind: 6, seed: 2 }), add = () => { const s = say(f); expect(s.now.length).toBeGreaterThan(3); lines.add(s.now); lines.add(s.why); };
    add(); f.start();
    for (let i = 0; f.flying && i < 6000; i++) { f.update(.05); if (i === 700) f.wind.gust(); add(); }
    add(); f.damage.forEach(d => lines.add(where(d)));
    for (const l of [...lines, JSON.stringify(text)]) expect(l).not.toMatch(/[\u2014\u2013]|undefined|NaN/);
    expect(lines.size).toBeGreaterThan(12);
    expect(text.facts[0]).toEqual(['Role', 'Independent project']);
  });
});
