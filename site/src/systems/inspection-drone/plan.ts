/* Where to fly: the inspection path, the pictures along it, and the way home from anywhere without coming near the turbine. */
import { TURBINE, clearLine, clearance, toWorld, type Side, type Vec } from './turbine.ts';

export const PAD: Vec = [9, .3, 46];
/* meters, m/s and m/s²: distance from the blade, speed while taking pictures, speed in open air, going up, going down, acceleration, sideways acceleration in a curve */
export const FLY = { stand: 6.2, look: 3, open: 7, up: 4, down: 3.2, accel: 2.2, turn: 2 };
const far = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/* ---------------------------------------------------------------- pictures */
export interface Shot { blade: number; side: Side; r: number; at: Vec; aim: Vec }
/* a little further out near the hub, whose nose sticks out */
const stand = (r: number) => FLY.stand + 1.7 * Math.max(0, 1 - r / 7) ** .8;
const shot = (blade: number, side: Side, r: number, look = r): Shot => ({ blade, side, r: look, at: toWorld(blade, [0, r, side * (side > 0 ? stand(r) : FLY.stand)]), aim: toWorld(blade, [0, look, 0]) });
const LOW = [3.2, 8.4, 13.6, 18.8, 23.9], HIGH = [3, 7.2, 11.4, 15.6, 19.8, 24], LOW_BACK = [13.2, 18.6, 23.9], HIGH_BACK = [11.6, 15.8, 19.9, 24];
export const SHOTS: Shot[] = [
  ...LOW.map(r => shot(0, 1, r)), ...[...LOW_BACK].reverse().map(r => shot(0, -1, r)), shot(0, -1, 9, 8.6), shot(0, -1, 8.4, 5),
  shot(1, -1, 8.4, 4.6), shot(1, -1, 8.6, 7.8), ...HIGH_BACK.map(r => shot(1, -1, r)), ...[...HIGH].reverse().map(r => shot(1, 1, r)),
  ...LOW.map(r => shot(2, 1, r)), ...[...LOW_BACK].reverse().map(r => shot(2, -1, r)), shot(2, -1, 9, 8.6), shot(2, -1, 8.4, 5)
];
/* what lies between two pictures: around a tip, or past the hub at a distance */
function between(a: Shot, b: Shot): Vec[] {
  const R = FLY.stand + .5;
  if (a.blade === b.blade && a.side !== b.side) return [0, 45, 90, 135, 180].map(d => { const t = d * Math.PI / 180; return toWorld(a.blade, [0, TURBINE.length - .4 + R * Math.sin(t), a.side * R * Math.cos(t)]); });
  if (a.blade !== b.blade && a.side < 0) return [toWorld(1, [9.4, 5.4, -FLY.stand])];
  return [];
}

/* ---------------------------------------------------------------- a smooth path with a speed for every point */
export interface Leg { to: Vec; speed: number }
const DS = .1;
export class Path {
  pts: Float64Array; speed: Float64Array; n: number; length: number;
  constructor(from: Vec, legs: Leg[], corner = 2.4) {
    /* straight lines, cut into short pieces */
    const raw: number[] = [...from], limit: number[] = [];
    let a = from;
    for (const l of legs) {
      const d = far(a, l.to), n = Math.max(1, Math.round(d / DS));
      for (let i = 1; i <= n; i++) { raw.push(a[0] + (l.to[0] - a[0]) * i / n, a[1] + (l.to[1] - a[1]) * i / n, a[2] + (l.to[2] - a[2]) * i / n); limit.push(l.speed); }
      a = l.to;
    }
    limit.unshift(limit[0]!);
    /* three moving averages round every corner without ever leaving the space between the lines */
    let p = Float64Array.from(raw);
    const n = p.length / 3, w = Math.round(corner / DS / 2);
    for (let pass = 0; pass < 3; pass++) {
      const q = new Float64Array(p.length), sum = new Float64Array(p.length + 3);
      for (let i = 0; i < p.length; i++) sum[i + 3] = sum[i]! + p[i]!;
      for (let i = 0; i < n; i++) { const k = Math.min(w, i, n - 1 - i); for (let c = 0; c < 3; c++) q[i * 3 + c] = (sum[(i + k + 1) * 3 + c]! - sum[(i - k) * 3 + c]!) / (2 * k + 1); }
      p = q;
    }
    /* equal steps again, then the highest speed each point allows */
    const even: number[] = [p[0]!, p[1]!, p[2]!], cap: number[] = [limit[0]!];
    let left = DS;
    for (let i = 1; i < n; i++) {
      let x = p[i * 3 - 3]!, y = p[i * 3 - 2]!, z = p[i * 3 - 1]!;
      const X = p[i * 3]!, Y = p[i * 3 + 1]!, Z = p[i * 3 + 2]!;
      for (let d = Math.hypot(X - x, Y - y, Z - z); d >= left; d = Math.hypot(X - x, Y - y, Z - z)) { x += (X - x) * left / d; y += (Y - y) * left / d; z += (Z - z) * left / d; even.push(x, y, z); cap.push(limit[i]!); left = DS; }
      left -= Math.hypot(X - x, Y - y, Z - z);
    }
    this.pts = Float64Array.from(even); this.n = cap.length; this.length = (this.n - 1) * DS;
    const v = this.speed = Float64Array.from(cap), P = this.pts;
    for (let i = 1; i < this.n - 1; i++) {
      const j = i * 3, bend = Math.hypot(P[j + 3]! - 2 * P[j]! + P[j - 3]!, P[j + 4]! - 2 * P[j + 1]! + P[j - 2]!, P[j + 5]! - 2 * P[j + 2]! + P[j - 1]!) / DS / DS, climb = (P[j + 4]! - P[j - 2]!) / 2 / DS;
      /* where the way turns back on itself it slows to walking pace, but never stops */
      if (bend > 1e-6) v[i] = Math.min(v[i]!, Math.max(1.1, Math.sqrt(FLY.turn / bend)));
      if (climb > .01) v[i] = Math.min(v[i]!, FLY.up / climb); else if (climb < -.01) v[i] = Math.min(v[i]!, -FLY.down / climb);
    }
    v[0] = v[this.n - 1] = 0;
    for (let i = 1; i < this.n; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * FLY.accel * DS));
    for (let i = this.n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * FLY.accel * DS));
  }
  at(s: number): Vec { const f = Math.max(0, Math.min(this.n - 1.001, s / DS)), i = Math.floor(f) * 3, k = f - Math.floor(f), p = this.pts; return [p[i]! + (p[i + 3]! - p[i]!) * k, p[i + 1]! + (p[i + 4]! - p[i + 1]!) * k, p[i + 2]! + (p[i + 5]! - p[i + 2]!) * k]; }
  /* direction of travel, and how sharply it turns */
  slope(s: number): [Vec, Vec] {
    const i = Math.max(3, Math.min(this.n - 4, Math.round(s / DS))) * 3, p = this.pts, t = [0, 0, 0] as Vec, c = [0, 0, 0] as Vec;
    for (let k = 0; k < 3; k++) { t[k] = (p[i + 9 + k]! - p[i - 9 + k]!) / 6 / DS; c[k] = (p[i + 9 + k]! - 2 * p[i + k]! + p[i - 9 + k]!) / 9 / DS / DS; }
    return [t, c];
  }
  vmax(s: number) { return this.speed[Math.max(1, Math.min(this.n - 1, Math.ceil(s / DS)))]!; }
  nearest(q: Vec, from = 0): number { let b = Infinity, at = 0; for (let i = Math.floor(from / DS); i < this.n; i++) { const j = i * 3, d = (this.pts[j]! - q[0]) ** 2 + (this.pts[j + 1]! - q[1]) ** 2 + (this.pts[j + 2]! - q[2]) ** 2; if (d < b) { b = d; at = i; } } return at * DS; }
}

/* ---------------------------------------------------------------- the way home */
/* Points in open air around the rotor. Two are connected when the straight line between them stays far from the structure. */
export const OVER: Vec = [PAD[0], 9, PAD[2]];
const OPEN: Vec[] = [OVER];
for (const z of [9, 0, -9]) {
  for (const [x, y] of [[15, 8], [-15, 8], [9.5, -19], [-9.5, -19]] as const) OPEN.push(toWorld(1, [x, y, z]));
  for (let b = 0; b < 3; b++) OPEN.push(toWorld(b, [0, TURBINE.length + 8, z]));
}
const MARGIN = 5.2;
const COST = OPEN.map((_, i) => i ? Infinity : 0), NEXT = OPEN.map(() => 0);
{ const link = OPEN.map((a, i) => OPEN.map((b, j) => i !== j && clearLine(a, b, MARGIN) >= MARGIN ? far(a, b) : Infinity));
  for (let k = 0; k < OPEN.length; k++) for (let i = 1; i < OPEN.length; i++) for (let j = 0; j < OPEN.length; j++) if (link[i]![j]! + COST[j]! < COST[i]! - 1e-9) { COST[i] = link[i]![j]! + COST[j]!; NEXT[i] = j; } }
/* the shortest safe route from any point to the air above the pad; the first line that is clear, in order of length, is the shortest */
export function wayHome(p: Vec): Vec[] {
  const need = Math.min(MARGIN - .2, clearance(...p) - .4), order = OPEN.map((_, i) => i).sort((a, b) => far(p, OPEN[a]!) + COST[a]! - far(p, OPEN[b]!) - COST[b]!);
  let i = order.find(k => clearLine(p, OPEN[k]!, need) >= need) ?? order[0]!;
  const route: Vec[] = [OPEN[i]!];
  while (i) { i = NEXT[i]!; route.push(OPEN[i]!); }
  return route;
}

/* the whole inspection from picture `first` on, starting at the pad */
export function inspection(first: number): { path: Path; stops: number[] } {
  const s = SHOTS[first]!, up: Leg[] = [{ to: [PAD[0], 3.4, PAD[2]], speed: 2.5 }, ...(first ? wayHome(s.at).slice(0, -1).reverse().map(to => ({ to, speed: FLY.open })) : []), { to: s.at, speed: FLY.open }];
  for (let i = first + 1; i < SHOTS.length; i++) { const via = between(SHOTS[i - 1]!, SHOTS[i]!); up.push(...via.map(to => ({ to, speed: FLY.look + .8 })), { to: SHOTS[i]!.at, speed: FLY.look }); }
  const path = new Path(PAD, up), stops: number[] = [];
  SHOTS.forEach((x, i) => { stops.push(i < first ? -1 : path.nearest(x.at, i > first ? stops[i - 1]! : 0)); });
  return { path, stops };
}
