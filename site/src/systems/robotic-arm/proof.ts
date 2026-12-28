/* What the page may claim: every figure is measured here, on the same code that runs in the browser. */
import { ArmRun, forward, inverse, type Vec } from './sim.ts';
import { INSTRUCTIONS, carryOut } from './tasks.ts';

export function prove(): [string, string][] {
  let far = 0, points = 0;
  for (let i = 0; i < 20000; i++) {
    const a = i * 2.399, r = 2.4 + (i % 997) / 997 * 7, t: Vec = [r * Math.cos(a), (i % 101) / 101 * 4, r * Math.sin(a)], q = inverse(t);
    if (!q) continue;
    points++;
    far = Math.max(far, Math.hypot(...forward(q).tip.map((v, k) => v - t[k]!)));
  }
  const now = (r: ArmRun) => ({ world: r.world, tip: r.tip, pose: r.pose, held: r.held, bent: r.bent }), safe = INSTRUCTIONS.filter(i => i.group !== 'Something unsafe'), unsafe = INSTRUCTIONS.filter(i => i.group === 'Something unsafe');
  let seed = 11, jobs = 0, asked = 0, refused = 0, near = Infinity;
  const run = new ArmRun();
  while (jobs < 1000) {
    for (const u of unsafe) { asked++; if (!carryOut(u.id, now(run)).ok) refused++; }
    const pl = carryOut(safe[(seed = (seed * 48271) % 2147483647) % safe.length]!.id, now(run));
    if (!pl.ok) throw new Error(pl.label);
    jobs++; near = Math.min(near, pl.clearance);
    run.start(pl);
    while (run.status === 'moving') run.update(1 / 20);
  }
  /* cut the connection at every tenth of a second of a long move, and keep the slowest stop */
  let slowest = 0, slide = 0;
  for (let cut = .1; cut < 9; cut += .1) {
    const r = new ArmRun();
    r.start(carryOut('move-red-right', now(r)));
    for (let t = 0; t < cut; t += .001) r.update(.001);
    if (r.status !== 'moving') continue;
    const from = [...r.tip];
    r.halt('link');
    while (r.status === 'moving') r.update(.001);
    slowest = Math.max(slowest, r.stopTime); slide = Math.max(slide, Math.hypot(...r.tip.map((v, i) => v - from[i]!)));
  }
  return [
    [`${jobs.toLocaleString('en-US')} random instructions, one after another`, `No collision. The closest pass was ${Math.round(near * 100)} mm`],
    [`${asked.toLocaleString('en-US')} unsafe requests in between`, refused === asked ? 'All refused. Nothing moved' : `${refused} refused`],
    ['Connection cut at any moment of a move', `Stops by itself within ${Math.round(slowest * 1000)} ms, after at most ${Math.round(slide * 100)} mm`],
    [`${points.toLocaleString('en-US')} points solved and checked backward`, far < 1e-9 ? 'The gripper lands exactly on each point' : `Largest error ${(far * 100).toFixed(3)} mm`]
  ];
}
