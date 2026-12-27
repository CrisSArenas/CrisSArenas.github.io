/* What the page may claim: every figure is measured here, on the same flight code that runs in the browser. */
import { Flight, RULES } from './sim.ts';
import { PAD } from './plan.ts';
import { random } from './turbine.ts';

type Event = [second: number, what: (f: Flight) => void];
/* one whole flight, from the pad until it stands still again */
export function fly(wind: number, seed: number, events: Event[] = []): Flight {
  const f = new Flight({ wind, seed }), list = [...events].sort((a, b) => a[0] - b[0]);
  f.start();
  while (f.flying && f.time < 400) { while (list[0] && f.time >= list[0][0]) list.shift()![1](f); f.update(1 / 50); }
  return f;
}
export const home = (f: Flight) => f.phase === 'landed' && Math.hypot(f.p[0] - PAD[0], f.p[2] - PAD[2]) < 1.25;
const pct = (v: number) => `${Math.round(v * 100)}%`, all = (n: number, of: Flight[]) => n === of.length ? 'Home every time' : `Home ${n} of ${of.length} times`;

export function prove(): [string, string][] {
  const rnd = random(2026), at = (from: number, to: number) => from + rnd() * (to - from), closest = (l: Flight[]) => Math.min(...l.map(f => f.log.closest)), many = (n: number, one: (i: number) => Flight) => Array.from({ length: n }, (_, i) => one(i));
  const usual = many(24, i => fly(i / 23 * RULES.takeoff, 1000 + i, [1, 2, 3].map(() => [at(5, 95), f => f.wind.gust()] as Event))), done = usual.filter(f => f.reason === 'done'), early = usual.length - done.length;
  const there = done.reduce((s, f) => s + f.damage.length, 0), found = done.reduce((s, f) => s + f.found.length, 0), left = usual.map(f => f.charge), seen = done.reduce((s, f) => s + f.coverage, 0) / done.length;
  const weak = many(30, i => fly(at(0, 10), 2000 + i, [[at(3, 90), f => f.weaken(at(200, 700))]])), lost = many(12, i => fly(at(0, 10), 3000 + i, [[at(14, 76), f => f.disturb()]])), silent = many(8, i => fly(at(0, 10), 4000 + i, [[at(3, 76), f => f.cutLink()]])), storm = many(8, i => fly(at(0, 9), 5000 + i, [[at(3, 76), f => { f.wind.target = 15; }]]));
  const calm = many(50, i => { const f = new Flight({ wind: at(10.1, 20), seed: 6000 + i }); f.start(); f.update(5); return f; }), stayed = calm.filter(f => f.phase === 'refused' && f.p[1] === PAD[1]).length;
  return [
    [`${usual.length} inspections in wind from 0 to ${RULES.takeoff} m/s, with three gusts each`, early ? `${done.length} finished. ${early} came home early because of the wind` : 'All finished'],
    ['Closest to the turbine', `${closest(usual).toFixed(1)} m. The limit is ${RULES.keep} m`],
    ['Farthest from the planned path', `${Math.max(...usual.map(f => f.log.error)).toFixed(1)} m, in a gust`],
    ['Blade surface in a sharp picture', `${pct(seen)}, with ${found} of ${there} damaged places`],
    ['Battery left after landing', `${pct(Math.min(...left))} to ${pct(Math.max(...left))}`],
    [`Battery draining up to three times faster, from a random moment, ${weak.length} flights`, `${all(weak.filter(home).length, weak)}, with at least ${pct(Math.min(...weak.map(f => f.charge)))} left`],
    [`Position falsified by up to 4.5 m, toward the turbine, ${lost.length} flights`, `Never closer than ${closest(lost).toFixed(1)} m. ${all(lost.filter(home).length, lost)}`],
    [`Link lost, or wind rising to 15 m/s, ${silent.length + storm.length} flights`, all([...silent, ...storm].filter(home).length, [...silent, ...storm])],
    [`Wind above the limit, ${calm.length} attempts to start`, stayed === calm.length ? 'Refused every time' : `Refused ${stayed} times`]
  ];
}
