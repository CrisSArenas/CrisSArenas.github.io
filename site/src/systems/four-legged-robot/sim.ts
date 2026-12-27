/* A four-legged robot that catches itself. This file is the controller: it decides when to step, where each foot goes and how hard it pushes.
   machine.ts is the physics that answers. The controller only ever sets twelve motor torques; it cannot move the body or a foot directly. */
import { HIPS, LEGS, LIMITS, ROBOT, SIDE, inverse, type V3 } from './leg.ts';
import { G, Machine, STEP } from './machine.ts';
import { distribute } from './forces.ts';

export { LEGS, LIMITS, ROBOT, STEP };
export const GRIP = { dry: .8, ice: .12 } as const;
export type Ground = keyof typeof GRIP;
/* the push lasts this long, rising and fading smoothly */
export const PUSH_TIME = .12;
/* 'walking' covers every moment with a stepping rhythm, also the quick steps after a push */
export type Mode = 'standing' | 'stepping' | 'falling' | 'turning over' | 'folding' | 'rising';
/* delay of its estimate of its own speed, in seconds */
const LAG = .015;
/* time one step takes, in seconds: walking, and catching itself */
const CALM = .24, HURRY = .17;
/* closest distance, sideways, between a foot and the one beside it */
const APART = .16;
export interface Shove {
  /* 0 is forward, a quarter turn is to its right */ angle: number; /* newton seconds */ strength: number; walking: boolean;
  /* seconds until it was calm again, steps it took, meters it was carried along, and how hard the busiest motor worked, 1 being its limit */ time: number; steps: number; moved: number; motor: number;
  result: 'open' | 'held' | 'caught' | 'fell';
}

const { height: H, hipX, hipZ, side, torque: TORQUE, speed: FAST, foot: MF, armature: ARM, mass: MASS, inertia: I } = ROBOT;
const OUT = hipZ + side, W = Math.sqrt(G / H);
/* feet that swing together: front left with rear right, front right with rear left */
const PAIR = [0, 1, 1, 0];
/* folded legs: lying on the belly, and stretched out along the body so that nothing is under it */
const FOLD = inverse(1, [-.05, -.085, side + .07]), AHEAD: V3 = [0, 1.5, .32], BACK: V3 = [0, -1.8, .32], LONG = [AHEAD, AHEAD, BACK, BACK];
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const smooth = (s: number) => s <= 0 ? 0 : s >= 1 ? 1 : s * s * s * (10 + s * (6 * s - 15));

interface Leg { swing: boolean; t: number; T: number; from: number; high: number; p: V3; v: V3; a: V3; aim: V3; since: number }

export class Robot {
  m = new Machine(); mode: Mode = 'standing'; time = 0;
  /* what the visitor asks for: speed forward and to the right, in m/s */
  wish: [number, number] = [0, 0]; surface: Ground = 'dry';
  shove: Shove | null = null;
  legs: Leg[] = LEGS.map(() => ({ swing: false, t: 0, T: .2, from: 0, high: 0, p: [0, 0, 0], v: [0, 0, 0], a: [0, 0, 0], aim: [0, 0, 0], since: 1 }));
  /* the grip it believes the ground has: lowered at once when a foot slides, raised again slowly */
  grip = .6;
  /* worst values seen since the start, for the tests and the page */
  seen = { torque: 0, friction: 0, pull: 0, slide: 0, limit: Infinity };

  private pair = 0; private rest = 0; private pace: [number, number] = [0, 0]; private clock = 0; private calm = 0; private want = new Float64Array(6); private f = new Float64Array(12); private dual = new Float64Array(12); private rc = new Float64Array(12); private hi = new Float64Array(4); private down = [true, true, true, true];
  private cm = { c: [0, 0, 0] as V3, v: [0, 0, 0] as V3 }; private from = 0; private ref = new Float64Array(12); private pushDir: V3 = [0, 0, 0]; private pushPoint: V3 = [0, 0, 0]; private v: V3 = [0, 0, 0]; private w: V3 = [0, 0, 0]; private yaw = 0; private left = 0; private start: [number, number] = [0, 0];

  constructor(surface: Ground = 'dry') {
    this.setGround(surface);
    const q: number[] = [];
    for (let i = 0; i < 4; i++) q.push(...inverse(i, [0, -(H - ROBOT.radius), SIDE[i]! * side]));
    this.m.place([0, H, 0], q);
  }
  setGround(s: Ground) { this.surface = s; this.m.mu = GRIP[s]; }

  /* a push at a point of the body, in newton seconds. Angle 0 is forward, a quarter turn is to the right. */
  hit(angle: number, strength: number, at: V3 = [0, 0, 0]) {
    if (this.mode !== 'standing' && this.mode !== 'stepping') return false;
    const peak = strength / PUSH_TIME * Math.PI / 2;
    this.pushDir = [Math.cos(angle) * peak, 0, Math.sin(angle) * peak];
    this.pushPoint = at; this.left = PUSH_TIME;
    this.shove = { angle, strength, time: 0, steps: 0, moved: 0, motor: 0, result: 'open', walking: Math.hypot(...this.wish) > .02 };
    this.start = [this.m.p[0], this.m.p[2]];
    this.calm = 0;
    return true;
  }

  step() {
    const m = this.m;
    this.time += STEP;
    /* the outside push */
    if (this.left > 0) {
      const k = Math.sin(Math.PI * clamp(this.left / PUSH_TIME, 0, 1)), R = m.R, [x, y, z] = this.pushPoint;
      m.push = [this.pushDir[0] * k, 0, this.pushDir[2] * k];
      m.pushAt = [R[0]! * x + R[1]! * y + R[2]! * z, R[3]! * x + R[4]! * y + R[5]! * z, R[6]! * x + R[7]! * y + R[8]! * z];
      this.left -= STEP;
      if (this.left <= 0) m.push = [0, 0, 0];
    }
    m.center(this.cm);
    /* speeds are estimated, not known: the estimate runs a hundredth of a second behind */
    const real = this.cm.v, k = STEP / LAG;
    for (let i = 0; i < 3; i++) { this.v[i]! += (real[i]! - this.v[i]!) * k; this.w[i]! += (m.u[3 + i]! - this.w[i]!) * k; real[i] = this.v[i]!; }
    this.yaw = Math.atan2(-m.R[6]!, m.R[0]!);
    this.feel();
    if (this.mode === 'standing' || this.mode === 'stepping') this.watch();
    if (this.mode === 'standing') this.stand(); else if (this.mode === 'stepping') this.trot(); else this.recover();
    this.note();
    m.step();
  }

  /* ---- sensing: which feet carry weight, and does any of them slide? */
  private feel() {
    const m = this.m;
    this.grip = Math.min(.6, this.grip + .12 * STEP);
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, n = m.force[o + 1]!;
      if (n > 15 && !this.legs[i]!.swing && m.slip[i]! > .05) this.grip = clamp(.85 * Math.hypot(m.force[o]!, m.force[o + 2]!) / n, .06, this.grip);
    }
  }

  /* ---- is it still upright, and has it dealt with the last push? */
  private watch() {
    const m = this.m, s = this.shove, low = m.p[1] - m.ground(m.p[0], m.p[2]);
    if (m.R[4]! < .72 || low < .27 || (m.belly > 0 && low < .34)) {
      this.next('falling');
      if (s?.result === 'open') s.result = 'fell';
      return;
    }
    if (!s || s.result !== 'open') return;
    s.time += STEP;
    if (this.left > 0) return;
    const [vx, vz] = this.goal(), v = Math.hypot(this.cm.v[0] - vx, this.cm.v[2] - vz), ok = this.mode === 'standing' ? v < .06 : s.walking && v < .16 && m.R[4]! > .994;
    this.calm = ok ? this.calm + STEP : 0;
    if (this.calm > (s.walking ? .25 : .12)) { s.result = s.steps ? 'caught' : 'held'; s.time -= this.calm; s.moved = Math.hypot(m.p[0] - this.start[0], m.p[2] - this.start[1]); }
  }
  private goal(): [number, number] { const c = Math.cos(this.yaw), n = Math.sin(this.yaw), [a, b] = this.pace; return [a * c + b * n, -a * n + b * c]; }

  /* ---- the body: what push and turn does it need right now, and which foot can give it? */
  private carry(height: number, side: (axis: 0 | 2) => number, level = 1, stiff = 1) {
    const m = this.m, { c, v } = this.cm, { want, rc, hi, down, f, w } = this, Q = m.Q, R = m.R;
    /* the smallest turn from here to level, facing its heading */
    const face = clamp(-this.yaw, -.3, .3) + this.yaw, hw = Math.cos(face / 2), hy = Math.sin(face / 2);
    let ew = hw * Q[0]! + hy * Q[2]!, ex = -hw * Q[1]! - hy * Q[3]!, ey = -hw * Q[2]! + hy * Q[0]!, ez = -hw * Q[3]! + hy * Q[1]!;
    if (ew < 0) { ew = -ew; ex = -ex; ey = -ey; ez = -ez; }
    const kp = 230 * level, kd = 26 * Math.sqrt(level), ax = 2 * kp * ex - kd * w[0], ay = 2 * 90 * ey - 18 * w[1], az = 2 * kp * ez - kd * w[2];
    for (let a = 0; a < 3; a++) {
      let t = 0;
      for (let k = 0; k < 3; k++) t += R[3 * a + k]! * (I[k]! + .15) * (R[k]! * ax + R[3 + k]! * ay + R[6 + k]! * az);
      want[3 + a] = t;
    }
    want[0] = MASS * side(0); want[2] = MASS * side(2);
    want[1] = MASS * (G + clamp(150 * stiff * (height - m.p[1]) - 21 * v[1], -7, 14));
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, l = this.legs[i]!;
      for (let k = 0; k < 3; k++) rc[o + k] = m.p[k]! + m.r[o + k]! - c[k]!;
      down[i] = !l.swing && (m.force[o + 1]! > 0 || l.since < .02);
      /* a foot takes its load over a few hundredths of a second */
      hi[i] = 420 * clamp(.25 + l.since / .03, 0, 1);
      if (l.swing) {
        /* legs in the air push back on the body */
        const x = MF * l.a[0], y = MF * l.a[1], z = MF * l.a[2], a = rc[o]!, b = rc[o + 1]!, d = rc[o + 2]!;
        want[3]! += b * z - d * y; want[4]! += d * x - a * z; want[5]! += a * y - b * x;
      }
    }
    distribute(want, rc, down, this.grip, hi, f, this.dual);
    for (let i = 0; i < 4; i++) if (!this.legs[i]!.swing) {
      this.legs[i]!.since += STEP;
      if (down[i]) this.press(i); else this.reach(i);
    }
  }
  /* turn the force a foot should give into motor torques. If one motor is too weak, all three give way together, which keeps the direction. */
  private press(i: number) {
    const { tau, J, u, vf } = this.m, o = 3 * i, j = 9 * i, f = this.f;
    /* hold the foot where it stands */
    const x = f[o]! + 60 * vf[o]!, y = f[o + 1]! - MF * G, z = f[o + 2]! + 60 * vf[o + 2]!;
    let worst = 1;
    for (let k = 0; k < 3; k++) {
      const t = -(J[j + 3 * k]! * x + J[j + 3 * k + 1]! * y + J[j + 3 * k + 2]! * z);
      tau[o + k] = t; worst = Math.max(worst, Math.abs(t) / this.strength(k, t, u[6 + o + k]!));
    }
    if (worst > 1) for (let k = 0; k < 3; k++) tau[o + k]! /= worst;
  }
  /* a motor is weaker the faster it already turns that way */
  private strength(k: number, t: number, v: number) { return TORQUE[k]! * (t * v > 0 ? clamp(2 * (1 - Math.abs(v) / FAST), .02, 1) : 1); }

  /* ---- a leg in the air follows a target for its joints */
  private drive(i: number, q: ArrayLike<number>, dq: ArrayLike<number> | null, ddq: ArrayLike<number> | null, kp = 1500, kd = 72) {
    const { tau, J, u } = this.m, qn = this.m.q, o = 3 * i, j = 9 * i, a = [0, 0, 0];
    for (let k = 0; k < 3; k++) a[k] = (ddq ? ddq[k]! : 0) + kp * (q[k]! - qn[o + k]!) + kd * ((dq ? dq[k]! : 0) - u[6 + o + k]!);
    const x = J[j]! * a[0]! + J[j + 3]! * a[1]! + J[j + 6]! * a[2]!, y = J[j + 1]! * a[0]! + J[j + 4]! * a[1]! + J[j + 7]! * a[2]! + G, z = J[j + 2]! * a[0]! + J[j + 5]! * a[1]! + J[j + 8]! * a[2]!;
    for (let k = 0; k < 3; k++) {
      const t = MF * (J[j + 3 * k]! * x + J[j + 3 * k + 1]! * y + J[j + 3 * k + 2]! * z) + ARM * a[k]!, s = this.strength(k, t, u[6 + o + k]!);
      tau[o + k] = clamp(t, -s, s);
    }
  }
  /* the joint speeds that move the foot at a speed given in the world, relative to the moving body */
  private rates(i: number, x: number, y: number, z: number, body = true): V3 {
    const { J, u, r } = this.m, j = 9 * i, o = 3 * i;
    if (body) { x -= u[0]! + u[4]! * r[o + 2]! - u[5]! * r[o + 1]!; y -= u[1]! + u[5]! * r[o]! - u[3]! * r[o + 2]!; z -= u[2]! + u[3]! * r[o + 1]! - u[4]! * r[o]!; }
    const a = J[j]!, b = J[j + 3]!, c = J[j + 6]!, d = J[j + 1]!, e = J[j + 4]!, f = J[j + 7]!, g = J[j + 2]!, h = J[j + 5]!, k = J[j + 8]!;
    const A = e * k - f * h, B = f * g - d * k, C = d * h - e * g;
    let det = a * A + b * B + c * C;
    if (Math.abs(det) < 2e-3) det = det < 0 ? -2e-3 : 2e-3;
    return [(A * x + (c * h - b * k) * y + (b * f - c * e) * z) / det, (B * x + (a * k - c * g) * y + (c * d - a * f) * z) / det, (C * x + (b * g - a * h) * y + (a * e - b * d) * z) / det];
  }
  /* world point to hip frame */
  private local(i: number, x: number, y: number, z: number): V3 {
    const { R, p } = this.m, a = x - p[0], b = y - p[1], c = z - p[2], h = HIPS[i]!;
    return [R[0]! * a + R[3]! * b + R[6]! * c - h[0], R[1]! * a + R[4]! * b + R[7]! * c - h[1], R[2]! * a + R[5]! * b + R[8]! * c - h[2]];
  }
  private follow(i: number) {
    const l = this.legs[i]!, q = inverse(i, this.local(i, l.p[0], l.p[1], l.p[2]));
    this.drive(i, q, this.rates(i, l.v[0], l.v[1], l.v[2]), this.rates(i, l.a[0], l.a[1], l.a[2], false));
  }
  /* it should stand here, but there is no ground yet: go down gently until there is */
  private reach(i: number) {
    const l = this.legs[i]!, m = this.m, now = m.footAt(i);
    l.p = [l.p[0] || now[0], now[1] - .02, l.p[2] || now[2]]; l.v = [0, -.5, 0]; l.a = [0, 0, 0];
    this.follow(i);
  }

  /* ---- standing: lean against the push; step when leaning will not be enough */
  private middle(): [number, number] { const m = this.m; let x = 0, z = 0; for (let i = 0; i < 4; i++) { x += m.r[3 * i]! / 4; z += m.r[3 * i + 2]! / 4; } return [m.p[0] + x, m.p[2] + z]; }
  private stand() {
    const { c, v } = this.cm, [mx, mz] = this.middle(), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    /* the capture point: where a foot would have to stand to bring the body to rest */
    const ex = c[0] + v[0] / W - mx, ez = c[2] + v[2] / W - mz, fwd = ex * cy - ez * sy, out = ex * sy + ez * cy;
    if (Math.hypot(...this.wish) > .02 || Math.abs(fwd) > .15 || Math.abs(out) > .1 || Math.abs(this.yaw) > .2) {
      this.mode = 'stepping'; this.pace = [0, 0]; this.rest = 0;
      /* keep the two feet whose line passes closer to that point */
      const d = (a: number) => Math.abs(fwd * OUT - a * out * hipX);
      this.pair = d(1) <= d(-1) ? 0 : 1;
      this.lift();
      this.trot();
      return;
    }
    this.carry(H, a => a === 0 ? 48 * (mx - c[0]) - 13 * v[0] : 48 * (mz - c[2]) - 13 * v[2]);
  }

  /* ---- stepping: two opposite feet swing while the other two carry */
  private lift() {
    const quick = this.quick();
    for (let i = 0; i < 4; i++) if (PAIR[i] === this.pair) {
      const l = this.legs[i]!, m = this.m, p = m.footAt(i);
      Object.assign(l, { swing: true, t: 0, T: quick ? HURRY : CALM, from: p[1], high: quick ? .06 : .07, p, v: [0, 0, 0], a: [0, 0, 0], aim: [...p] });
    }
  }
  private quick() { const [x, z] = this.goal(), { v } = this.cm; return Math.hypot(v[0] - x, v[2] - z) > .25; }

  private trot() {
    const { m, legs } = this, { c, v } = this.cm;
    /* change speed no faster than the ground allows */
    const most = Math.min(1.6, .5 * this.grip * G) * STEP;
    for (const k of [0, 1] as const) this.pace[k] += clamp(this.wish[k] - this.pace[k], -most, most);
    const swing = legs.filter(l => l.swing), quick = this.grip < .3 ? HURRY - .02 : HURRY;
    /* a push in the middle of a step: finish that step sooner */
    if (this.quick()) for (const l of swing) if (l.T > quick) { l.t *= quick / l.T; l.T = quick; }
    if (swing.length) this.aim(swing[0]!);
    for (let i = 0; i < 4; i++) {
      const l = legs[i]!;
      if (!l.swing) continue;
      l.t += STEP;
      const left = l.T - l.t, s = l.t / l.T;
      if (left > .03) {
        /* the smoothest path from where the foot is now to a target that may still move */
        for (const k of [0, 2] as const) {
          const j = 60 * (l.aim[k] - l.p[k]) / left ** 3 - 36 * l.v[k] / left ** 2 - 9 * l.a[k] / left;
          l.p[k] += l.v[k] * STEP + l.a[k] * STEP * STEP / 2 + j * STEP ** 3 / 6; l.v[k] += l.a[k] * STEP + j * STEP * STEP / 2; l.a[k] += j * STEP;
        }
      } else for (const k of [0, 2] as const) { l.p[k] += l.v[k] * STEP; l.v[k] *= .9; l.a[k] = 0; }
      if (s < 1) {
        const y = (u: number) => l.from + (ROBOT.radius - .004 - l.from) * smooth(u) + l.high * 64 * (u * (1 - u)) ** 3, e = .01, a = y(s - e), b = y(s), d = y(s + e);
        l.p[1] = b; l.v[1] = (d - a) / (2 * e * l.T); l.a[1] = (d - 2 * b + a) / (e * l.T) ** 2;
      } else { l.p[1] = Math.max(l.p[1] - .5 * STEP, m.footAt(i)[1] - .03); l.v[1] = -.5; l.a[1] = 0; }
      if (s > .7 && m.force[3 * i + 1]! > 4) { l.swing = false; l.since = 0; } else this.follow(i);
    }
    const [hx, hz] = this.goal();
    this.carry(H, a => 7 * ((a ? hz : hx) - v[a]));
    if (legs.some(l => l.swing)) return;
    if (swing.length) { if (this.shove?.result === 'open') this.shove.steps++; this.rest = this.quick() ? .012 : .05; }
    this.rest -= STEP;
    if (this.rest > 0) return;
    /* everything back in place: stand still again */
    if (!this.wish[0] && !this.wish[1] && !this.quick()) {
      const [mx, mz] = this.middle(), near = Math.hypot(c[0] + v[0] / W - mx, c[2] + v[2] / W - mz) < .05, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
      let square = 0;
      for (let i = 0; i < 4; i++) { const x = m.r[3 * i]! + m.p[0] - mx, z = m.r[3 * i + 2]! + m.p[2] - mz; square = Math.max(square, Math.hypot(x * cy - z * sy - HIPS[i]![0], x * sy + z * cy - SIDE[i]! * OUT)); }
      if (near && square < .045 && Math.abs(this.yaw) < .1) { this.mode = 'standing'; this.pace = [0, 0]; return; }
    }
    this.pair = 1 - this.pair;
    this.lift();
  }

  /* where should the two feet in the air come down? */
  private aim(first: Leg) {
    const { m, legs } = this, { c, v } = this.cm, left = Math.max(0, first.T - first.t), T = first.T + .03;
    /* the body tips over the line between the two standing feet, like a pencil: follow that motion to the moment of landing */
    const st = [0, 1, 2, 3].filter(i => PAIR[i] !== this.pair).map(i => m.footAt(i)), [A, B] = st as [V3, V3];
    const cx = c[0] + v[0] / W, cz = c[2] + v[2] / W, dx = B[0] - A[0], dz = B[2] - A[2], k = clamp(((cx - A[0]) * dx + (cz - A[2]) * dz) / (dx * dx + dz * dz), 0, 1), px = A[0] + k * dx, pz = A[2] + k * dz;
    const ch = Math.cosh(W * left), sh = Math.sinh(W * left), x = px + (c[0] - px) * ch + v[0] / W * sh, z = pz + (c[2] - pz) * ch + v[2] / W * sh, vx = (c[0] - px) * W * sh + v[0] * ch, vz = (c[2] - pz) * W * sh + v[2] * ch;
    /* to keep a speed, step half a stride ahead; to lose speed, step further, but never further than friction can use */
    const [gx, gz] = this.goal(), keep = Math.tanh(W * T / 2) / W, stop = 1 / W - keep;
    let ox = (vx - gx) * stop, oz = (vz - gz) * stop;
    const most = .8 * this.grip * H, big = Math.hypot(ox, oz);
    if (big > most) { ox *= most / big; oz *= most / big; }
    ox += vx * keep; oz += vz * keep;
    const far = Math.hypot(ox, oz), reach = .25;
    if (far > reach) { ox *= reach / far; oz *= reach / far; }
    const turn = this.yaw + m.u[4]! * left, face = turn + clamp(-turn, -.3, .3), cy = Math.cos(face), sy = Math.sin(face);
    for (let i = 0; i < 4; i++) {
      const l = legs[i]!;
      if (!l.swing || l.T - l.t < .04) continue;
      const a = HIPS[i]![0], b = SIDE[i]! * OUT;
      l.aim = [x + ox + a * cy + b * sy, 0, z + oz - a * sy + b * cy];
      /* never cross the leg on the other side */
      const other = m.footAt(i ^ 1), gap = ((l.aim[0] - other[0]) * sy + (l.aim[2] - other[2]) * cy) * SIDE[i]!;
      if (gap < APART) { l.aim[0] += SIDE[i]! * (APART - gap) * sy; l.aim[2] += SIDE[i]! * (APART - gap) * cy; }
      l.aim[1] = m.ground(l.aim[0], l.aim[2]);
    }
  }

  /* ---- after a fall: let go, roll onto the belly if needed, fold the legs, stand up. Every part of it is pushed by the motors against the ground. */
  private recover() {
    const { m, from } = this;
    this.clock += STEP;
    const t = this.clock;
    if (this.mode === 'falling') {
      /* draw the legs in, softly: it sinks onto its belly instead of tripping over stiff legs */
      for (let i = 0; i < 4; i++) { const l = this.legs[i]!; l.swing = false; l.since = 1; this.pose(i, FOLD, 5, .3); }
      let fast = 0;
      for (let k = 0; k < 6; k++) fast = Math.max(fast, Math.abs(m.u[k]!));
      this.calm = fast < .5 ? this.calm + STEP : 0;
      if (this.calm > .25 || t > 3) this.next(m.R[4]! < .3 ? 'turning over' : 'folding');
    } else if (this.mode === 'turning over') {
      /* the two higher legs reach over the back and push that side up, until the weight falls the right way round */
      const R = m.R, l = Math.hypot(R[0]!, R[6]!) || 1, ax = R[0]! / l, az = R[6]! / l;
      for (let i = 0; i < 4; i++) {
        if (SIDE[i] !== this.side || m.R[4]! > .1) { this.pose(i, LONG[i]!); continue; }
        /* a point on the ground beside the body; the leg presses toward a place below it */
        const h = HIPS[i]![0], out = .34, deep = .4 * smooth((t - .6) / .5), x = m.p[0] + ax * h + az * out * this.side, z = m.p[2] + az * h - ax * out * this.side;
        this.pose(i, inverse(i, this.local(i, x, m.ground(x, z) + .03 - deep, z), true), 9);
      }
      if (m.R[4]! > .3) this.next('folding'); else if (t > 2.4) this.next('falling');
    } else if (this.mode === 'folding') {
      /* the legs underneath lie along the body first, so that the body can sink onto its belly */
      const flat = m.R[4]! > .9;
      for (let i = 0; i < 4; i++) this.pose(i, flat || SIDE[i]! * m.R[5]! > 0 ? FOLD : LONG[i]!);
      this.calm = flat ? this.calm + STEP : 0;
      if (this.calm > .7) { this.next('rising'); this.f.fill(0); this.dual.fill(0); } else if (m.R[4]! < .15 || t > 3) this.next('falling');
    } else {
      const [mx, mz] = this.middle(), { c, v } = this.cm, s = smooth(t / 1);
      this.carry(from + (H - from) * s, a => (a === 0 ? 40 * (mx - c[0]) : 40 * (mz - c[2])) * s - 12 * v[a], .4 + .6 * s);
      if (m.R[4]! < .7 || t > 2.5) this.next('falling');
      else if (t > 1.1 && m.p[1] > H - .03) { this.mode = 'stepping'; this.pace = [0, 0]; this.rest = 0; }
    }
  }
  private side = 1;
  private next(mode: Mode) {
    const m = this.m, R = m.R;
    this.mode = mode; this.clock = 0; this.calm = 0; this.from = m.p[1]; if (mode !== 'rising') this.ref.set(m.q); m.drag.fill(mode === 'falling' ? 3 : .4);
    for (let i = 0; i < 4; i++) this.legs[i]!.p = m.footAt(i);
    /* the higher side, whichever way it lies */
    this.side = R[5]! >= 0 ? 1 : -1;
  }
  /* move a leg toward joint angles at a limited speed */
  private pose(i: number, target: ArrayLike<number>, fast = 6, firm = 1) {
    const { ref } = this, o = 3 * i;
    for (let k = 0; k < 3; k++) ref[o + k]! += clamp((target[k]! - ref[o + k]!) * 9, -fast, fast) * STEP;
    this.drive(i, ref.subarray(o, o + 3), null, null, 500 * firm, 42 * Math.sqrt(firm));
  }

  /* ---- bookkeeping */
  private note() {
    const m = this.m, s = this.seen;
    for (let i = 0; i < 4; i++) {
      const o = 3 * i, n = m.force[o + 1]!, t = Math.hypot(m.force[o]!, m.force[o + 2]!);
      s.pull = Math.min(s.pull, n);
      if (n > 1) s.friction = Math.max(s.friction, t / n);
      if (n > 1 && !this.legs[i]!.swing) s.slide += m.slip[i]! * STEP;
      for (let k = 0; k < 3; k++) { const w = Math.abs(m.tau[o + k]!) / TORQUE[k]!; s.torque = Math.max(s.torque, w); if (this.shove?.result === 'open') this.shove.motor = Math.max(this.shove.motor, w); s.limit = Math.min(s.limit, m.q[o + k]! - LIMITS[k]![0], LIMITS[k]![1] - m.q[o + k]!); }
    }
  }
}

/* ---- what it is doing, in plain words */
export function direction(angle: number) {
  const k = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
  return ['forward', 'forward and to its right', 'to its right', 'backward and to its right', 'backward', 'backward and to its left', 'to its left', 'forward and to its left'][k]!;
}
const steps = (n: number) => n === 1 ? '1 step' : `${n} steps`;
export function describe(r: Robot): { text: string; tone: 'calm' | 'good' | 'warn' } {
  const s = r.shove, walk = Math.hypot(...r.wish) > .02;
  if (r.mode === 'falling') return { text: s?.result === 'fell' ? `That was more than it could catch. It draws its legs in and falls.` : 'It lost its footing.', tone: 'warn' };
  if (r.mode === 'turning over') return { text: 'It landed the wrong way up. Two legs reach over and push it round.', tone: 'warn' };
  if (r.mode === 'folding') return { text: 'It folds its legs under the body, ready to stand up.', tone: 'warn' };
  if (r.mode === 'rising') return { text: 'It gets up again.', tone: 'warn' };
  if (s?.result === 'open') return { text: `Pushed ${direction(s.angle)}. ${s.steps ? `Catching itself, step ${s.steps}.` : r.mode === 'stepping' && !s.walking ? 'Leaning is not enough, so it steps.' : 'It leans against the push.'}`, tone: 'calm' };
  if (s?.result === 'held') return { text: `Pushed ${direction(s.angle)}. It leaned against the push and kept its feet where they were.`, tone: 'good' };
  if (s?.result === 'caught') return { text: `Pushed ${direction(s.angle)}. It needed ${steps(s.steps)} to ${s.walking ? 'walk steadily again' : 'stop'}.`, tone: 'good' };
  if (s?.result === 'fell') return { text: `It fell, and got up by itself.`, tone: 'calm' };
  return { text: walk ? `Walking ${direction(Math.atan2(r.wish[1], r.wish[0]))} at ${Math.hypot(...r.wish).toFixed(1)} m/s.` : 'Standing still.', tone: 'calm' };
}
