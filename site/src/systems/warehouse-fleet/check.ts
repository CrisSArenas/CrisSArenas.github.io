/* An independent witness. It knows nothing about plans or bookings: it only looks at where the bodies are, ten times for every second,
   and compares outlines. An empty robot counts as a disc that contains it at every angle; a carried or standing shelf as a square. */
import type { Fleet } from './sim.ts';
import { CELLS, D, W, xOf, zOf } from './floor.ts';

const DISC = .45, HALF = .45;
export interface Witness { samples: number; collisions: number; entries: number; closest: number; jumps: number; last: string }
export const witness = (): Witness => ({ samples: 0, collisions: 0, entries: 0, closest: Infinity, jumps: 0, last: '' });

interface Body { x: number; z: number; square: boolean }
/* the space between two outlines; below zero they overlap */
function space(ax: number, az: number, aSquare: boolean, bx: number, bz: number, bSquare: boolean): number {
  const dx = Math.abs(ax - bx), dz = Math.abs(az - bz);
  if (!aSquare && !bSquare) return Math.sqrt(dx * dx + dz * dz) - 2 * DISC;
  const w = (aSquare ? HALF : 0) + (bSquare ? HALF : 0), r = (aSquare ? 0 : DISC) + (bSquare ? 0 : DISC), ex = dx - w, ez = dz - w, ox = Math.max(ex, 0), oz = Math.max(ez, 0);
  return Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(ex, ez), 0) - r;
}

const standing = new Uint8Array(CELLS), first = new Int16Array(CELLS), next = new Int16Array(256);
export function look(f: Fleet, w: Witness, before?: Float64Array, dt = .1): Float64Array {
  const n = f.robots.length, bodies: Body[] = [], here = before ?? new Float64Array(n * 2).fill(NaN);
  w.samples++;
  first.fill(-1); standing.fill(0);
  for (const s of f.shelves) if (s.slot >= 0) standing[s.slot] = 1;
  for (let i = 0; i < n; i++) {
    const p = f.pose(i), dx = p.x - here[i * 2]!, dz = p.z - here[i * 2 + 1]!, c = Math.round(p.z) * W + Math.round(p.x);
    if (Math.abs(dx) + Math.abs(dz) > 1.8 * dt * 1.02 + 1e-9) { w.jumps++; w.last = `robot ${i} jumped at ${f.now.toFixed(2)}`; }
    here[i * 2] = p.x; here[i * 2 + 1] = p.z;
    bodies.push({ x: p.x, z: p.z, square: p.loaded });
    next[i] = first[c]!; first[c] = i;
  }
  for (let i = 0; i < n; i++) {
    const a = bodies[i]!, cx = Math.round(a.x), cz = Math.round(a.z);
    for (let z = Math.max(0, cz - 1); z <= Math.min(D - 1, cz + 1); z++) for (let x = Math.max(0, cx - 1); x <= Math.min(W - 1, cx + 1); x++) {
      const c = z * W + x;
      for (let j = first[c]!; j >= 0; j = next[j]!) if (j > i) {
        const b = bodies[j]!, s = space(a.x, a.z, a.square, b.x, b.z, b.square);
        if (s < w.closest) w.closest = s;
        if (s < 0) { w.collisions++; w.last = `robots ${i} and ${j} at ${f.now.toFixed(2)}`; }
      }
      /* a carried shelf against the shelves that stand on the floor */
      if (a.square && standing[c] && space(a.x, a.z, true, x, z, true) < 0) { w.collisions++; w.last = `robot ${i} against a standing shelf at ${f.now.toFixed(2)}`; }
    }
  }
  /* nobody on the cells where a person may be */
  for (const c of f.sealed()) for (const b of bodies) if (space(b.x, b.z, b.square, xOf(c), zOf(c), true) < -.04) { w.entries++; w.last = `a robot in a closed aisle at ${f.now.toFixed(2)}`; }
  return here;
}

/* run for some minutes and look all the time */
export function watch(f: Fleet, minutes: number, w: Witness, dt = .1, each?: (t: number) => void) {
  const end = f.now + minutes * 60;
  let here: Float64Array | undefined;
  while (f.now < end - 1e-9) { f.advance(Math.min(end, f.now + dt)); here = look(f, w, here, dt); each?.(f.now); }
  return w;
}
