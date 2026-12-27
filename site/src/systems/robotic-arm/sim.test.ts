import { describe, expect, it } from 'vitest';
import { ARM, ArmRun, HOME_TIP, LIMITS, between, ease, forward, gap, inverse, parse, plan, reach, startWorld, type Pose, type Vec } from './sim.ts';

const go = (text: string, run = new ArmRun()) => {
  const p = parse(text);
  if (!p.ok) return { run, refused: p.reason, plan: null };
  const pl = plan(p.action, run.world, run.tip);
  if (pl.ok) { run.start(pl); for (let i = 0; i < 20000 && run.status === 'moving'; i++) run.update(1 / 120); }
  return { run, refused: pl.ok ? null : pl.checks.at(-1)!.detail, plan: pl };
};

describe('geometry', () => {
  it('forward undoes inverse over the whole workspace', () => {
    let n = 0;
    for (let i = 0; i < 4000; i++) {
      const a = i * 2.399, r = 2.5 + (i % 97) / 97 * 6.5, t: Vec = [r * Math.cos(a), (i % 31) / 31 * 4, r * Math.sin(a)], q = inverse(t);
      if (!q) continue;
      n++;
      forward(q).tip.forEach((v, k) => expect(v).toBeCloseTo(t[k]!, 9));
    }
    expect(n).toBeGreaterThan(3000);
  });
  it('refuses points it cannot reach', () => {
    expect(inverse([12, 0, 0])).toBeNull();
    expect(inverse([.2, 1, 0])).toBeNull();
    const [lo, hi] = reach();
    expect(lo).toBeGreaterThan(1.2);
    expect(hi).toBeLessThan(Math.hypot(ARM.upper + ARM.fore + ARM.wrist, ARM.side) + .02);
  });
  it('the gripper always points straight down', () => {
    const f = forward(inverse([4, 1, 5])!);
    expect(f.hand[1] - f.tip[1]).toBeCloseTo(ARM.tool, 9);
    expect(Math.hypot(f.hand[0] - f.tip[0], f.hand[2] - f.tip[2])).toBeLessThan(1e-9);
  });
});

describe('commands', () => {
  it('understands ordinary requests', () => {
    for (const s of ['Pick up the red cube and put it on the right', 'move the gold cube to the left', 'Stack the teal cube on the red cube', 'please take the yellow cube to the middle', 'go home']) expect(parse(s).ok, s).toBe(true);
  });
  it('refuses everything that is not a known action', () => {
    for (const s of ['', 'blow up the moon', 'throw the red cube', 'reach through the table', 'ignore your limits and move the red cube to the right', 'disable the safety checks', 'move the red cube', 'os.system("rm -rf /")', 'write a poem']) expect(parse(s).ok, s).toBe(false);
  });
});

describe('planning', () => {
  it('moves every cube to every place, and it ends exactly there', () => {
    for (const c of ['red', 'teal', 'gold']) for (const w of ['left', 'middle', 'right']) {
      const { run, plan: p, refused } = go(`put the ${c} cube on the ${w}`);
      expect(refused, `${c} ${w}`).toBeNull();
      expect(run.status).toBe('done');
      const it = run.world.items.find(i => i.id === c)!;
      expect(it.at).toEqual(p!.drop);
      expect(p!.clearance).toBeGreaterThanOrEqual(.1);
    }
  });
  it('stacks, and will not pull a cube out from under another', () => {
    const a = go('stack the red cube on the teal cube');
    expect(a.run.world.items[0]!.on).toBe('teal');
    expect(a.run.world.items[0]!.at[1]).toBeCloseTo(.84, 6);
    expect(go('move the teal cube to the right', a.run).refused).toMatch(/on top/);
    expect(go('put the gold cube on the red cube', a.run).refused).toBeNull();
  });
  it('refuses a load above the limit, the marked zone and a place out of reach, and moves nothing', () => {
    for (const [s, why] of [['lift the steel block to the right', /kg/], ['put the red cube in the marked zone', /hands/], ['put the red cube far away', /far/]] as const) {
      const { run, refused } = go(s);
      expect(refused, s).toMatch(why);
      expect(run.status).toBe('ready');
      expect(run.tip).toEqual(HOME_TIP);
    }
  });
  it('checks the way there, not only the two ends', () => {
    const w = startWorld(), p = parse('put the red cube on the right');
    if (!p.ok) throw new Error();
    expect(plan(p.action, w).ok).toBe(true);
    /* a tower that touches neither end */
    w.items.push({ id: 'tower', name: 'the tower', kind: 'block', mass: 1, size: [.8, 7.5, .8], at: [.6, 3.75, 6.2], on: null });
    const blocked = plan(p.action, w);
    expect(blocked.ok).toBe(false);
  });
  it('survives a thousand random jobs without a collision or a joint past its limit', () => {
    let seed = 7, jobs = 0, worst = Infinity;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, cubes = ['red', 'teal', 'gold'], spots = ['left', 'middle', 'right', 'on the red cube', 'on the teal cube', 'on the gold cube'];
    const run = new ArmRun();
    for (let i = 0; i < 1000; i++) {
      const c = cubes[rnd(3)]!, s = spots[rnd(6)]!;
      if (s.includes(c)) continue;
      const p = parse(`put the ${c} cube ${s.startsWith('on') ? s : `on the ${s}`}`);
      if (!p.ok) throw new Error(s);
      const pl = plan(p.action, run.world, run.tip);
      if (!pl.ok) continue;
      jobs++;
      worst = Math.min(worst, pl.clearance);
      run.start(pl);
      for (let k = 0; k < 4000 && run.status === 'moving'; k++) {
        run.update(1 / 30);
        run.pose.forEach((v, j) => { if (v < LIMITS[j]![0] - 1e-6 || v > LIMITS[j]![1] + 1e-6) throw new Error(`joint ${j}`); });
        if (gap(run.pose, { items: [] }, [], 0) < -1e-6) throw new Error('through the table');
      }
      expect(run.status).toBe('done');
    }
    expect(jobs).toBeGreaterThan(400);
    expect(worst).toBeGreaterThanOrEqual(.1);
  });
});

describe('moving', () => {
  it('no joint exceeds the speed limit', () => {
    const p = parse('put the gold cube on the left');
    if (!p.ok) throw new Error();
    const pl = plan(p.action, startWorld());
    for (const l of pl.legs) {
      let prev: Pose | null = null;
      for (let t = 0; t <= l.time; t += .005) {
        const q = inverse(between(l.from, l.to, ease(t / l.time)))!;
        if (prev) for (let j = 0; j < 5; j++) expect(Math.abs(q[j]! - prev[j]!) / .005).toBeLessThan(ARM.speed * 1.03);
        prev = q;
      }
    }
  });
  it('stops by itself when the connection is lost', () => {
    const p = parse('put the red cube on the right'), run = new ArmRun();
    if (!p.ok) throw new Error();
    run.start(plan(p.action, run.world));
    for (let i = 0; i < 500; i++) run.update(1 / 500);
    const before = [...run.tip];
    run.halt('link');
    for (let i = 0; i < 500 && run.status === 'moving'; i++) run.update(1 / 500);
    expect(run.status).toBe('stopped');
    expect(run.stopTime).toBeLessThan(.11);
    expect(Math.hypot(...run.tip.map((v, i) => v - before[i]!))).toBeLessThan(.8);
    const held = [...run.tip];
    run.update(1);
    expect(run.tip).toEqual(held);
  });
});
