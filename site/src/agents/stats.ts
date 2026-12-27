/* Small numerical tools shared by the agents. Everything is seeded, so every figure can be produced again. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function normal(rnd: () => number): () => number {
  let spare: number | null = null;
  return () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u = 0, v = 0, s = 0;
    do { u = 2 * rnd() - 1; v = 2 * rnd() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const k = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * k;
    return u * k;
  };
}
export const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
export const mean = (a: number[]) => sum(a) / a.length;
export const sd = (a: number[]) => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
export const round = (x: number, d = 2) => { const v = Number(x.toFixed(d)); return Object.is(v, -0) ? 0 : v; };
/* the standard normal distribution, accurate to about 1e-7 */
export function phi(z: number): number {
  const t = 1 / (1 + .2316419 * Math.abs(z)), p = Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z >= 0 ? 1 - p : p;
}

/* inverse of a small symmetric matrix */
export function invert(m: number[][]): number[][] {
  const n = m.length, a = m.map((r, i) => [...r, ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r]![c]!) > Math.abs(a[p]![c]!)) p = r;
    [a[c], a[p]] = [a[p]!, a[c]!];
    const d = a[c]![c]!;
    if (Math.abs(d) < 1e-14) throw new Error('The numbers do not determine an answer');
    a[c] = a[c]!.map(v => v / d);
    for (let r = 0; r < n; r++) if (r !== c) { const f = a[r]![c]!; a[r] = a[r]!.map((v, k) => v - f * a[c]![k]!); }
  }
  return a.map(r => r.slice(n));
}
/* least squares with an intercept: coefficients (intercept first), their standard errors, and the share explained */
export function regress(y: number[], xs: number[][]) {
  const X = y.map((_, i) => [1, ...xs.map(x => x[i]!)]), k = X[0]!.length, n = y.length;
  const XtX = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => sum(X.map(r => r[a]! * r[b]!)))), inv = invert(XtX), Xty = Array.from({ length: k }, (_, a) => sum(X.map((r, i) => r[a]! * y[i]!)));
  const beta = inv.map(r => sum(r.map((v, j) => v * Xty[j]!))), res = y.map((v, i) => v - sum(X[i]!.map((x, j) => x * beta[j]!))), s2 = sum(res.map(e => e * e)) / (n - k), m = mean(y);
  return { beta, se: inv.map((r, i) => Math.sqrt(s2 * r[i]!)), r2: 1 - sum(res.map(e => e * e)) / sum(y.map(v => (v - m) ** 2)), res };
}
