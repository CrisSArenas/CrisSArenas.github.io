/* Planning in space and time.

   The booking table lists, for every cell, who owns it and from when to when. A cell has one owner at a time, and a robot owns a cell from the
   last moment at which it could still stop before it. So at any instant all robots can brake without entering a cell of somebody else,
   and two robots can neither be in one cell nor swap places.

   A route is found with A* over safe intervals (SIPP, Phillips and Likhachev 2011): a state is a cell, a heading and one gap between two bookings of
   that cell, and only the earliest arrival in each gap matters. The steps are whole runs and quarter turns with their real acceleration, so the plan is
   the motion. The estimate for the way that is left is the exact travel time on an empty floor. */
import { CELLS, FLOOR, KIND, SLOT, W, xOf, zOf } from './floor.ts';
import { TABLES, type Table } from './motion.ts';

export interface Run { kind: 'run'; t0: number; t1: number; cell: number; axis: number; sign: number; n: number }
export interface Turn { kind: 'turn'; t0: number; t1: number; cell: number; axis: number }
export type Seg = Run | Turn;
export interface Booking { cell: number; from: number; to: number }
export interface Route { segs: Seg[]; book: Booking[]; end: number; goal: number; axis: number; searched: number }
/* where a new plan may begin: standing in a cell, or in the middle of a run that can still end at several cells */
export type Start = { at: 'rest'; cell: number; axis: number; now: number; /* free to go from here on */ time: number } | { at: 'run'; run: Run; now: number };

const EPS = 1e-6, STEP = [1, W];

export class Bookings {
  from: number[][] = Array.from({ length: CELLS }, () => []);
  to: number[][] = Array.from({ length: CELLS }, () => []);
  who: number[][] = Array.from({ length: CELLS }, () => []);
  mine = new Map<number, number[]>();

  add(id: number, book: Booking[], now: number) {
    let cells = this.mine.get(id);
    if (!cells) this.mine.set(id, cells = []);
    for (const b of book) {
      if (b.to <= now) continue;
      const f = this.from[b.cell]!, t = this.to[b.cell]!, w = this.who[b.cell]!;
      while (t.length && t[0]! < now - 1) { f.shift(); t.shift(); w.shift(); }
      let i = f.length;
      while (i > 0 && f[i - 1]! > b.from) i--;
      f.splice(i, 0, b.from); t.splice(i, 0, b.to); w.splice(i, 0, id);
      cells.push(b.cell);
    }
  }
  drop(id: number) {
    for (const c of this.mine.get(id) ?? []) {
      const w = this.who[c]!;
      for (let i = w.length - 1; i >= 0; i--) if (w[i] === id) { this.from[c]!.splice(i, 1); this.to[c]!.splice(i, 1); w.splice(i, 1); }
    }
    this.mine.set(id, []);
  }
  /* everyone else who has booked one of these cells at the same time */
  clash(id: number, book: Booking[], out: Set<number>) {
    for (const b of book) {
      const f = this.from[b.cell]!, t = this.to[b.cell]!, w = this.who[b.cell]!;
      for (let i = 0; i < f.length; i++) if (w[i] !== id && f[i]! < b.to - EPS && t[i]! > b.from + EPS) out.add(w[i]!);
    }
    return out;
  }
}

/* ---- the floor as one kind of robot sees it. Empty robots also drive under shelves; loaded ones keep to the aisles and lanes. */
export class FloorMap {
  shut = new Uint8Array(CELLS);
  private open: [Uint8Array, Uint8Array] = [new Uint8Array(CELLS), new Uint8Array(CELLS)];
  private known = new Map<number, Float64Array>();
  private static shared = new Map<string, Map<number, Float64Array>>();
  constructor() { this.close([]); }
  close(cells: number[]) {
    this.shut.fill(0);
    for (const c of cells) this.shut[c] = 1;
    for (let c = 0; c < CELLS; c++) { this.open[1][c] = KIND[c] === FLOOR ? 1 : 0; this.open[0][c] = KIND[c] === FLOOR || KIND[c] === SLOT ? 1 : 0; }
    const key = [...cells].sort((a, b) => a - b).join();
    let m = FloorMap.shared.get(key);
    if (!m) { for (const old of FloorMap.shared.keys()) if (FloorMap.shared.size > 30 && old) { FloorMap.shared.delete(old); break; } FloorMap.shared.set(key, m = new Map()); }
    this.known = m;
  }
  passable(mode: number) { return this.open[mode as 0 | 1]; }
  /* exact travel time to the goal on an empty floor, for every cell and heading (Dijkstra, backward from the goal) */
  toGoal(mode: number, goal: number): Float64Array {
    const key = goal * 2 + mode, hit = this.known.get(key);
    if (hit) return hit;
    const h = new Float64Array(CELLS * 2).fill(Infinity), T = TABLES[mode as 0 | 1], open = this.passable(mode), shut = this.shut, heap = new Heap();
    for (const a of [0, 1]) { h[goal * 2 + a] = 0; heap.push(0, goal * 2 + a); }
    while (heap.size) {
      const g = heap.top(), s = heap.pop();
      if (g > h[s]!) continue;
      const c = s >> 1, a = s & 1, turned = g + T.d.turn;
      if (turned < h[s ^ 1]!) { h[s ^ 1] = turned; heap.push(turned, s ^ 1); }
      if (c !== goal && !open[c]) continue;
      for (const sign of [1, -1]) for (let n = 1, w = c; ; n++) {
        const u = w + sign * STEP[a]!;
        if (!inside(w, u) || !KIND[u] || (shut[w] && !shut[u])) break;
        const t = g + T.time[n]!;
        if (t < h[u * 2 + a]!) { h[u * 2 + a] = t; heap.push(t, u * 2 + a); }
        if (!open[u]) break;
        w = u;
      }
    }
    this.known.set(key, h);
    return h;
  }
}
const inside = (a: number, b: number) => b >= 0 && b < CELLS && (xOf(a) === xOf(b) || zOf(a) === zOf(b));

/* ---- a small binary heap over typed arrays */
class Heap {
  size = 0; private f = new Float64Array(4096); private v = new Int32Array(4096);
  clear() { this.size = 0; }
  top() { return this.f[0]!; }
  push(f: number, v: number) {
    if (this.size === this.f.length) { const a = new Float64Array(this.size * 2), b = new Int32Array(this.size * 2); a.set(this.f); b.set(this.v); this.f = a; this.v = b; }
    let i = this.size++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.f[p]! <= f) break; this.f[i] = this.f[p]!; this.v[i] = this.v[p]!; i = p; }
    this.f[i] = f; this.v[i] = v;
  }
  pop(): number {
    const out = this.v[0]!, f = this.f[--this.size]!, v = this.v[this.size]!, n = this.size;
    let i = 0;
    for (;;) { let k = 2 * i + 1; if (k >= n) break; if (k + 1 < n && this.f[k + 1]! < this.f[k]!) k++; if (this.f[k]! >= f) break; this.f[i] = this.f[k]!; this.v[i] = this.v[k]!; i = k; }
    this.f[i] = f; this.v[i] = v;
    return out;
  }
}

const GAPS = 40, STATES = CELLS * 2 * GAPS;
const best = new Float64Array(STATES), stamp = new Int32Array(STATES), from = new Int32Array(STATES), len = new Int16Array(STATES), begin = new Float64Array(STATES), heap = new Heap();
let round = 0;
export const LIMIT = 30000;

/* the quickest route from `start` to `goal` that touches no booking of another robot, or null. The robot's own bookings must have been removed first. */
export function search(table: Bookings, map: FloorMap, mode: number, start: Start, goal: number, limit = LIMIT): Route | null {
  const T = TABLES[mode as 0 | 1], h = map.toGoal(mode, goal), open = map.passable(mode), shut = map.shut, F = table.from, E = table.to;
  round++;
  heap.clear();
  const gapAt = (c: number, t: number) => { const e = E[c]!, f = F[c]!; let i = 0; while (i < f.length && e[i]! <= t + EPS) i++; return i; };
  const put = (s: number, t: number, parent: number, n: number, t0: number) => {
    if (stamp[s] === round && best[s]! <= t + EPS) return;
    const left = h[(s / GAPS) | 0]!;
    if (left === Infinity) return;
    stamp[s] = round; best[s] = t; from[s] = parent; len[s] = n; begin[s] = t0;
    heap.push(t + left, s);
  };
  const id = (c: number, a: number, g: number) => (c * 2 + a) * GAPS + g;

  /* a place that is not a through road may be left again if the robot is already there */
  let home = -1;
  if (start.at === 'rest') {
    home = start.cell;
    const g = gapAt(start.cell, start.now);
    if (g < F[start.cell]!.length && F[start.cell]![g]! <= start.time) return null;
    if (g < GAPS) put(id(start.cell, start.axis, g), start.time, -1, 0, start.time);
  } else {
    /* still driving: the run may end at any cell where the robot can still stop */
    const { run, now } = start, el = now - run.t0, step = run.sign * STEP[run.axis]!;
    let first = 1;
    while (first < run.n && T.brake[first]! < el) first++;
    home = run.cell + step * first;
    for (let n = first; ; n++) {
      if (n > first) {
        const u = run.cell + step * (n - 1), c = u + step;
        if (T.brake[first]! < el || !inside(u, c) || !(open[c] || c === goal) || (shut[c] && !shut[u]) || (u !== run.cell && !open[u])) break;
      }
      const c = run.cell + step * n, give = T.give[n]!;
      let free = true;
      for (let i = 0; i <= n && free; i++) {
        const u = run.cell + step * i, a = Math.max(now, run.t0 + T.take[i]!), b = run.t0 + (i < n ? give[i]! : T.time[n]!), f = F[u]!, e = E[u]!;
        for (let q = 0; q < f.length; q++) if (e[q]! > a + EPS && f[q]! < b - EPS) { free = false; break; }
      }
      if (!free) continue;
      const g = gapAt(c, Math.max(now, run.t0 + T.take[n]!));
      if (g < GAPS) put(id(c, run.axis, g), run.t0 + T.time[n]!, -1, run.sign * n, run.t0);
    }
  }

  let searched = 0;
  while (heap.size) {
    const f = heap.top(), s = heap.pop(), k = (s / GAPS) | 0, g = s - k * GAPS, c = k >> 1, a = k & 1, t = best[s]!;
    if (f > t + h[k]! + EPS) continue;
    const fc = F[c]!, end = g < fc.length ? fc[g]! : Infinity;
    if (c === goal && end === Infinity) return trace(T, start, s, goal, searched);
    if (++searched > limit) return null;
    if (t + T.d.turn < end) put(s + (a ? -GAPS : GAPS), t + T.d.turn, s, 0, t);
    if (c !== goal && !open[c] && c !== home) continue;
    for (let sign = 1; sign >= -1; sign -= 2) {
      const step = sign * STEP[a]!;
      let low = t, prev = c, busy = 0;
      for (let n = 1; n < T.time.length; n++) {
        const u = c + step * n;
        if (!inside(prev, u) || !(open[u] || u === goal) || (shut[u] && !shut[prev])) break;
        const fu = F[u]!, eu = E[u]!;
        if (fu.length) near[busy++] = n;
        /* stop here: once for every gap that can still be reached before this robot has to be gone */
        let t0 = busy ? fit(T, F, E, c, step, n, low, end, busy) : low + T.give[n]![0]! > end ? Infinity : low;
        while (t0 < Infinity) {
          let gu = 0;
          const own = t0 + T.take[n]!;
          while (gu < fu.length && eu[gu]! <= own + EPS) gu++;
          if (gu < GAPS) put(id(u, a, gu), t0 + T.time[n]!, s, sign * n, t0);
          if (gu >= fu.length) break;
          t0 = fit(T, F, E, c, step, n, eu[gu]! - T.take[n]!, end, busy);
        }
        if (!open[u]) break;
        /* drive through: the earliest start for which the cell is free while passing */
        for (let q = 0; q < fu.length; q++) if (eu[q]! > low + T.take[n]! + EPS && fu[q]! < low + T.pass[n]! - EPS) low = eu[q]! - T.take[n]!;
        if (low + T.pass[0]! > end) break;
        prev = u;
      }
    }
  }
  return null;
}

/* the earliest start, at or after t0, for a run of n cells that finds every cell free, or Infinity. `near` lists the cells of the run that have bookings at all. */
const near = new Int16Array(64);
function fit(T: Table, F: number[][], E: number[][], c: number, step: number, n: number, t0: number, end: number, busy: number): number {
  const give = T.give[n]!, take = T.take;
  for (;;) {
    if (t0 + give[0]! > end) return Infinity;
    let moved = false;
    for (let k = 0; k < busy; k++) {
      const i = near[k]!, u = c + step * i, f = F[u]!, e = E[u]!;
      for (let q = 0; q < f.length; q++) if (e[q]! > t0 + take[i]! + EPS && f[q]! < t0 + (i < n ? give[i]! : T.time[n]!) - EPS) { t0 = e[q]! - take[i]!; moved = true; }
    }
    if (!moved) return t0;
    if (t0 === Infinity) return Infinity;
  }
}

function trace(T: Table, start: Start, last: number, goal: number, searched: number): Route {
  const chain: number[] = [];
  for (let s = last; s !== -1; s = from[s]!) chain.push(s);
  chain.reverse();
  const segs: Seg[] = [], book: Booking[] = [];
  let here = start.at === 'rest' ? start.cell : start.run.cell, held = start.at === 'rest' ? start.now : -1;
  const drive = (t0: number, axis: number, sign: number, n: number) => {
    const step = sign * STEP[axis]!, give = T.give[n]!;
    segs.push({ kind: 'run', t0, t1: t0 + T.time[n]!, cell: here, axis, sign, n });
    book.push({ cell: here, from: held < 0 ? t0 : held, to: t0 + give[0]! });
    for (let i = 1; i < n; i++) book.push({ cell: here + step * i, from: t0 + T.take[i]!, to: t0 + give[i]! });
    here += step * n; held = t0 + T.take[n]!;
  };
  chain.forEach((s, i) => {
    const axis = ((s / GAPS) | 0) & 1, n = len[s]!, t0 = begin[s]!;
    if (n) drive(t0, axis, Math.sign(n), Math.abs(n));
    else if (i) segs.push({ kind: 'turn', t0, t1: best[s]!, cell: here, axis: axis ^ 1 });
  });
  book.push({ cell: here, from: held, to: Infinity });
  return { segs, book, end: best[last]!, goal, axis: ((last / GAPS) | 0) & 1, searched };
}

/* the shortest thing a moving robot can still do: finish the turn, or stop at the first cell it can. It then stays there. */
export function stopRoute(mode: number, start: Start): Route {
  const T = TABLES[mode as 0 | 1];
  if (start.at === 'rest') return { segs: [], book: [{ cell: start.cell, from: start.now, to: Infinity }], end: start.time, goal: start.cell, axis: start.axis, searched: 0 };
  const { run, now } = start, step = run.sign * STEP[run.axis]!;
  let n = 1;
  while (n < run.n && T.brake[n]! < now - run.t0) n++;
  const goal = run.cell + step * n, book: Booking[] = [];
  for (let i = 0; i <= n; i++) book.push({ cell: run.cell + step * i, from: run.t0 + T.take[i]!, to: i < n ? run.t0 + T.give[n]![i]! : Infinity });
  return { segs: [{ ...run, n, t1: run.t0 + T.time[n]! }], book, end: run.t0 + T.time[n]!, goal, axis: run.axis, searched: 0 };
}
