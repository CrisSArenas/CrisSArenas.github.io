/* What the page may claim: every figure is measured here, on the same code that flies on the page. Each flight has its own wind, gusts, starting errors, sensor noise and a machine that differs a little from its data sheet. */
import { Flight, LIMITS, Rng, WIND_LIMIT, type Fault, type Result } from './sim.ts';

type Extra = (f: Flight, r: Rng) => ((f: Flight) => void) | void;
function batch(n: number, first: number, wind: (r: Rng) => number, extra?: Extra) {
  const out: { f: Flight; r: Result }[] = [];
  for (let i = 0; i < n; i++) { const r = new Rng(first + i), f = new Flight({ wind: wind(r), seed: first + i }), each = extra?.(f, r) || undefined; f.finish(each); out.push({ f, r: f.result! }); }
  return { all: out, landed: out.filter(o => o.r.landed).length, worst: Math.max(...out.map(o => o.r.down)), off: out.reduce((s, o) => s + o.r.off, 0) / n };
}
const KINDS: Fault[] = ['jumps', 'freezes', 'drifts'];
export const anyWind = (r: Rng) => r.next() * WIND_LIMIT;
/* the altimeter breaks at a random moment, in a random way */
export const breakAltimeter: Extra = (_, r) => {
  const at = 1 + 23 * r.next(), kind = KINDS[Math.floor(r.next() * 3)]!, by = (r.next() < .5 ? -1 : 1) * (kind === 'drifts' ? 4 + 16 * r.next() : 20 + 130 * r.next());
  let done = false;
  return f => { if (!done && f.t >= at) { done = true; f.failAltimeter(kind, by); } };
};

export function prove(): [string, string][] {
  const normal = batch(250, 1, anyWind), broken = batch(250, 1001, anyWind, breakAltimeter), second = batch(60, 2001, anyWind, f => { f.failStart(); }), none = batch(20, 3001, anyWind, f => { f.failStart(); f.failStart(); }), storm = batch(60, 4001, () => 20);
  const share = (b: { all: unknown[]; landed: number }) => `${b.landed} of ${b.all.length} landed inside every limit`, found = broken.all.map(o => o.f.pilot.nav.foundAfter).filter(v => v === v).sort((a, b) => a - b), blamed = normal.all.filter(o => !o.f.altimeterOk).length;
  return [
    [`${normal.all.length} landings in wind of 0 to ${WIND_LIMIT} m/s`, share(normal)],
    ['Hardest touchdown of those', `${normal.worst.toFixed(1)} m/s downward. The limit is ${LIMITS.down} m/s`],
    ['Average distance from the center', `${normal.off.toFixed(1)} m`],
    ['The same, but the altimeter fails at a random moment', `${share(broken)}. The hardest touchdown was ${broken.worst.toFixed(1)} m/s`],
    ['Time to notice the failed altimeter', `Half of them within ${found[found.length >> 1]!.toFixed(2)} s, all within ${found.at(-1)!.toFixed(1)} s. ${blamed} healthy altimeters were rejected`],
    ['The first engine start fails', share(second)],
    ['The engine never starts', `Lost every time, and never closer than ${Math.floor(Math.min(...none.all.map(o => o.r.off)))} m to the center of the pad`],
    ['Wind of 20 m/s, twice the limit, with the check switched off', `${share(storm)}. This is why it refuses to start`]
  ];
}
