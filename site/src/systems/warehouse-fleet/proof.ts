/* What the page may claim: every figure is measured here, on the same code that runs in the browser. */
import { AISLES } from './floor.ts';
import { ITEMS, createFleet } from './sim.ts';
import { SIZES, measured } from './measure.ts';
import { look, watch, witness } from './check.ts';

const num = (n: number) => n.toLocaleString('en-US');

export function prove(): [string, string][] {
  /* bad days: a list of orders, and trouble at random moments until the list is done */
  const w = witness(), clock = { hours: 0, broken: 0, closed: 0, lost: 0, orders: 0, done: 0, moved: 0 };
  [12, 24, 36, 51].forEach((robots, k) => {
    let seed = 101 + k * 17;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, f = createFleet({ robots, seed: k + 1 }), orders = 150, minutes = 25;
    f.addOrders(Array.from({ length: orders }, () => ({ item: Math.floor(rnd() * ITEMS) })));
    for (let i = 0; i < 8; i++) { const m = .5 + rnd() * 6, id = Math.floor(rnd() * robots); f.at(m, x => x.break(id)); f.at(m + 1 + rnd() * 2, x => x.repair(id)); }
    for (let i = 0; i < 4; i++) { const m = .4 + i * 1.7 + rnd() * .5, a = Math.floor(rnd() * AISLES.length); f.at(m, x => x.closeAisle(a)); f.at(m + 1 + rnd() * .6, x => x.openAisle(a)); }
    for (let i = 0; i < 8; i++) { const m = .5 + rnd() * 6, id = Math.floor(rnd() * robots); f.at(m, x => x.loseLink(id)); }
    while (f.done < orders && f.now < minutes * 60) watch(f, 1, w);
    const n = (type: string) => f.events.filter(e => e.type === type).length;
    clock.hours += f.now / 3600; clock.broken += n('broken'); clock.closed += n('closed'); clock.lost += n('lost'); clock.orders += orders; clock.done += f.done; clock.moved += f.results().handedOver;
  });

  /* every robot loses its connection in the same instant */
  const stop = witness(), all = createFleet({ robots: 36, seed: 9, stream: 30 });
  let slide = 0, times = 0;
  for (all.run(2); times < 20; times++) {
    all.advance(all.now + 11.3);
    const at = all.robots.map(r => all.pose(r.id));
    for (const r of all.robots) all.loseLink(r.id, 4);
    let here: Float64Array | undefined;
    for (let i = 0; i < 30; i++) { all.advance(all.now + .1); here = look(all, stop, here); }
    all.robots.forEach((r, i) => { if (r.phase === 'lost') { const p = all.pose(r.id); slide = Math.max(slide, Math.hypot(p.x - at[i]!.x, p.z - at[i]!.z)); } });
  }

  const curve = SIZES.map(n => [n, measured(n)] as const), best = curve.reduce((a, b) => b[1] > a[1] ? b : a), most = curve[curve.length - 1]!, few = curve.filter(([n]) => [8, 16, best[0], 36, most[0]].includes(n));
  const hits = w.collisions + stop.collisions, list = (a: string[]) => `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
  return [
    [`${clock.broken} breakdowns, ${clock.closed} closed aisles and ${clock.lost} lost connections at random moments`, hits ? `${hits} collisions` : `No collision. The closest pass was ${Math.floor(Math.min(w.closest, stop.closest) * 100)} cm`],
    ['Robots in an aisle while a person was inside', w.entries ? `${w.entries} entries` : `None, checked ten times for every second`],
    [`${clock.orders} orders during that trouble`, clock.done === clock.orders ? `All delivered. ${clock.moved} went to another robot after a breakdown` : `${clock.done} delivered`],
    [`${all.robots.filter(r => r.on).length} robots lose their connection in the same instant, ${times} times`, stop.collisions || stop.jumps ? `${stop.collisions} collisions` : `Each one stops within ${(Math.ceil(slide * 10) / 10).toFixed(1)} m, on floor that only it owns`],
    [`Orders an hour with ${list(few.map(([n]) => String(n)))} robots`, list(few.map(([, v]) => num(v)))],
    ['The most orders come from', `${best[0]} robots. With ${most[0]}, it is ${num(best[1] - most[1])} orders an hour less`]
  ];
}
