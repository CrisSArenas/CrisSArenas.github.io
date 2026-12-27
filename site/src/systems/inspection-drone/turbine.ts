/* The wind turbine in numbers: the shape of a blade, how far any point is from the structure, and where the damage is.
   Meters and radians. y is up, the tower stands at the origin, and the rotor faces +z, into the wind. The 3D model is built from the same functions. */

export type Vec = [number, number, number];
export type Side = 1 | -1;
export const TURBINE = {
  hub: [0, 45, 4.4] as Vec, tilt: 4 * Math.PI / 180, length: 26, root: 1.3, nose: 1.95,
  tower: { top: 43.2, r0: 1.75, r1: 1.1 }, nacelle: { at: [0, 45, -1.1] as Vec, half: [1.55, 1.6, 3.9] as Vec }
};
const { hub: HUB, tilt, length: L, root: R0, tower: TOWER, nacelle: NAC } = TURBINE;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/* ---------------------------------------------------------------- one blade, at distance r from the center of the hub */
const MAX = 5.6, out = (r: number) => clamp((r - MAX) / (L - MAX), 0, 1);
/* 1 where the blade is still a round tube at the hub, 0 where it is a full wing section */
export const round = (r: number) => 1 - step(1.9, MAX, r);
export function chord(r: number) {
  const t = out(r), c = r < MAX ? 1.2 + 1.05 * step(1.9, MAX, r) : .52 + 1.73 * (1 - t) ** 1.12;
  return t > .955 ? c * Math.max(.16, Math.sqrt(1 - ((t - .955) / .0455) ** 2)) : c;
}
export const twist = (r: number) => 13 * Math.PI / 180 * (1 - out(r)) ** 2;
export const thickness = (r: number) => chord(r) * (round(r) + (1 - round(r)) * (.18 + .2 * (1 - out(r)) ** 1.5));

/* A point on the skin. u runs from the leading edge (0) to the trailing edge (1); side 1 faces the wind, -1 faces the tower.
   The result is in the blade's own axes: x along the chord, y along the blade, z out of the rotor plane. */
export function skin(r: number, u: number, side: Side): Vec {
  const c = chord(r), q = round(r), a = twist(r), t = thickness(r) / c, s = Math.sqrt(u);
  const wing = 5 * t * (.2969 * s - .126 * u - .3516 * u * u + .2843 * u ** 3 - .1015 * u ** 4) + .002, half = c * (q * Math.sqrt(u * (1 - u)) + (1 - q) * wing);
  const x = (.3 + .2 * q - u) * c, z = side * half - c * (1 - q) * .1 * u * (1 - u);
  return [x * Math.cos(a) - z * Math.sin(a), r, x * Math.sin(a) + z * Math.cos(a)];
}
/* the outward direction of the skin at that point */
export function normal(r: number, u: number, side: Side): Vec {
  const e = 1e-3, a = skin(r, Math.max(0, u - e), side), b = skin(r, Math.min(1, u + e), side), x = b[0] - a[0], z = b[2] - a[2], n = Math.hypot(x, z) || 1;
  /* a quarter turn of the direction leading edge to trailing edge, away from the middle of the blade */
  return side > 0 ? [z / n, 0, -x / n] : [-z / n, 0, x / n];
}

/* three blades: one up, two down, so that none stands in front of the tower. Numbered in the order they are inspected. */
export interface Axes { chord: Vec; span: Vec; out: Vec }
const lean = (x: number, y: number, z: number): Vec => [x, y * Math.cos(tilt) + z * Math.sin(tilt), -y * Math.sin(tilt) + z * Math.cos(tilt)];
export const ANGLES = [120, 0, 240].map(d => d * Math.PI / 180);
export const BLADES: Axes[] = ANGLES.map(a => ({ chord: lean(Math.cos(a), -Math.sin(a), 0), span: lean(Math.sin(a), Math.cos(a), 0), out: lean(0, 0, 1) }));
export const toWorld = (blade: number, [x, y, z]: Vec, origin = true): Vec => { const b = BLADES[blade]!, o = origin ? HUB : [0, 0, 0]; return [0, 1, 2].map(i => o[i]! + b.chord[i]! * x + b.span[i]! * y + b.out[i]! * z) as Vec; };

/* ---------------------------------------------------------------- distance from a point to the nearest part of the structure */
/* the section every 5 cm: cosine and sine of the twist, both ends of the chord, half the thickness */
const TABLE = new Float64Array(5 * (Math.ceil((L - R0) * 20) + 2));
for (let i = 0; i < TABLE.length; i += 5) { const r = Math.min(L, R0 + i / 100), ax = .3 + .2 * round(r); TABLE.set([Math.cos(twist(r)), Math.sin(twist(r)), ax * chord(r), (ax - 1) * chord(r), thickness(r) / 2], i); }
export function clearance(px: number, py: number, pz: number): number {
  let best = Math.min(Math.hypot(px, pz) - (TOWER.r0 + (TOWER.r1 - TOWER.r0) * clamp(py / TOWER.top, 0, 1)), 1e9);
  if (py > TOWER.top) best = Math.hypot(Math.max(0, best), py - TOWER.top);
  const n = NAC, a = Math.max(0, Math.abs(px - n.at[0]) - n.half[0]), b = Math.max(0, Math.abs(py - n.at[1]) - n.half[1]), c = Math.max(0, Math.abs(pz - n.at[2]) - n.half[2]);
  best = Math.min(best, Math.hypot(a, b, c));
  const dx = px - HUB[0], dy = py - HUB[1], dz = pz - HUB[2];
  best = Math.min(best, Math.hypot(dx, dy, dz) - TURBINE.nose);
  for (const k of BLADES) {
    const y = dx * k.span[0] + dy * k.span[1] + dz * k.span[2], r = clamp(y, R0, L), over = y - r;
    if (Math.abs(over) > best) continue;
    const x = dx * k.chord[0] + dy * k.chord[1] + dz * k.chord[2], z = dx * k.out[0] + dy * k.out[1] + dz * k.out[2];
    if (Math.hypot(x, z) - 2 > best) continue;
    const i = 5 * Math.round((r - R0) * 20), co = TABLE[i]!, si = TABLE[i + 1]!, cx = x * co + z * si, dc = Math.max(0, cx - TABLE[i + 2]!, TABLE[i + 3]! - cx), dt = Math.max(0, Math.abs(z * co - x * si) - TABLE[i + 4]!);
    best = Math.min(best, Math.sqrt(dc * dc + dt * dt + over * over));
  }
  return best;
}
/* the direction that leads away from it fastest */
export function away(p: Vec): Vec {
  const e = .05, g = [0, 1, 2].map(i => { const a = [...p] as Vec, b = [...p] as Vec; a[i]! += e; b[i]! -= e; return clearance(...a) - clearance(...b); }), n = Math.hypot(...g) || 1;
  return g.map(v => v / n) as Vec;
}
/* smallest distance along a straight line, looked at every half meter; it stops looking once the line is closer than `enough` */
export function clearLine(a: Vec, b: Vec, enough = -Infinity): number {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * 2));
  let m = Infinity;
  for (let i = 0; i <= n && m >= enough; i++) m = Math.min(m, clearance(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2] + (b[2] - a[2]) * i / n));
  return m;
}

/* ---------------------------------------------------------------- random numbers that repeat, and the damage they place */
export function random(seed: number) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(next, { normal: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(6.283185307 * next()) });
}
export type Kind = 'crack' | 'edge' | 'burn' | 'paint';
export const KINDS: Record<Kind, string> = { crack: 'Crack in the surface', edge: 'Worn leading edge', burn: 'Lightning mark', paint: 'Peeling paint' };
export interface Damage { id: number; kind: Kind; blade: number; r: number; u: number; side: Side; size: number; at: Vec; normal: Vec }
export function damageFor(seed: number): Damage[] {
  const rnd = random(seed * 7919 + 13), kinds: Kind[] = ['crack', 'edge', 'burn', 'paint'], list: Damage[] = [];
  for (let id = 0; id < 4; id++) {
    const kind = kinds[id]!, side: Side = rnd() < .5 ? 1 : -1;
    for (let k = 0; k < 20; k++) {
      const blade = Math.floor(rnd() * 3), r = kind === 'burn' ? 22 + 3 * rnd() : kind === 'edge' ? 12 + 12 * rnd() : 2.5 + 20 * rnd(), u = kind === 'edge' ? .035 : .28 + .34 * rnd();
      if (list.some(d => d.blade === blade && d.side === side && Math.abs(d.r - r) < 2.5)) continue;
      list.push({ id, kind, blade, r, u, side, size: { crack: 1.1, edge: 1.7, burn: .7, paint: .85 }[kind], at: toWorld(blade, skin(r, u, side)), normal: toWorld(blade, normal(r, u, side), false) });
      break;
    }
  }
  return list;
}
