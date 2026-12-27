/* How hard should each foot push? A small quadratic program: find the ground forces that give the body the push and the turn it needs,
   while no foot pulls on the ground, and none pushes sideways more than friction allows.
   Solved by splitting (ADMM): a least-squares step that ignores the limits, then a step that puts every force back inside its cone. */

/* How much an error counts: side force, height, side force, then turning about the long, upright and cross axis. Staying level matters most. */
export const WEIGHT = [1, 5, 1, 26, 5, 22], SMALL = 2e-3;
const RHO = 1, OVER = 1.6;

/* the nearest force inside the friction cone: sideways at most mu times up, and up at most `hi` */
export function cone(f: Float64Array, o: number, mu: number, hi: number) {
  const x = f[o]!, z = f[o + 2]!, n = f[o + 1]!, t = Math.sqrt(x * x + z * z);
  let up = n, side = t;
  if (t > mu * n) { up = Math.max(0, (n + mu * t) / (1 + mu * mu)); side = mu * up; }
  if (up > hi) { up = hi; side = Math.min(t, mu * up); }
  const k = t > 1e-12 ? side / t : 0;
  f[o] = x * k; f[o + 1] = up; f[o + 2] = z * k;
}

const M = new Float64Array(36), q = new Float64Array(12), free = new Float64Array(12), a = new Float64Array(6), l = new Float64Array(6);
/* `want` is force (x, y, z) then torque (x, y, z). `r` holds the feet relative to the center of mass, three numbers each.
   `f` holds the answer and `dual` the pressure of the limits. Both start from the last answer, so a few rounds are enough. */
export function distribute(want: ArrayLike<number>, r: Float64Array, down: ArrayLike<number | boolean>, mu: number, hi: ArrayLike<number>, f: Float64Array, dual: Float64Array, rounds = 15) {
  const R = RHO + SMALL;
  M.fill(0);
  for (let i = 0; i < 4; i++) {
    const o = 3 * i;
    if (!down[i]) { for (let k = o; k < o + 3; k++) f[k] = dual[k] = free[k] = q[k] = 0; continue; }
    const x = r[o]!, y = r[o + 1]!, z = r[o + 2]!;
    M[0]! += 1; M[7]! += 1; M[14]! += 1;
    M[4]! += z; M[5]! -= y; M[9]! -= z; M[11]! += x; M[15]! += y; M[16]! -= x;
    M[21]! += y * y + z * z; M[28]! += x * x + z * z; M[35]! += x * x + y * y; M[22]! -= x * y; M[23]! -= x * z; M[29]! -= y * z;
  }
  for (let i = 0; i < 6; i++) { M[7 * i]! += R / WEIGHT[i]!; for (let j = 0; j < i; j++) M[6 * i + j] = M[6 * j + i]!; }
  invert6(M);
  for (let k = 0; k < rounds; k++) {
    /* least squares with a pull toward the last answer; six equations are enough because every foot acts on the same body */
    a.fill(0);
    for (let i = 0; i < 4; i++) if (down[i]) {
      const o = 3 * i, x = r[o]!, y = r[o + 1]!, z = r[o + 2]!, w = WEIGHT, tx = w[3]! * want[3]!, ty = w[4]! * want[4]!, tz = w[5]! * want[5]!;
      const u = q[o] = w[0]! * want[0]! + ty * z - tz * y + RHO * (f[o]! - dual[o]!), v = q[o + 1] = w[1]! * want[1]! + tz * x - tx * z + RHO * (f[o + 1]! - dual[o + 1]!), t = q[o + 2] = w[2]! * want[2]! + tx * y - ty * x + RHO * (f[o + 2]! - dual[o + 2]!);
      a[0]! += u; a[1]! += v; a[2]! += t; a[3]! += y * t - z * v; a[4]! += z * u - x * t; a[5]! += x * v - y * u;
    }
    for (let i = 0; i < 6; i++) { const o = 6 * i; l[i] = M[o]! * a[0]! + M[o + 1]! * a[1]! + M[o + 2]! * a[2]! + M[o + 3]! * a[3]! + M[o + 4]! * a[4]! + M[o + 5]! * a[5]!; }
    let most = 0;
    for (let i = 0; i < 4; i++) if (down[i]) {
      const o = 3 * i, x = r[o]!, y = r[o + 1]!, z = r[o + 2]!;
      free[o] = (q[o]! - l[0]! - l[4]! * z + l[5]! * y) / R; free[o + 1] = (q[o + 1]! - l[1]! - l[5]! * x + l[3]! * z) / R; free[o + 2] = (q[o + 2]! - l[2]! - l[3]! * y + l[4]! * x) / R;
      /* back inside the limits, and remember how far it had to be moved */
      const u0 = f[o]!, u1 = f[o + 1]!, u2 = f[o + 2]!;
      for (let j = o; j < o + 3; j++) f[j] = q[j] = OVER * free[j]! + (1 - OVER) * f[j]! + dual[j]!;
      cone(f, o, mu, hi[i]!);
      for (let j = o; j < o + 3; j++) dual[j] = q[j]! - f[j]!;
      most = Math.max(most, Math.abs(f[o]! - u0), Math.abs(f[o + 1]! - u1), Math.abs(f[o + 2]! - u2));
    }
    if (most < .02 && k) break;
  }
}
/* what the program tries to make small, for the tests */
export function cost(want: ArrayLike<number>, r: ArrayLike<number>, f: ArrayLike<number>) {
  const e = Array.from(want, v => -v);
  let c = 0;
  for (let o = 0; o < 12; o += 3) {
    const x = r[o]!, y = r[o + 1]!, z = r[o + 2]!, u = f[o]!, v = f[o + 1]!, w = f[o + 2]!;
    e[0]! += u; e[1]! += v; e[2]! += w; e[3]! += y * w - z * v; e[4]! += z * u - x * w; e[5]! += x * v - y * u;
    c += SMALL * (u * u + v * v + w * w);
  }
  return e.reduce((s, v, i) => s + WEIGHT[i]! * v * v, c) / 2;
}

/* inverse of a symmetric positive 6 by 6 matrix, in place */
const L = new Float64Array(36), N = new Float64Array(36);
export function invert6(S: Float64Array) {
  for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) {
    let v = S[6 * i + j]!;
    for (let k = 0; k < j; k++) v -= L[6 * i + k]! * L[6 * j + k]!;
    L[6 * i + j] = i === j ? Math.sqrt(v) : v / L[6 * j + j]!;
  }
  for (let c = 0; c < 6; c++) for (let i = c; i < 6; i++) {
    let v = i === c ? 1 : 0;
    for (let k = c; k < i; k++) v -= L[6 * i + k]! * N[6 * k + c]!;
    N[6 * i + c] = v / L[6 * i + i]!;
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j <= i; j++) { let v = 0; for (let k = i; k < 6; k++) v += N[6 * k + i]! * N[6 * k + j]!; S[6 * i + j] = S[6 * j + i] = v; }
}
