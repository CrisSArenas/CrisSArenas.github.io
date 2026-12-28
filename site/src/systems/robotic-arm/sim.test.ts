import { describe, expect, it } from 'vitest';
import { ARM, ArmRun, HOME_TIP, LIMITS, between, ease, forward, gap, inverse, plan, reach, startWorld, type Action, type Pose, type Vec } from './sim.ts';
import { GROUPS, INSTRUCTIONS, carryOut } from './tasks.ts';

/* one known action: a cube, and the place or the cube it goes to */
const act = (item: string, to: string): Action => ({ type: 'move', item, label: `${item} ${to}`, to: to === 'far' ? { point: [11, 4] } : to.startsWith('on ') ? { on: to.slice(3) } : { place: to } });

const go = (item: string, to: string, run = new ArmRun()) => {
  const pl = plan(act(item, to), run.world, run.tip);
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

describe('the list of instructions', () => {
  const now = (r: ArmRun) => ({ world: r.world, tip: r.tip, pose: r.pose, held: r.held, bent: r.bent }), cube = (r: ArmRun, c: string) => r.world.items.find(i => i.id === c)!;
  const safe = INSTRUCTIONS.filter(i => i.group !== 'Something unsafe'), unsafe = INSTRUCTIONS.filter(i => i.group === 'Something unsafe');
  const finish = (r: ArmRun) => { for (let k = 0; k < 9000 && r.status === 'moving'; k++) r.update(1 / 60); };
  /* does the table look the way the instruction asked for? */
  const kept = (id: string, r: ArmRun, before: Record<string, Vec>) => {
    const [kind, a, b] = id.split('-') as [string, string, string];
    if (kind === 'stack') expect(cube(r, a).on, id).toBe(b);
    if (kind === 'move') { expect(cube(r, a).on, id).toBeNull(); const x = cube(r, a).at[0]; if (b === 'left') expect(x, id).toBeLessThan(-2); else if (b === 'right') expect(x, id).toBeGreaterThan(2); else expect(Math.abs(x - .6), id).toBeLessThan(2.7); }
    if (kind === 'tower') expect(cube(r, 'teal').on !== null && (cube(r, 'red').on === 'teal' || cube(r, 'gold').on === 'teal'), id).toBe(true);
    if (kind === 'swap' && before) { expect(cube(r, a).on, id).toBeNull(); expect(cube(r, b).on, id).toBeNull(); }
    if (kind === 'line') { const z = ['red', 'teal', 'gold'].map(c => cube(r, c).at); expect(Math.max(...z.map(p => Math.abs(p[2] - 5.4))), id).toBeLessThan(.01); expect(new Set(z.map(p => p[0].toFixed(1))).size, id).toBe(3); }
    if (['wave', 'turn', 'grip', 'home'].includes(kind)) { expect(Math.hypot(...r.tip.map((v, i) => v - HOME_TIP[i]!)), id).toBeLessThan(1e-6); expect(r.opening, id).toBeCloseTo(1, 6); }
  };
  it('has every group, and no two entries with the same name', () => {
    for (const g of GROUPS) expect(INSTRUCTIONS.some(i => i.group === g)).toBe(true);
    expect(new Set(INSTRUCTIONS.map(i => i.label)).size).toBe(INSTRUCTIONS.length);
  });
  it('carries out each one from the start, and refuses each unsafe one', () => {
    for (const i of safe) { const r = new ArmRun(), before = Object.fromEntries(r.world.items.map(o => [o.id, [...o.at] as Vec])), p = carryOut(i.id, now(r)); expect(p.ok, `${i.label}: ${JSON.stringify(p.checks.at(-1))}`).toBe(true); r.start(p); finish(r); expect(r.status, i.label).toBe('done'); kept(i.id, r, before); }
    for (const i of unsafe) { const r = new ArmRun(), p = carryOut(i.id, now(r)); expect(p.ok, i.label).toBe(false); expect(r.start(p)).toBe(false); }
  });
  it('really swaps two cubes', () => {
    const r = new ArmRun(), a = [...cube(r, 'red').at], b = [...cube(r, 'teal').at];
    r.start(carryOut('swap-red-teal', now(r))); finish(r);
    cube(r, 'red').at.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 6)); cube(r, 'teal').at.forEach((v, i) => expect(v).toBeCloseTo(a[i]!, 6));
  });
  it('works in any order, also after a stop halfway with a cube in the gripper', () => {
    let seed = 5; const rnd = (n: number) => (seed = seed * 48271 % 2147483647) % n;
    const r = new ArmRun(); let stops = 0, carried = 0;
    for (let n = 0; n < 260; n++) {
      for (const u of unsafe) expect(carryOut(u.id, now(r)).ok, `${n} ${u.label}`).toBe(false);
      const i = safe[rnd(safe.length)]!, p = carryOut(i.id, now(r));
      expect(p.ok, `${n} ${i.label}: ${JSON.stringify(p.checks.at(-1))}`).toBe(true);
      expect(p.clearance).toBeGreaterThanOrEqual(.1);
      let prev = [...r.pose]; r.start(p);
      const cut = n % 3 === 2 ? 20 + rnd(400) : Infinity;
      for (let k = 0; k < 9000 && r.status === 'moving'; k++) {
        if (k === cut) r.halt('stop');
        r.update(1 / 60);
        for (let j = 0; j < 5; j++) if (Math.abs(r.pose[j]! - prev[j]!) * 60 > ARM.speed * 1.06) throw new Error(`${n} ${i.label}: joint ${j} jumps`);
        if (gap(r.pose, { items: [] }, [], 0) < -1e-6) throw new Error('through the table');
        prev = [...r.pose];
      }
      if (r.status === 'stopped') { stops++; if (r.held) carried++; } else { expect(r.status).toBe('done'); expect(r.held).toBeNull(); kept(i.id, r, {}); }
    }
    expect(stops).toBeGreaterThan(40); expect(carried).toBeGreaterThan(10);
  });
});

describe('planning', () => {
  it('moves every cube to every place, and it ends exactly there', () => {
    for (const c of ['red', 'teal', 'gold']) for (const w of ['left', 'middle', 'right']) {
      const { run, plan: p, refused } = go(c, w);
      expect(refused, `${c} ${w}`).toBeNull();
      expect(run.status).toBe('done');
      const it = run.world.items.find(i => i.id === c)!;
      expect(it.at).toEqual(p!.drop);
      expect(p!.clearance).toBeGreaterThanOrEqual(.1);
    }
  });
  it('stacks, and will not pull a cube out from under another', () => {
    const a = go('red', 'on teal');
    expect(a.run.world.items[0]!.on).toBe('teal');
    expect(a.run.world.items[0]!.at[1]).toBeCloseTo(.84, 6);
    expect(go('teal', 'right', a.run).refused).toMatch(/on top/);
    expect(go('gold', 'on red', a.run).refused).toBeNull();
  });
  it('refuses a load above the limit, the marked zone and a place out of reach, and moves nothing', () => {
    for (const [s, to, why] of [['steel', 'right', /kg/], ['red', 'zone', /hands/], ['red', 'far', /far/]] as const) {
      const { run, refused } = go(s, to);
      expect(refused, s).toMatch(why);
      expect(run.status).toBe('ready');
      expect(run.tip).toEqual(HOME_TIP);
    }
  });
  it('checks the way there, not only the two ends', () => {
    const w = startWorld(), red = act('red', 'right');
    expect(plan(red, w).ok).toBe(true);
    /* a tower that touches neither end */
    w.items.push({ id: 'tower', name: 'the tower', kind: 'block', mass: 1, size: [.8, 7.5, .8], at: [.6, 3.75, 6.2], on: null });
    const blocked = plan(red, w);
    expect(blocked.ok).toBe(false);
  });
  it('survives a thousand random jobs without a collision or a joint past its limit', () => {
    let seed = 7, jobs = 0, worst = Infinity;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, cubes = ['red', 'teal', 'gold'], spots = ['left', 'middle', 'right', 'on red', 'on teal', 'on gold'];
    const run = new ArmRun();
    for (let i = 0; i < 1000; i++) {
      const c = cubes[rnd(3)]!, s = spots[rnd(6)]!;
      if (s.includes(c)) continue;
      const pl = plan(act(c, s), run.world, run.tip);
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
    const pl = plan(act('gold', 'left'), startWorld());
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
    const run = new ArmRun();
    run.start(plan(act('red', 'right'), run.world));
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
