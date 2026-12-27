/* The physics: one rigid body that moves freely in space and four legs with three motors each, 18 degrees of freedom together.
   Nothing holds the body up except what the feet (or, after a fall, the body itself) push against the ground.
   Contact is solved for speeds: the ground can push but never pull, and friction is limited to mu times that push. */
import { invert6 } from './forces.ts';
import { HIPS, LIMITS, ROBOT, SIDE, type V3 } from './leg.ts';

export const G = 9.81, STEP = 1 / 500;
const { foot: MF, thigh: L1, shank: L2, side: D, armature: ARM, mass: MASS } = ROBOT, KNEE = .04;

/* spheres that stand for the outside of the body once it touches the ground: skids, back, nose, tail and hip motors */
const SHELL: [number, number, number, number][] = [];
for (const z of [-1, 1]) {
  for (const x of [-1, 1]) SHELL.push([x * .3, -.085, z * .075, .03], [x * .36, .06, z * .07, .035], [x * .42, -.01, z * .06, .05], [x * .31, 0, z * .2, .065]);
}
SHELL.push([.24, .14, 0, .05]);

const ROWS = 3 * (8 + SHELL.length) + 12;

export class Machine {
  /* position of the body, turn as a quaternion (w, x, y, z) and as a matrix, joint angles, and all speeds: 3 straight, 3 turning, 12 joints */
  p: V3 = [0, ROBOT.height, 0]; Q = new Float64Array([1, 0, 0, 0]); R = new Float64Array(9); q = new Float64Array(12); u = new Float64Array(18);
  /* motor torques, joint friction, and an outside force with the point (from the body center) it presses on */
  tau = new Float64Array(12); drag = new Float64Array(12).fill(.4); push: V3 = [0, 0, 0]; pushAt: V3 = [0, 0, 0];
  /* feet from the body center, their speed, how they move with the joints (three columns for each leg) */
  r = new Float64Array(12); vf = new Float64Array(12); J = new Float64Array(36);
  /* what the ground did in the last step, in newtons; `belly` counts touching points of the body and knees */
  force = new Float64Array(12); belly = 0; slip = new Float64Array(4);
  /* grip of the ground, and its height at a place */
  mu = .8; ground: (x: number, z: number) => number = () => 0;

  private rk = new Float64Array(12); private Jk = new Float64Array(36);
  private inv = new Float64Array(36); private K = new Float64Array(72); private S = new Float64Array(36);
  private jb = new Float64Array(6 * ROWS); private jl = new Float64Array(3 * ROWS); private xb = new Float64Array(6 * ROWS); private xl = new Float64Array(3 * ROWS); private leg = new Int8Array(ROWS); private d = new Float64Array(ROWS); private goal = new Float64Array(ROWS); private lam = new Float64Array(ROWS); private v0 = new Float64Array(ROWS); private B = new Float64Array(6); private own = new Float64Array(12); private kind = new Uint8Array(ROWS); private rows = 0;
  private a = new Float64Array(18); private t6 = new Float64Array(6); private warm = new Float64Array(12);

  constructor() { this.look(); }

  /* where everything is, from the joint angles */
  look() {
    const { R, Q, q, u, r, vf, J, rk, Jk } = this, [w, x, y, z] = Q as unknown as [number, number, number, number];
    R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
    R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
    R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
    for (let i = 0; i < 4; i++) {
      const s = SIDE[i]!, h = HIPS[i]!, f = -s * q[3 * i]!, c = Math.cos(f), n = Math.sin(f), a = q[3 * i + 1]!, b = a + q[3 * i + 2]!, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), Z = s * D;
      const kx = L1 * sa, ky = -L1 * ca, X = kx + L2 * sb, Y = ky - L2 * cb;
      this.turn(h[0] + X, h[1] + Y * c - Z * n, h[2] + Y * n + Z * c, r, 3 * i);
      this.turn(h[0] + kx, h[1] + ky * c - Z * n, h[2] + ky * n + Z * c, rk, 3 * i);
      this.turn(0, s * (Y * n + Z * c), -s * (Y * c - Z * n), J, 9 * i);
      this.turn(-Y, X * c, X * n, J, 9 * i + 3);
      this.turn(L2 * cb, L2 * sb * c, L2 * sb * n, J, 9 * i + 6);
      this.turn(0, s * (ky * n + Z * c), -s * (ky * c - Z * n), Jk, 9 * i);
      this.turn(-ky, kx * c, kx * n, Jk, 9 * i + 3);
      const o = 3 * i, rx = r[o]!, ry = r[o + 1]!, rz = r[o + 2]!, wx = u[3]!, wy = u[4]!, wz = u[5]!, k = 9 * i, d0 = u[6 + o]!, d1 = u[7 + o]!, d2 = u[8 + o]!;
      vf[o] = u[0]! + wy * rz - wz * ry + J[k]! * d0 + J[k + 3]! * d1 + J[k + 6]! * d2;
      vf[o + 1] = u[1]! + wz * rx - wx * rz + J[k + 1]! * d0 + J[k + 4]! * d1 + J[k + 7]! * d2;
      vf[o + 2] = u[2]! + wx * ry - wy * rx + J[k + 2]! * d0 + J[k + 5]! * d1 + J[k + 8]! * d2;
    }
  }
  private turn(x: number, y: number, z: number, out: Float64Array, o: number) {
    const R = this.R;
    out[o] = R[0]! * x + R[1]! * y + R[2]! * z; out[o + 1] = R[3]! * x + R[4]! * y + R[5]! * z; out[o + 2] = R[6]! * x + R[7]! * y + R[8]! * z;
  }

  /* the mass matrix, split into body and legs so that solving with it is cheap */
  private build(dt: number) {
    const { R, r, J, inv, K, S, drag } = this, I = ROBOT.inertia;
    S.fill(0);
    S[0] = S[7] = S[14] = MASS;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) { let v = 0; for (let k = 0; k < 3; k++) v += R[3 * a + k]! * I[k]! * R[3 * b + k]!; S[6 * (a + 3) + b + 3] = v; }
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, x = r[o]!, y = r[o + 1]!, z = r[o + 2]!, j = 9 * i;
      S[4]! += MF * z; S[5]! -= MF * y; S[9]! -= MF * z; S[11]! += MF * x; S[15]! += MF * y; S[16]! -= MF * x;
      S[21]! += MF * (y * y + z * z); S[28]! += MF * (x * x + z * z); S[35]! += MF * (x * x + y * y);
      S[22]! -= MF * x * y; S[23]! -= MF * x * z; S[29]! -= MF * y * z; S[27]! -= MF * x * y; S[33]! -= MF * x * z; S[34]! -= MF * y * z;
      const dot = (a: number, b: number) => MF * (J[j + 3 * a]! * J[j + 3 * b]! + J[j + 3 * a + 1]! * J[j + 3 * b + 1]! + J[j + 3 * a + 2]! * J[j + 3 * b + 2]!);
      const a = dot(0, 0) + ARM + dt * drag[o]!, b = dot(0, 1), c = dot(0, 2), e = dot(1, 1) + ARM + dt * drag[o + 1]!, f = dot(1, 2), h = dot(2, 2) + ARM + dt * drag[o + 2]!;
      const A = e * h - f * f, B = c * f - b * h, C = b * f - c * e, det = 1 / (a * A + b * B + c * C);
      inv[j] = A * det; inv[j + 1] = inv[j + 3] = B * det; inv[j + 2] = inv[j + 6] = C * det;
      inv[j + 4] = (a * h - c * c) * det; inv[j + 5] = inv[j + 7] = (b * c - a * f) * det; inv[j + 8] = (a * e - b * b) * det;
      /* how the joints and the body share momentum, times the inverse of the leg block */
      const m = this.t18;
      for (let k = 0; k < 3; k++) {
        const u = MF * J[j + 3 * k]!, v = MF * J[j + 3 * k + 1]!, w = MF * J[j + 3 * k + 2]!;
        m[k] = u; m[3 + k] = v; m[6 + k] = w; m[9 + k] = y * w - z * v; m[12 + k] = z * u - x * w; m[15 + k] = x * v - y * u;
      }
      const kk = 18 * i;
      for (let g = 0; g < 6; g++) for (let k = 0; k < 3; k++) K[kk + 3 * g + k] = m[3 * g]! * inv[j + k]! + m[3 * g + 1]! * inv[j + 3 + k]! + m[3 * g + 2]! * inv[j + 6 + k]!;
      for (let g = 0; g < 6; g++) for (let l = g; l < 6; l++) S[6 * g + l]! -= K[kk + 3 * g]! * m[3 * l]! + K[kk + 3 * g + 1]! * m[3 * l + 1]! + K[kk + 3 * g + 2]! * m[3 * l + 2]!;
    }
    for (let g = 0; g < 6; g++) for (let l = 0; l < g; l++) S[6 * g + l] = S[6 * l + g]!;
    invert6(S);
  }
  private t18 = new Float64Array(18);

  /* One contact or end stop. Written against the body and its own leg only: the body part already contains how that leg passes the push on,
     so the other three legs have to be updated just once, at the end. */
  private row(kind: number, leg: number, goal: number) {
    const n = this.rows++, { jb, jl, xb, xl, K, S, inv, u } = this, b = 6 * n, l = 3 * n, x = jl[l]!, y = jl[l + 1]!, z = jl[l + 2]!;
    this.kind[n] = kind; this.leg[n] = leg; this.goal[n] = goal; this.lam[n] = 0;
    let v = 0, d = 1e-9;
    for (let g = 0; g < 6; g++) { v += jb[b + g]! * u[g]!; if (leg >= 0) { const k = 18 * leg + 3 * g; jb[b + g]! -= K[k]! * x + K[k + 1]! * y + K[k + 2]! * z; } }
    for (let g = 0; g < 6; g++) {
      const o = 6 * g, a = S[o]! * jb[b]! + S[o + 1]! * jb[b + 1]! + S[o + 2]! * jb[b + 2]! + S[o + 3]! * jb[b + 3]! + S[o + 4]! * jb[b + 4]! + S[o + 5]! * jb[b + 5]!;
      xb[b + g] = a; d += a * jb[b + g]!;
    }
    if (leg >= 0) for (let k = 0; k < 3; k++) {
      const o = 9 * leg + 3 * k, a = inv[o]! * x + inv[o + 1]! * y + inv[o + 2]! * z;
      xl[l + k] = a; d += a * jl[l + k]!; v += jl[l + k]! * u[6 + 3 * leg + k]!;
    }
    this.v0[n] = v; this.d[n] = 1 / d;
  }
  /* a point that may touch the ground: one row up, two rows sideways */
  private touch(rx: number, ry: number, rz: number, leg: number, J: Float64Array | null, gap: number, dt: number) {
    const { jb, jl } = this, goal = gap > 0 ? -gap / dt : Math.min(.6, .15 * Math.max(0, -gap - 4e-4) / dt);
    for (let k = 0; k < 3; k++) {
      const b = 6 * this.rows, l = 3 * this.rows;
      for (let g = 0; g < 6; g++) jb[b + g] = 0;
      if (k === 0) { jb[b + 1] = 1; jb[b + 3] = -rz; jb[b + 5] = rx; } else if (k === 1) { jb[b] = 1; jb[b + 4] = rz; jb[b + 5] = -ry; } else { jb[b + 2] = 1; jb[b + 3] = ry; jb[b + 4] = -rx; }
      const c = k === 0 ? 1 : k === 1 ? 0 : 2;
      for (let j = 0; j < 3; j++) jl[l + j] = J ? J[9 * leg + 3 * j + c]! : 0;
      this.row(k, leg, k ? 0 : goal);
    }
  }

  step(dt = STEP) {
    const { u, a, tau, r, vf, J, R, q, jb, jl, lam, d, goal, kind, rk, Jk, p } = this;
    this.build(dt);
    /* gravity, spinning and everything that is not a contact */
    a.fill(0);
    const [fx, fy, fz] = this.push, [ax, ay, az] = this.pushAt, wx = u[3]!, wy = u[4]!, wz = u[5]!, I = ROBOT.inertia;
    a[0] = fx; a[1] = fy - MASS * G; a[2] = fz; a[3] = ay * fz - az * fy; a[4] = az * fx - ax * fz; a[5] = ax * fy - ay * fx;
    const lx = (R[0]! * wx + R[3]! * wy + R[6]! * wz) * I[0], ly = (R[1]! * wx + R[4]! * wy + R[7]! * wz) * I[1], lz = (R[2]! * wx + R[5]! * wy + R[8]! * wz) * I[2];
    const hx = R[0]! * lx + R[1]! * ly + R[2]! * lz, hy = R[3]! * lx + R[4]! * ly + R[5]! * lz, hz = R[6]! * lx + R[7]! * ly + R[8]! * lz;
    a[3]! -= wy * hz - wz * hy; a[4]! -= wz * hx - wx * hz; a[5]! -= wx * hy - wy * hx;
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, j = 9 * i, s = SIDE[i]!, f = -s * q[o]!, c = Math.cos(f), n = Math.sin(f), h = q[o + 1]!, b = h + q[o + 2]!, d0 = -s * u[6 + o]!, d1 = u[7 + o]!, d2 = d1 + u[8 + o]!;
      const Y = -L1 * Math.cos(h) - L2 * Math.cos(b), Yd = L1 * Math.sin(h) * d1 + L2 * Math.sin(b) * d2, Z = s * D;
      const cx = -L1 * d1 * d1 * Math.sin(h) - L2 * d2 * d2 * Math.sin(b), cy = L1 * d1 * d1 * Math.cos(h) + L2 * d2 * d2 * Math.cos(b) - d0 * d0 * Y, cz = 2 * d0 * Yd - d0 * d0 * Z;
      const by = cy * c - cz * n, bz = cy * n + cz * c, x = r[o]!, y = r[o + 1]!, z = r[o + 2]!;
      /* speed of the foot against the body, and the acceleration it has without any joint accelerating */
      const vx = vf[o]! - u[0]! - (wy * z - wz * y), vy = vf[o + 1]! - u[1]! - (wz * x - wx * z), vz = vf[o + 2]! - u[2]! - (wx * y - wy * x);
      const ex = wy * z - wz * y + 2 * vx, ey = wz * x - wx * z + 2 * vy, ez = wx * y - wy * x + 2 * vz;
      const gx = MF * (R[0]! * cx + R[1]! * by + R[2]! * bz + wy * ez - wz * ey), gy = MF * (R[3]! * cx + R[4]! * by + R[5]! * bz + wz * ex - wx * ez), gz = MF * (R[6]! * cx + R[7]! * by + R[8]! * bz + wx * ey - wy * ex), up = gy + MF * G;
      a[0]! -= gx; a[1]! -= gy; a[2]! -= gz;
      a[3]! -= y * gz - z * up; a[4]! -= z * gx - x * gz; a[5]! -= x * up - y * gx;
      for (let k = 0; k < 3; k++) a[6 + o + k]! += tau[o + k]! - this.drag[o + k]! * u[6 + o + k]! - (J[j + 3 * k]! * gx + J[j + 3 * k + 1]! * up + J[j + 3 * k + 2]! * gz);
    }
    this.free(a, dt);

    /* everything that touches, or could touch within this step */
    this.rows = 0;
    const feet = [-1, -1, -1, -1];
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, gap = p[1] + r[o + 1]! - ROBOT.radius - this.ground(p[0] + r[o]!, p[2] + r[o + 2]!);
      if (gap < .02) { feet[i] = this.rows; this.touch(r[o]!, r[o + 1]!, r[o + 2]!, i, J, gap, dt); } else this.warm[o] = this.warm[o + 1] = this.warm[o + 2] = 0;
      for (let k = 0; k < 3; k++) {
        const lo = q[o + k]! - LIMITS[k]![0], hi = LIMITS[k]![1] - q[o + k]!, side = lo < hi ? 1 : -1, room = Math.min(lo, hi) - 5e-4;
        if (room > .06) continue;
        const b = 6 * this.rows, l = 3 * this.rows;
        for (let g = 0; g < 6; g++) jb[b + g] = 0;
        jl[l] = jl[l + 1] = jl[l + 2] = 0; jl[l + k] = side;
        this.row(3, i, room > 0 ? -room / dt : -.2 * room / dt);
      }
    }
    const hard = this.rows;
    let low = 0;
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, gap = p[1] + rk[o + 1]! - KNEE - this.ground(p[0] + rk[o]!, p[2] + rk[o + 2]!);
      if (gap < .02) { this.touch(rk[o]!, rk[o + 1]!, rk[o + 2]!, i, Jk, gap, dt); }
    }
    if (p[1] < .55) for (const [x, y, z, rad] of SHELL) {
      const ry = R[3]! * x + R[4]! * y + R[5]! * z, gap = p[1] + ry - rad;
      if (gap < .02) this.touch(R[0]! * x + R[1]! * y + R[2]! * z, ry - rad, R[6]! * x + R[7]! * y + R[8]! * z, -1, null, gap, dt);
    }
    /* start from what the feet carried a moment ago, then settle all contacts together, to a hundredth of a newton */
    this.B.fill(0); this.own.fill(0);
    for (let i = 0; i < 4; i++) if (feet[i]! >= 0) for (let k = 0; k < 3; k++) this.give(feet[i]! + k, this.warm[3 * i + k]!);
    const n = this.rows;
    for (let round = n > hard ? 30 : 10; round--;) {
      let most = 0;
      for (let i = 0; i < n; i++) {
        const k = kind[i]!, was = lam[i]!;
        if (k === 0 || k === 3) {
          const next = Math.max(0, was + (goal[i]! - this.speed(i)) * d[i]!), by = next - was;
          if (by) { this.give(i, by); most = Math.max(most, Math.abs(by)); }
        } else {
          /* both sideways rows together: friction is a circle, not a square */
          const other = lam[i + 1]!, max = this.mu * lam[i - 1]!;
          let x = was - this.speed(i) * d[i]!, z = other - this.speed(i + 1) * d[i + 1]!;
          const l = Math.hypot(x, z);
          if (l > max) { const c = l > 0 ? max / l : 0; x *= c; z *= c; }
          if (x !== was) this.give(i, x - was);
          if (z !== other) this.give(i + 1, z - other);
          most = Math.max(most, Math.abs(x - was), Math.abs(z - other));
          i++;
        }
      }
      if (most < 1e-2 * dt) break;
    }
    /* now the whole machine takes the result */
    const { B, own, K } = this;
    for (let g = 0; g < 6; g++) u[g]! += B[g]!;
    for (let l = 0; l < 4; l++) for (let k = 0; k < 3; k++) {
      let v = own[3 * l + k]!;
      for (let g = 0; g < 6; g++) v -= K[18 * l + 3 * g + k]! * B[g]!;
      u[6 + 3 * l + k]! += v;
    }
    for (let i = hard; i < this.rows; i += 3) if (lam[i]! > 0) low++;
    this.belly = low;
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, f = feet[i]!;
      for (let k = 0; k < 3; k++) this.warm[o + k] = f < 0 ? 0 : lam[f + k]!;
      this.force[o] = this.warm[o + 1]! / dt; this.force[o + 1] = this.warm[o]! / dt; this.force[o + 2] = this.warm[o + 2]! / dt;
    }

    /* move */
    for (let k = 0; k < 3; k++) p[k]! += u[k]! * dt;
    for (let k = 0; k < 12; k++) q[k]! += u[6 + k]! * dt;
    const Q = this.Q, w = Math.hypot(u[3]!, u[4]!, u[5]!), h = w * dt / 2, s = w > 1e-9 ? Math.sin(h) / w : dt / 2, c = Math.cos(h), x = u[3]! * s, y = u[4]! * s, z = u[5]! * s, [qw, qx, qy, qz] = Q as unknown as [number, number, number, number];
    Q[0] = c * qw - x * qx - y * qy - z * qz; Q[1] = c * qx + x * qw + y * qz - z * qy; Q[2] = c * qy - x * qz + y * qw + z * qx; Q[3] = c * qz + x * qy - y * qx + z * qw;
    const l = 1 / Math.hypot(Q[0]!, Q[1]!, Q[2]!, Q[3]!);
    for (let k = 0; k < 4; k++) Q[k]! *= l;
    this.look();
    for (let i = 0; i < 4; i++) this.slip[i] = this.force[3 * i + 1]! > 1 ? Math.hypot(vf[3 * i]!, vf[3 * i + 2]!) : 0;
  }

  /* speeds after dt under the forces in `a` */
  private free(a: Float64Array, dt: number) {
    const { K, S, inv, t6, u } = this;
    for (let g = 0; g < 6; g++) { let v = a[g]!; for (let l = 0; l < 4; l++) v -= K[18 * l + 3 * g]! * a[6 + 3 * l]! + K[18 * l + 3 * g + 1]! * a[7 + 3 * l]! + K[18 * l + 3 * g + 2]! * a[8 + 3 * l]!; t6[g] = v; }
    const b = this.t18;
    for (let g = 0; g < 6; g++) { let v = 0; for (let k = 0; k < 6; k++) v += S[6 * g + k]! * t6[k]!; b[g] = v; u[g]! += dt * v; }
    for (let l = 0; l < 4; l++) for (let k = 0; k < 3; k++) {
      let v = inv[9 * l + k]! * a[6 + 3 * l]! + inv[9 * l + 3 + k]! * a[7 + 3 * l]! + inv[9 * l + 6 + k]! * a[8 + 3 * l]!;
      for (let g = 0; g < 6; g++) v -= K[18 * l + 3 * g + k]! * b[g]!;
      u[6 + 3 * l + k]! += dt * v;
    }
  }
  private speed(i: number) {
    const { B, own, jb, jl } = this, b = 6 * i, l = 3 * i, k = 3 * this.leg[i]!;
    let v = this.v0[i]! + jb[b]! * B[0]! + jb[b + 1]! * B[1]! + jb[b + 2]! * B[2]! + jb[b + 3]! * B[3]! + jb[b + 4]! * B[4]! + jb[b + 5]! * B[5]!;
    if (k >= 0) v += jl[l]! * own[k]! + jl[l + 1]! * own[k + 1]! + jl[l + 2]! * own[k + 2]!;
    return v;
  }
  private give(i: number, by: number) {
    const { B, own, xb, xl } = this, b = 6 * i, l = 3 * i, k = 3 * this.leg[i]!;
    this.lam[i]! += by;
    for (let g = 0; g < 6; g++) B[g]! += xb[b + g]! * by;
    if (k >= 0) { own[k]! += xl[l]! * by; own[k + 1]! += xl[l + 1]! * by; own[k + 2]! += xl[l + 2]! * by; }
  }

  /* total momentum and the center of mass of body and feet, used by the controller and by the tests */
  center(out: { c: V3; v: V3 }) {
    for (let k = 0; k < 3; k++) {
      let c = 0, v = (MASS - 4 * MF) * this.u[k]!;
      for (let i = 0; i < 4; i++) { c += MF * this.r[3 * i + k]!; v += MF * this.vf[3 * i + k]!; }
      out.c[k] = this.p[k]! + c / MASS; out.v[k] = v / MASS;
    }
  }
  /* put it down somewhere with given joint angles */
  place(p: V3, q: ArrayLike<number>, Q: ArrayLike<number> = [1, 0, 0, 0]) { this.p = [...p]; this.q.set(q); this.Q.set(Q); this.u.fill(0); this.warm.fill(0); this.force.fill(0); this.look(); }
  footAt(i: number): V3 { return [this.p[0] + this.r[3 * i]!, this.p[1] + this.r[3 * i + 1]!, this.p[2] + this.r[3 * i + 2]!]; }
}
