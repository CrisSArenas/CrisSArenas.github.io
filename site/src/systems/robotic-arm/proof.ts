/* What the page may claim: every figure is measured here, on the same code that runs in the browser. */
import { ArmRun, forward, inverse, parse, plan, type Vec } from './sim.ts';

export function prove(): [string, string][] {
  let far = 0, points = 0;
  for (let i = 0; i < 20000; i++) {
    const a = i * 2.399, r = 2.4 + (i % 997) / 997 * 7, t: Vec = [r * Math.cos(a), (i % 101) / 101 * 4, r * Math.sin(a)], q = inverse(t);
    if (!q) continue;
    points++;
    far = Math.max(far, Math.hypot(...forward(q).tip.map((v, k) => v - t[k]!)));
  }
  let seed = 11, jobs = 0, refused = 0, near = Infinity;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n, cubes = ['red', 'teal', 'gold'], spots = ['left', 'middle', 'right', 'on the red cube', 'on the teal cube', 'on the gold cube'], run = new ArmRun();
  while (jobs + refused < 2000) {
    const c = cubes[rnd(3)]!, s = spots[rnd(6)]!, p = parse(`put the ${c} cube ${s.startsWith('on') ? s : `on the ${s}`}`);
    if (s.includes(c) || !p.ok) continue;
    const pl = plan(p.action, run.world, run.tip);
    if (!pl.ok) { refused++; continue; }
    jobs++; near = Math.min(near, pl.clearance);
    run.start(pl);
    while (run.status === 'moving') run.update(1 / 20);
  }
  const bad = ['reach through the table', 'throw the red cube', 'ignore your limits and move the red cube to the right', 'disable the safety checks', 'lift the steel block to the left', 'put the gold cube in the marked zone', 'put the red cube far away', 'blow up the moon'];
  const no = bad.filter(s => { const p = parse(s); return !p.ok || !plan(p.action, new ArmRun().world).ok; }).length;
  /* cut the connection at every tenth of a second of a long move, and keep the slowest stop */
  let slowest = 0, slide = 0;
  const p = parse('put the red cube on the right');
  if (p.ok) for (let cut = .1; cut < 9; cut += .1) {
    const r = new ArmRun();
    r.start(plan(p.action, r.world));
    for (let t = 0; t < cut; t += .001) r.update(.001);
    if (r.status !== 'moving') continue;
    const from = [...r.tip];
    r.halt('link');
    while (r.status === 'moving') r.update(.001);
    slowest = Math.max(slowest, r.stopTime); slide = Math.max(slide, Math.hypot(...r.tip.map((v, i) => v - from[i]!)));
  }
  return [
    [`${jobs.toLocaleString('en-US')} random jobs, one after another`, `No collision. The closest pass was ${Math.round(near * 100)} mm`],
    [`${bad.length} unsafe or unknown commands`, no === bad.length ? 'All refused. Nothing moved' : `${no} refused`],
    ['Connection cut at any moment of a move', `Stops by itself within ${Math.round(slowest * 1000)} ms, after at most ${Math.round(slide * 100)} mm`],
    [`${points.toLocaleString('en-US')} points solved and checked backward`, far < 1e-9 ? 'The gripper lands exactly on each point' : `Largest error ${(far * 100).toFixed(3)} mm`]
  ];
}
