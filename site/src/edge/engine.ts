/* The 8-bit digit network, in integer arithmetic only. It is the same computation as tools/edge-ai/bench.c, and
   engine.test.ts checks both against the Python reference on every unseen test image, bit for bit. */
import raw from './model.json';
import { sha256 } from '@/security/sha256';

/* the fingerprint covers every weight, bias and scale; it is written by tools/edge-ai/export_site.py */
export const fingerprint = (layers: unknown) => sha256(JSON.stringify(layers));
export const TRUSTED = fingerprint(raw.layers) === raw.sha256;

interface Layer { w: Int8Array; b: number[]; m: number[]; s: number[] }
const bytes = (t: string) => Int8Array.from(atob(t), c => (c.charCodeAt(0) << 24) >> 24);
const L = Object.fromEntries(Object.entries(raw.layers).map(([k, l]) => [k, { ...l, w: bytes(l.w) }])) as Record<'c1' | 'c2' | 'f1' | 'f2', Layer>;
export const META = raw.meta, BENCH = raw.bench, SAMPLES = raw.samples as { x: number[]; y: number }[];

/* (acc * m + 2^(s-1)) >> s without 64-bit integers: m is split into two 16-bit halves, so every step stays exact
   in a double. All shifts in this model are above 16. */
export function requant(acc: number, m: number, s: number): number {
  const hi = Math.floor(m / 65536), lo = m - hi * 65536, low = acc * lo + 2 ** (s - 1);
  return Math.floor((acc * hi + Math.floor(low / 65536)) / 2 ** (s - 16));
}
const u8 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);

function conv(x: Uint8Array, ci: number, co: number, l: Layer): Uint8Array {
  const y = new Uint8Array(co * 64);
  for (let o = 0; o < co; o++) for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    let acc = l.b[o];
    for (let i = 0; i < ci; i++) for (let dr = 0; dr < 3; dr++) for (let dc = 0; dc < 3; dc++) {
      const rr = r + dr - 1, cc = c + dc - 1;
      if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
      acc += l.w[((o * ci + i) * 3 + dr) * 3 + dc] * x[(i * 8 + rr) * 8 + cc];
    }
    y[(o * 8 + r) * 8 + c] = u8(requant(acc, l.m[o], l.s[o]));
  }
  return y;
}
function dense(x: ArrayLike<number>, n: number, out: number, l: Layer, relu: boolean): number[] {
  return Array.from({ length: out }, (_, k) => {
    let acc = l.b[k];
    for (let i = 0; i < n; i++) acc += l.w[k * n + i] * x[i];
    const v = requant(acc, l.m[k], l.s[k]);
    return relu ? u8(v) : v;
  });
}
/* image: 64 whole numbers from 0 (blank) to 16 (full ink). Returns ten integer scores and the first layer's activity. */
export function infer(image: ArrayLike<number>): { scores: number[]; maps: Uint8Array } {
  const a1 = conv(Uint8Array.from(image), 1, 8, L.c1), a2 = conv(a1, 8, 16, L.c2), p = new Uint8Array(256);
  for (let o = 0; o < 16; o++) for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const i = (o * 8 + 2 * r) * 8 + 2 * c;
    p[(o * 4 + r) * 4 + c] = Math.max(a2[i], a2[i + 1], a2[i + 8], a2[i + 9]);
  }
  return { scores: dense(dense(p, 256, 32, L.f1, true), 32, 10, L.f2, false), maps: a1 };
}
export const best = (s: number[]) => s.reduce((b, v, i) => (v > s[b] ? i : b), 0);

/* The dataset was made by scaling each drawing to fit a 32 x 32 grid and counting ink in 4 x 4 blocks. A drawing on
   the page goes through the same steps, so the network sees the kind of image it was trained on. */
export function toDigits(ink: ArrayLike<number>, size: number): number[] | null {
  let x0 = size, y0 = size, x1 = -1, y1 = -1;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (ink[y * size + x]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(32 / h, 26 / w), left = (32 - w * k) / 2, top = (32 - h * k) / 2, out = new Array<number>(64).fill(0);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const sx = Math.floor((x + .5 - left) / k) + x0, sy = Math.floor((y + .5 - top) / k) + y0;
    if (sx >= x0 && sx <= x1 && sy >= y0 && sy <= y1 && ink[sy * size + sx]) out[(y >> 2) * 8 + (x >> 2)]++;
  }
  return out;
}
