/* The world around the flight controller: one drone as a rigid body with four rotors, its sensors with all their errors,
   and a pilot with a radio. None of this can balance anything. The only thing that does is the C program on `chip`.
   SI units. World: y up. Body: x forward, y up, z right. The firmware uses x forward, y left, z up.
   The quaternion [w, x, y, z] turns body into world. */
import { load, type Chip } from './chip.ts';

export type Vec = [number, number, number];
export const RUN = 1 / 500, SUB = 2, DT = RUN / SUB, G = 9.81, RHO = 1.2;
export const DRONE = {
  mass: 3.6, arm: [.41, .37] as const, inertia: [.14, .3, .18] as const,
  /* how far the battery sits off center: the drone wants to tip over all the time */
  center: [.007, -.02, -.005] as const, rotorHeight: .1,
  /* one rotor: thrust = kf·ω², drag torque per newton, first-order lag, highest speed, thrust lost to air that comes through */
  kf: 4.6e-5, torque: .018, lag: .05, top: Math.sqrt(22 / 4.6e-5), inflow: 6e-4, rotorDrag: .0625, area: .05,
  /* no two motors are the same */ spread: [1.02, .985, 1.01, .98] as const
};
/* front right, front left, back right, back left, and the way each one turns */
export const ROTORS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as const;
export const GEAR = .3025, HEIGHT = 1.5;
/* where it can touch the ground: landing gear, propellers, battery */
const FEET: readonly Vec[] = [[-.155, -GEAR, .215], [.175, -GEAR, .215], [-.155, -GEAR, -.215], [.175, -GEAR, -.215], [.41, .12, .37], [.41, .12, -.37], [-.41, .12, .37], [-.41, .12, -.37], [-.1, .15, 0]];

/* the numbers of the firmware */
export const MODE = { off: 0, fly: 1, hold: 2, land: 3 } as const, WHY = { radio: 1, gyro: 2, timing: 3, tipping: 4, pilot: 5 } as const;
export type Fault = 'ok' | 'frozen' | 'wrong' | 'noise';

export function random(seed: number) {
  let s = seed >>> 0 || 1, spare = 0, has = false;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Object.assign(next, { normal() { if (has) { has = false; return spare; } let u, v, r; do { u = next() * 2 - 1; v = next() * 2 - 1; r = u * u + v * v; } while (r >= 1 || r === 0); const k = Math.sqrt(-2 * Math.log(r) / r); spare = v * k; has = true; return u * k; } });
}
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v), short = (v: number) => clamp(Math.round(v), -32768, 32767);
const D = DRONE, [IX, IY, IZ] = D.inertia, HOVER = Math.sqrt(D.mass * G / 4 / D.kf), COUNT = 180 / Math.PI * 32768 / 2000, GCOUNT = 2048;

/* within five degrees of where it should be counts as level */
export const LEVEL = 5 * Math.PI / 180;
export interface Shove { at: Vec; force: Vec; left: number }
/* what a push did, as it is measured */
export interface Caught { since: number; tilt: number; calm: number; time: number | null }

export class Flight {
  p: Vec = [0, GEAR, 0]; v: Vec = [0, 0, 0]; q = [1, 0, 0, 0]; w: Vec = [0, 0, 0]; omega = [0, 0, 0, 0]; /* what the firmware asks of the motors */ power = [0, 0, 0, 0];
  time = 0; runs = 0; private owed = 0; chip: Chip; rnd: ReturnType<typeof random>;
  /* what a visitor can break */
  radio = true; gyros: [Fault, Fault] = ['ok', 'ok']; strength = [1, 1, 1, 1]; broken = [false, false, false, false]; stall = 0; offUntil = 0; shove: Shove | null = null;
  caught: Caught | null = null; caughtBy: 'push' | 'off' = 'push'; noticed = 0; failedAt = 0;
  /* the pilot */
  asked = [0, 0]; arm = false; armAt = Infinity; steer = true; waitUntil = 0; radioBack = 0;
  private bias: number[]; private accBias: number[]; private wind: Vec = [0, 0, 0]; private stuck = [0, 0, 0, 0, 0, 0]; private raw = [0, 0, 0, 0, 0, 0]; private phase = [0, 1, 2, 3]; private felt: Vec = [0, G, 0]; private drift = 0; private clock: number;

  constructor(source: string | Chip, seed = 1) {
    this.chip = typeof source === 'string' ? load(source) : source; this.rnd = random(seed * 7919 + 17);
    const n = this.rnd.normal;
    /* offsets of ordinary sensors: up to about one degree per second, and 0.02 g */
    this.bias = Array.from({ length: 6 }, () => clamp(n() * .008, -.02, .02)); this.accBias = [n() * .08, n() * .08, n() * .12];
    /* the microsecond clock of the chip starts just before it overflows */
    this.clock = 4294967296 - 9e6;
  }
  get mode() { return this.chip.read('mode'); }
  get reason() { return this.chip.read('reason'); }
  get on() { return this.mode !== MODE.off; }
  /* the angle between the drone and level, in radians */
  get tilt() { const [, x, , z] = this.q as [number, number, number, number]; return Math.acos(clamp(1 - 2 * (x * x + z * z), -1, 1)); }
  /* the angle between the drone and what the pilot asks for. The same as `tilt` while the sticks are centered */
  get miss() { const [w, x, y, z] = this.q as [number, number, number, number], a = this.asked[0]!, b = this.asked[1]!, c = Math.sqrt(1 - a * a - b * b); return Math.acos(clamp(2 * (x * y + w * z) * a + (1 - 2 * (x * x + z * z)) * c + 2 * (y * z - w * x) * b, -1, 1)); }
  get height() { return this.p[1] - GEAR; }
  get wrecked() { return this.broken.some(Boolean); }
  thrust(i: number) { return D.kf * this.omega[i]! ** 2 * D.spread[i]! * this.strength[i]! * (this.broken[i] ? .05 : 1); }

  /* ---- what a visitor can do */
  takeOff() { this.arm = false; this.armAt = this.time + .1; }
  /* `at` in body axes, `force` in world axes */
  push(at: Vec, force: Vec, seconds = .1) { this.shove = { at, force, left: seconds }; this.caught = { since: this.time, tilt: 0, calm: 0, time: null }; this.waitUntil = this.time + 1; this.caughtBy = 'push'; }
  failGyro(which: 0 | 1, how: Fault) { this.gyros[which] = how; this.failedAt = this.time; this.noticed = 0; for (let i = which * 3; i < which * 3 + 3; i++) this.stuck[i] = how === 'frozen' ? this.raw[i]! : short(this.raw[i]! + (this.rnd() < .5 ? -1 : 1) * (40 + 900 * this.rnd() ** 2) * 16.4); }
  /* for a moment all four motors get the same power */
  letGo(seconds = .8) { this.offUntil = Math.max(this.offUntil, this.time) + seconds; this.caught = { since: this.offUntil, tilt: 0, calm: 0, time: null }; this.caughtBy = 'off'; this.waitUntil = this.offUntil + .5; }

  update(dt: number) { this.owed += dt; while (this.owed > RUN - 1e-9) { this.owed -= RUN; this.step(); } }
  run(seconds: number) { this.update(seconds); }

  step() {
    for (let i = 0; i < SUB; i++) this.move(DT);
    const n = this.runs++; this.time = n * RUN;
    if (n % 10 === 0) this.fly();
    if (this.stall > 0) { this.stall--; return; }
    this.sense(n);
    this.chip.call('flight_step', [(this.clock + n * 2000) % 4294967296]);
    for (let i = 0; i < 4; i++) this.power[i] = this.chip.read('motor', i);
    if (this.failedAt && !this.noticed && this.chip.read('gyro_ok', this.gyros[1] !== 'ok' ? 1 : 0) === 0) this.noticed = this.time - this.failedAt;
    const c = this.caught;
    if (c && c.time === null) {
      c.tilt = Math.max(c.tilt, this.tilt);
      if (this.shove || this.time < this.offUntil || this.miss > LEVEL) c.calm = 0; else if ((c.calm += RUN) > .3) c.time = this.time - .3 - c.since;
    }
  }

  /* ---- the drivers of the sensors: real units in, whole numbers with noise out */
  private sense(n: number) {
    const { rnd, w, felt, raw } = this, spin = (this.omega[0]! + this.omega[1]! + this.omega[2]! + this.omega[3]!) / 4 / HOVER, shake = spin * spin;
    let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < 4; i++) { const a = this.phase[i]!; sx += Math.sin(a); sy += Math.cos(a); sz += Math.sin(2 * a + i); }
    const gx = w[0] + shake * .012 * sx, gy = -w[2] + shake * .012 * sy, gz = w[1] + shake * .006 * sz;
    for (let g = 0; g < 2; g++) {
      const k = g * 3, f = this.gyros[g]!;
      if (f === 'frozen') { raw[k] = this.stuck[k]!; raw[k + 1] = this.stuck[k + 1]!; raw[k + 2] = this.stuck[k + 2]!; continue; }
      const wild = f === 'noise' ? 14 : .0028, base = f === 'ok' ? 0 : 1;
      raw[k] = short((gx + this.bias[k]! + wild * rnd.normal()) * COUNT * (f === 'wrong' ? .02 : 1) + (f === 'wrong' ? base * this.stuck[k]! : 0));
      raw[k + 1] = short((gy + this.bias[k + 1]! + wild * rnd.normal()) * COUNT * (f === 'wrong' ? .02 : 1) + (f === 'wrong' ? base * this.stuck[k + 1]! : 0));
      raw[k + 2] = short((gz + this.bias[k + 2]! + wild * rnd.normal()) * COUNT * (f === 'wrong' ? .02 : 1) + (f === 'wrong' ? base * this.stuck[k + 2]! : 0));
    }
    const ax = felt[0] + this.accBias[0]! + shake * .35 * sx + .03 * rnd.normal(), ay = -felt[2] + this.accBias[1]! + shake * .35 * sy + .03 * rnd.normal(), az = felt[1] + this.accBias[2]! + shake * .5 * sz + .03 * rnd.normal();
    this.chip.call('sensors_in', [short(ax / G * GCOUNT), short(ay / G * GCOUNT), short(az / G * GCOUNT), raw[0]!, raw[1]!, raw[2]!, raw[3]!, raw[4]!, raw[5]!]);
    if (n % 10 === 5) { this.drift += (-this.drift / 30 + .012 * rnd.normal()) * .02; this.chip.call('height_in', [Math.round((this.p[1] - GEAR + this.drift + .03 * rnd.normal()) * 1000)]); }
  }

  /* ---- the pilot, 50 times a second. Sees where the drone is, and moves the sticks gently */
  private fly() {
    if (this.time >= this.armAt) { this.arm = true; this.armAt = Infinity; this.waitUntil = this.time + .5; }
    this.chip.call('set_balance', [this.time < this.offUntil ? 0 : 1]);
    if (!this.radio) { this.asked = [0, 0]; return; }
    const { p, v, q } = this, [w, x, y, z] = q as [number, number, number, number], yaw = Math.atan2(2 * (w * y + x * z), 1 - 2 * (y * y + z * z)), c = Math.cos(yaw), s = Math.sin(yaw);
    let up = 0, roll = 0, pitch = 0, turn = 0;
    if (this.arm && this.time > this.waitUntil - .2) {
      const e = HEIGHT - this.height; up = e > .25 ? 950 : Math.abs(e) > .12 ? 500 + Math.sign(e) * 90 : 500;
      if (this.steer && this.height > .15) {
        const go = this.time < this.waitUntil ? 0 : 1, far = Math.hypot(p[0], p[2]), k = -.9 * Math.min(1, 2 / Math.max(far, .01)), X = k * p[0] - 1.5 * v[0], Z = k * p[2] - 1.5 * v[2], lean = go * Math.min(1, 3.6 / Math.max(Math.hypot(X, Z), .01)), ax = X * lean, az = Z * lean;
        pitch = Math.round((ax * c - az * s) / G * 1000); roll = Math.round((ax * s + az * c) / G * 1000); turn = Math.round(clamp(-yaw * 1.2, -.5, .5) / .003);
      }
    } else if (this.arm && this.on && this.height > .3) up = 500;
    /* leaning forward means that `up` points a little backward as the drone sees it */
    this.asked = [-pitch / 1000, -roll / 1000];
    this.chip.call('radio_in', [up, clamp(roll, -500, 500), clamp(pitch, -500, 500), clamp(turn, -500, 500), this.arm ? 1 : 0]);
  }

  /* ---- physics */
  private move(dt: number) {
    const { p, v, q, w, omega, wind, rnd, power } = this, qw = q[0]!, qx = q[1]!, qy = q[2]!, qz = q[3]!;
    /* body to world */
    const a = 1 - 2 * (qy * qy + qz * qz), b = 2 * (qx * qy - qw * qz), c = 2 * (qx * qz + qw * qy), d = 2 * (qx * qy + qw * qz), e = 1 - 2 * (qx * qx + qz * qz), f = 2 * (qy * qz - qw * qx), g = 2 * (qx * qz - qw * qy), h = 2 * (qy * qz + qw * qx), k = 1 - 2 * (qx * qx + qy * qy);
    /* light, restless air */
    for (let i = 0; i < 3; i++) wind[i] = wind[i]! * (1 - dt / 1.5) + rnd.normal() * .25 * Math.sqrt(2 * dt / 1.5);
    const ux = v[0] - wind[0], uy = v[1] - wind[1] * .5, uz = v[2] - wind[2], bx = a * ux + d * uy + g * uz, by = b * ux + e * uy + h * uz, bz = c * ux + f * uy + k * uz;
    let Fx = 0, Fy = 0, Fz = 0, Tx = 0, Ty = 0, Tz = 0;
    for (let i = 0; i < 4; i++) {
      const r = ROTORS[i]!, goal = power[i]! * .001 * D.top; let o = omega[i]!;
      o += (goal - o) * dt / D.lag; omega[i] = o; this.phase[i] = (this.phase[i]! + o * dt) % (2 * Math.PI);
      const x = r[0] * D.arm[0] - D.center[0], y = D.rotorHeight - D.center[1], z = r[1] * D.arm[1] - D.center[2], part = D.spread[i]! * this.strength[i]! * (this.broken[i] ? .05 : 1);
      /* air velocity at this rotor */
      const vx = bx + w[1] * z - w[2] * y, vy = by + w[2] * x - w[0] * z, vz = bz + w[0] * y - w[1] * x;
      const T = Math.max(0, (D.kf * o * o - D.inflow * o * vy) * part), dx = -D.rotorDrag * vx * o / HOVER, dz = -D.rotorDrag * vz * o / HOVER;
      Fx += dx; Fy += T; Fz += dz;
      Tx += y * dz - z * T; Ty += z * dx - x * dz + r[2] * D.torque * T; Tz += x * T - y * dx;
    }
    const drag = .5 * RHO * D.area * Math.hypot(bx, by, bz);
    Fx -= drag * bx; Fy -= drag * by; Fz -= drag * bz;
    const s = this.shove;
    if (s) {
      const [X, Y, Z] = s.force, fx = a * X + d * Y + g * Z, fy = b * X + e * Y + h * Z, fz = c * X + f * Y + k * Z, [x, y, z] = s.at;
      Fx += fx; Fy += fy; Fz += fz; Tx += y * fz - z * fy; Ty += z * fx - x * fz; Tz += x * fy - y * fx;
      if ((s.left -= dt) <= 0) this.shove = null;
    }
    /* the ground: a stiff spring with damping and friction under every point that can touch it */
    if (p[1] < .75) for (let i = 0; i < FEET.length; i++) {
      const foot = FEET[i]!, x = foot[0], y = foot[1], z = foot[2], depth = -(p[1] + d * x + e * y + f * z);
      if (depth < 0) continue;
      if (i > 3 && i < 8 && omega[i - 4]! > 60) this.broken[i - 4] = true;
      const rx = w[1] * z - w[2] * y, ry = w[2] * x - w[0] * z, rz = w[0] * y - w[1] * x, sx = v[0] + a * rx + b * ry + c * rz, sy = v[1] + d * rx + e * ry + f * rz, sz = v[2] + g * rx + h * ry + k * rz;
      const N = Math.max(0, 2600 * depth - 55 * sy), slide = Math.hypot(sx, sz), m = .6 * N / Math.max(slide, .03), X = -m * sx, Z = -m * sz, fx = a * X + d * N + g * Z, fy = b * X + e * N + h * Z, fz = c * X + f * N + k * Z;
      Fx += fx; Fy += fy; Fz += fz; Tx += y * fz - z * fy; Ty += z * fx - x * fz; Tz += x * fy - y * fx;
    }
    /* the accelerometer feels every force except gravity */
    const m = 1 / D.mass, felt = this.felt; felt[0] = Fx * m; felt[1] = Fy * m; felt[2] = Fz * m;
    v[0] += (a * Fx + b * Fy + c * Fz) * m * dt; v[1] += ((d * Fx + e * Fy + f * Fz) * m - G) * dt; v[2] += (g * Fx + h * Fy + k * Fz) * m * dt;
    p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
    const wx = w[0], wy = w[1], wz = w[2];
    w[0] = wx + (Tx - (IZ - IY) * wy * wz) / IX * dt; w[1] = wy + (Ty - (IX - IZ) * wz * wx) / IY * dt; w[2] = wz + (Tz - (IY - IX) * wx * wy) / IZ * dt;
    const X = w[0] * dt / 2, Y = w[1] * dt / 2, Z = w[2] * dt / 2, nw = qw - qx * X - qy * Y - qz * Z, nx = qx + qw * X + qy * Z - qz * Y, ny = qy + qw * Y + qz * X - qx * Z, nz = qz + qw * Z + qx * Y - qy * X, l = 1 / Math.sqrt(nw * nw + nx * nx + ny * ny + nz * nz);
    q[0] = nw * l; q[1] = nx * l; q[2] = ny * l; q[3] = nz * l;
  }
}
/* standing on the ground, sensors settled, ready to start */
export function ready(source: string | Chip, seed = 1): Flight { const f = new Flight(source, seed); f.run(1.4); return f; }
/* already in the air and calm */
export function flying(source: string | Chip, seed = 1, seconds = 4): Flight { const f = ready(source, seed); f.takeOff(); f.run(seconds); return f; }
