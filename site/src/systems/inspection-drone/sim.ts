/* One drone, one flight: rigid body, four rotors, wind, battery, and the software that flies it.
   Nothing here knows about the screen. Time moves in fixed steps of 4 ms, and the same seed always gives the same flight.
   SI units. World axes: y up, z into the wind. Body axes: x forward, y up, z right. The quaternion [w, x, y, z] turns body into world. */
import { TURBINE, away, clearance, damageFor, normal, random, skin, toWorld, type Damage, type Side, type Vec } from './turbine.ts';
import { FLY, PAD, Path, SHOTS, inspection, wayHome, type Leg } from './plan.ts';

export const DT = 1 / 250, SLOW = 5;
const G = 9.81, RHO = 1.2, HUB = TURBINE.hub[1], clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, wrap = (a: number) => a - 2 * Math.PI * Math.round(a / 2 / Math.PI);

export const DRONE = {
  mass: 3.6, arm: [.41, .37] as const, inertia: [.14, .3, .18] as const, gear: .3,
  /* one rotor: disk radius, thrust = kf·ω², drag torque per newton of thrust, first-order motor lag, highest thrust */
  radius: .23, kf: 4.6e-5, torque: .018, lag: .05, fmax: 22, fmin: .6,
  /* air drag: flat area of the body, drag that rises with speed at the rotors, and thrust lost to air coming through the disk */
  area: .05, rotorDrag: .25, inflow: 6e-4,
  tilt: 38 * Math.PI / 180, battery: 62000, avionics: 22
};
/* the limits the software keeps, in meters, m/s and seconds */
export const RULES = { warn: 4.5, keep: 3, takeoff: 10, stay: 12, silence: 3, reserve: .07, margin: 1.2 };
const D = DRONE, W = D.mass * G, DISK = Math.PI * D.radius ** 2, HOVER = Math.sqrt(W / 4 / D.kf), [IX, IY, IZ] = D.inertia, [AX, AZ] = D.arm;
/* rotor positions (front right, front left, back right, back left) and the way each one turns */
export const ROTORS = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as const;

/* ---------------------------------------------------------------- wind */
/* stronger with height: a power law, as over open farmland */
export const shear = (y: number) => (Math.max(y, 1.5) / HUB) ** .16;
const BEARING = [.3, 0, -Math.sqrt(1 - .09)] as const;
export class Wind {
  target: number; mean: number; gustT = -1; rnd: ReturnType<typeof random>; now: Vec = [0, 0, 0];
  /* turbulence as filtered noise with two lengths, large slow eddies and small quick ones */
  slow = [0, 0, 0]; quick = [0, 0, 0];
  constructor(speed: number, seed: number) { this.target = this.mean = speed; this.rnd = random(seed * 104729 + 7); }
  gust() { if (this.gustT < 0) this.gustT = 0; }
  /* the usual one-minus-cosine gust: 6 m/s more at the hub, over 4.5 seconds */
  get extra() { return this.gustT < 0 ? 0 : 3 * (1 - Math.cos(2 * Math.PI * this.gustT / 4.5)); }
  step(dt: number, y: number, airspeed: number) {
    this.mean += (this.target - this.mean) * dt / 1.5;
    if (this.gustT >= 0 && (this.gustT += dt) > 4.5) this.gustT = -1;
    const k = shear(y), u = (this.mean + this.extra) * k, v = Math.max(1, airspeed), a = Math.exp(-dt * v / 60), b = Math.exp(-dt * v / 6), sa = Math.sqrt(1 - a * a), sb = Math.sqrt(1 - b * b), n = this.rnd.normal;
    for (let i = 0; i < 3; i++) {
      const sigma = this.mean * [.12, .06, .12][i]!;
      this.slow[i] = this.slow[i]! * a + sa * .87 * n(); this.quick[i] = this.quick[i]! * b + sb * .5 * n();
      this.now[i] = u * BEARING[i]! + sigma * (this.slow[i]! + this.quick[i]!);
    }
  }
}

/* ---------------------------------------------------------------- power */
/* Electrical power of one rotor: thrust times the air it has to move (momentum theory with forward speed), plus blade drag, through a real motor.
   Air that comes up through the disk is not counted as a gain. */
export function rotorPower(f: number, through: number, across: number): number {
  const vh2 = Math.max(f, .1) / (2 * RHO * DISK), up = Math.max(0, through);
  let vi = Math.sqrt(vh2);
  for (let i = 0; i < 5; i++) vi = .5 * (vi + vh2 / Math.sqrt(across * across + (up + vi) ** 2));
  return (f * (1.15 * vi + up) + 11 * Math.max(f, 0) ** 1.5 / (W / 4) ** 1.5 * (1 + 4.65 * (across / (HOVER * D.radius)) ** 2)) / .78;
}
const drag = (v: number) => .5 * RHO * D.area * v + D.rotorDrag;
/* power for steady flight through the air at this velocity: what the reserve is computed from */
export function cruise(ax: number, ay: number, az: number): number {
  const k = drag(Math.hypot(ax, ay, az)), h = Math.hypot(ax, az), dh = k * h, fy = W + k * ay, T = Math.hypot(dh, fy);
  return 4 * rotorPower(T / 4, (ay * fy + h * dh) / T, Math.abs(h * fy - ay * dh) / T) * 1.04 + D.avionics;
}
/* into a strong headwind it flies home more slowly, so that it keeps enough tilt in hand for gusts */
const homeSpeed = (headwind: number) => clamp(17 - headwind, 3, FLY.open);

/* ---------------------------------------------------------------- the camera and its pictures */
/* half the angle of view as a tangent, across and up; the shutter is open for 1/2000 s */
export const LENS = { across: Math.tan(31 * Math.PI / 180), up: Math.tan(31 * Math.PI / 180) / 1.5, shutter: 1 / 2000, blur: .002 };
export interface Photo { n: number; shot: number; eye: Vec; yaw: number; pitch: number; found: Damage[]; blur: number; time: number }
export const facing = (yaw: number, pitch: number) => { const c = Math.cos(yaw), s = Math.sin(yaw), p = Math.cos(pitch), q = Math.sin(pitch); return { ahead: [c * p, q, -s * p] as Vec, right: [s, 0, c] as Vec, up: [-c * q, p, s * q] as Vec }; };
/* where a point lands in the picture, from -1 to 1 both ways; null when it is outside, too far, or seen too much from the side */
export function project(eye: Vec, yaw: number, pitch: number, at: Vec, face?: Vec, edge = .96): [number, number] | null {
  const f = facing(yaw, pitch), d = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]] as Vec, dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], z = dot(d, f.ahead), n = Math.hypot(...d);
  if (z < .5 || n > 10 || (face && -dot(d, face) / n < .3)) return null;
  const x = dot(d, f.right) / z / LENS.across, y = dot(d, f.up) / z / LENS.up;
  return Math.abs(x) <= edge && Math.abs(y) <= edge ? [x, y] : null;
}
/* the skin of all three blades as points, to measure how much of it was photographed */
const SKIN: { at: Vec; face: Vec; area: number }[] = [];
for (let b = 0; b < 3; b++) for (const side of [1, -1] as Side[]) for (let r = 1.75; r < TURBINE.length; r += .5) for (const u of [.12, .4, .75]) SKIN.push({ at: toWorld(b, skin(r, u, side)), face: toWorld(b, normal(r, u, side), false), area: Math.abs(skin(r, 0, 1)[0] - skin(r, 1, 1)[0]) });

/* ---------------------------------------------------------------- a second, separate watch over the distance */
/* It reads its own range sensor and nothing else. Too close: it takes the controls, backs away into open air, and the inspection is over. */
export class Guard {
  pushing = false; pushes = 0;
  check(range: number) {
    if (!this.pushing && range < RULES.warn) { this.pushing = true; this.pushes++; } else if (this.pushing && range > RULES.warn + .8) this.pushing = false;
    return this.pushing;
  }
}

/* On the pad it stands at an angle, and its camera already looks up at the turbine. */
const REST = Math.PI / 2 - .62, UP = Math.atan2(PAD[2], -PAD[0]);

export type Phase = 'ready' | 'refused' | 'inspect' | 'brake' | 'leave' | 'home' | 'landed' | 'crashed';
export type Reason = '' | 'done' | 'battery' | 'wind' | 'link' | 'person' | 'close';

export class Flight {
  /* the drone */
  p: Vec = [...PAD]; v: Vec = [0, 0, 0]; q = [Math.cos(REST / 2), 0, Math.sin(REST / 2), 0]; w: Vec = [0, 0, 0]; omega = [0, 0, 0, 0]; cmd = [0, 0, 0, 0];
  camYaw = UP; camPitch = .3; energy = D.battery; power = 0; time = 0; ticks = 0;
  /* the world */
  wind: Wind; rnd: ReturnType<typeof random>; damage: Damage[]; gps: Vec = [0, 0, 0]; extra = 0; linkLost = -1; range = 99; drift = 0; pull: Vec = [0, 0, 0];
  /* the software */
  phase: Phase = 'ready'; reason: Reason = ''; path: Path | null = null; stops: number[] = []; next = 0; s = 0; sv = 0; ref: Vec = [...PAD]; error = 0;
  I: Vec = [0, 0, 0]; lift: Vec = [0, 1, 0]; thrust = 0; yawRef = REST; yawGoal = REST; yawRate = 0; guard = new Guard();
  windSeen: Vec = [0, 0, 0]; windMean: number; extraSeen = 0; need = 0; route: Vec[] = []; atBreak = 0;
  photos: Photo[] = []; found: Damage[] = []; seen = new Uint8Array(SKIN.length);
  /* what happened, for the proof */
  log = { closest: Infinity, error: 0, tilt: 0 };
  onPhoto: (p: Photo) => void = () => {};

  constructor(o: { wind?: number; seed?: number } = {}) {
    const seed = o.seed ?? 1;
    this.wind = new Wind(o.wind ?? 5, seed); this.rnd = random(seed * 15485863 + 3); this.damage = damageFor(seed); this.windMean = this.wind.mean;
    this.need = this.reserve();
  }
  get flying() { return this.phase === 'inspect' || this.phase === 'brake' || this.phase === 'leave' || this.phase === 'home'; }
  get charge() { return this.energy / D.battery; }
  get coverage() { let a = 0, t = 0; SKIN.forEach((k, i) => { t += k.area; if (this.seen[i]) a += k.area; }); return a / t; }
  get tiltNow() { const [, x, , z] = this.q as [number, number, number, number]; return Math.acos(clamp(1 - 2 * (x * x + z * z), -1, 1)); }

  /* ---- what a person can do */
  start(): boolean {
    if (this.flying || this.phase === 'crashed') return false;
    if (this.wind.target > RULES.takeoff || this.windMean > RULES.takeoff + .5) { this.phase = 'refused'; this.reason = 'wind'; return false; }
    if (this.next >= SHOTS.length) return false;
    const { path, stops } = inspection(this.next);
    Object.assign(this, { path, stops, s: 0, sv: 0, phase: 'inspect', reason: '', energy: D.battery, extra: 0, extraSeen: 0, linkLost: -1, drift: 0, guard: new Guard(), I: [0, 0, 0], ref: [...PAD], windMean: this.wind.mean });
    this.omega.fill(HOVER * .4);
    return true;
  }
  recall(reason: Reason) { if (this.phase !== 'inspect') return; this.phase = 'brake'; this.reason = reason; this.atBreak = this.charge; }
  weaken(watts = 450) { if (this.flying) this.extra = watts; }
  /* the signal starts to slide toward whatever is nearest */
  disturb() { if (this.phase === 'inspect' && !this.drift) { this.drift = .01; this.pull = away(this.p).map(x => -x) as Vec; } }
  cutLink() { if (this.flying && this.linkLost < 0) this.linkLost = 0; }

  update(dt: number) { this.time += dt; while (this.ticks * DT < this.time - 1e-9) this.step(); }

  step() {
    const slow = this.ticks++ % SLOW === 0;
    if (slow) this.wind.step(DT * SLOW, this.p[1], Math.hypot(this.v[0] - this.wind.now[0], this.v[2] - this.wind.now[2]));
    if (!this.flying) { if (slow && this.phase !== 'crashed') this.windMean += (this.wind.mean - this.windMean) * DT * SLOW / .8; return; }
    if (slow) this.think(DT * SLOW);
    this.fly();
  }

  /* ---------------------------------------------------------------- 50 times a second: where to be, how to lean, when to give up */
  private think(dt: number) {
    const { p, v, rnd } = this, path = this.path!;
    /* satellite positioning is good to about 15 cm, and the error drifts */
    for (let i = 0; i < 3; i++) this.gps[i]! += -this.gps[i]! * dt / 15 + .15 * Math.sqrt(2 * dt / 15) * rnd.normal();
    const real = clearance(...p);
    /* a disturbed signal next to the tall steel structure: the position slides toward the blade, and comes right again in open air */
    if (this.drift) { if (real > 8) this.drift = Math.max(0, this.drift - 2 * dt); else this.drift = Math.min(4.5, this.drift + .8 * dt); }
    this.range = real + .03 * rnd.normal();
    this.log.closest = Math.min(this.log.closest, real);
    /* where the software believes it is */
    const est = p.map((x, i) => x + this.gps[i]! - this.pull[i]! * this.drift) as Vec, pushing = this.guard.check(this.range);
    if (pushing && this.phase !== 'leave') { if (this.phase === 'inspect') { this.reason = 'close'; this.atBreak = this.charge; } this.phase = 'leave'; }

    /* battery and wind, measured */
    const V = Math.hypot(v[0] - this.wind.now[0], v[1] - this.wind.now[1], v[2] - this.wind.now[2]);
    let model = D.avionics;
    const b = this.up(), rx = v[0] - this.wind.now[0], ry = v[1] - this.wind.now[1], rz = v[2] - this.wind.now[2], through = rx * b[0] + ry * b[1] + rz * b[2], across = Math.sqrt(Math.max(0, V * V - through * through));
    for (let i = 0; i < 4; i++) model += rotorPower(D.kf * this.omega[i]! ** 2, through, across);
    this.power = model + this.extra;
    this.energy = Math.max(0, this.energy - this.power * dt);
    if (this.energy === 0) { this.phase = 'crashed'; return; }
    /* the drone compares the current it draws with what the motors should need: the rest is a fault, and it counts too */
    this.extraSeen += (this.extra * (1 + .03 * rnd.normal()) - this.extraSeen) * dt / .8;
    this.watch(dt);
    if (this.phase === 'inspect' && this.ticks % 250 < SLOW) this.route = wayHome(p);
    if (this.ticks % 50 < SLOW) this.need = this.reserve();
    if (this.phase === 'inspect') {
      if (this.linkLost >= 0) this.linkLost += dt;
      if (this.energy <= this.need) this.recall('battery'); else if (this.windMean > RULES.stay) this.recall('wind'); else if (this.linkLost > RULES.silence) this.recall('link');
    }

    /* progress along the path: it waits for the drone, not the other way round */
    const late = Math.hypot(this.ref[0] - est[0], this.ref[1] - est[1], this.ref[2] - est[2]), leaving = this.phase === 'leave', follow = pushing || leaving ? 0 : clamp(1.7 - late, 0, 1), shot = this.phase === 'inspect' ? this.next : -1;
    let top = this.phase === 'brake' ? 0 : path.vmax(this.s) * follow;
    if (shot >= 0 && shot < SHOTS.length) {
      const d = this.stops[shot]! - this.s, sharp = this.sharp(shot, late);
      if (d < .12 && sharp) this.shoot(shot); else if (d < 1.6 && !sharp) top = Math.min(top, Math.sqrt(2 * FLY.accel * Math.max(0, d - .02)));
    }
    const was = this.sv;
    this.sv = Math.max(0, was + clamp(top - was, -FLY.accel * 1.6 * dt, FLY.accel * dt));
    this.s = Math.min(path.length, this.s + this.sv * dt);
    if (this.phase === 'brake' && this.sv < .03) this.goHome();
    else if (leaving && this.range > 9.5 && this.drift < .3) { this.ref = est; this.goHome(); }
    else if (this.phase === 'inspect' && this.next >= SHOTS.length) { this.recall('done'); }
    const route = this.path!, ref = this.ref = route.at(this.s), [t, c] = route.slope(this.s), acc = clamp((this.sv - was) / dt, -4, 4);
    this.error = Math.hypot(ref[0] - p[0], ref[1] - p[1], ref[2] - p[2]);
    if (this.phase === 'inspect' && !this.drift) this.log.error = Math.max(this.log.error, this.error);

    /* position, then velocity, then a force. The estimate it flies by includes the positioning error. */
    const want: Vec = [0, 0, 0], a: Vec = [0, 0, 0], push = pushing || this.phase === 'leave' ? away(p) : null, tilted = this.tiltNow > D.tilt * .97;
    for (let i = 0; i < 3; i++) {
      const e = ref[i]! - est[i]!, lim = i === 1 ? 2 : 3;
      want[i] = push ? push[i]! * 2.5 : t[i]! * this.sv + clamp(1.25 * e, -lim, lim);
      const ev = want[i]! - v[i]!;
      if (!tilted || ev * this.I[i]! < 0) this.I[i] = clamp(this.I[i]! + 1.5 * ev * dt, -8, 8);
      a[i] = 3.4 * ev + this.I[i]! + (push ? 0 : t[i]! * acc + c[i]! * this.sv * this.sv);
    }
    /* height comes first, then the lean, and only what is left of the thrust */
    const fy = clamp(D.mass * (G + a[1]), .35 * W, 4 * D.fmax * .8), room = Math.min(fy * Math.tan(D.tilt), Math.sqrt((4 * D.fmax * .88) ** 2 - fy * fy)), fh = D.mass * Math.hypot(a[0], a[2]), k = fh > room ? room / fh : 1, fx = D.mass * a[0] * k, fz = D.mass * a[2] * k, F = Math.hypot(fx, fy, fz);
    this.lift = [fx / F, fy / F, fz / F]; this.thrust = F;

    /* the camera looks at the blade, and the drone turns to help it */
    let aim: Vec, turn: Vec, then: Vec | null = null;
    if (this.phase === 'inspect') { aim = this.aimAt(this.s + .15 * this.sv + .1); turn = path.at(this.s + 1.2 * this.sv); then = this.aimAt(this.s + 1.2 * this.sv); }
    else { const ahead = route.at(this.s + 9), low = p[1] < 14 && Math.hypot(p[0] - PAD[0], p[2] - PAD[2]) < 6; aim = low ? [0, p[1] + 14, 0] : [ahead[0], ahead[1] - 1.5, ahead[2]]; turn = p; if (low) then = [p[0] + 9 * Math.cos(REST), 0, p[2] - 9 * Math.sin(REST)]; if (!low && Math.hypot(aim[0] - p[0], aim[2] - p[2]) < 3) aim = [p[0] + 9 * Math.cos(this.yawRef), p[1] - 2, p[2] - 9 * Math.sin(this.yawRef)]; }
    const hx = (then ?? aim)[0] - turn[0], hz = (then ?? aim)[2] - turn[2], goal = this.yawGoal = Math.hypot(hx, hz) > 1.5 ? Math.atan2(-hz, hx) : this.yawGoal, rate = clamp(1.6 * wrap(goal - this.yawRef), -1.25, 1.25);
    this.yawRate += clamp(rate - this.yawRate, -1.1 * dt, 1.1 * dt); this.yawRef = wrap(this.yawRef + this.yawRate * dt);
    const dx = aim[0] - p[0], dy = aim[1] - p[1], dz = aim[2] - p[2], flat = Math.hypot(dx, dz), body = this.heading(), side = clamp(flat > .6 ? wrap(Math.atan2(-dz, dx) - body) : 0, -1.05, 1.05), slew = 1 - Math.exp(-dt / .09);
    this.camYaw = wrap(this.camYaw + clamp(wrap(body + side - this.camYaw) * slew, -3 * dt, 3 * dt)); this.camPitch += clamp((clamp(Math.atan2(dy, flat), -1.55, .6) - this.camPitch) * slew, -3 * dt, 3 * dt);
  }

  /* the wind as the drone sees it: from its own lean, thrust and acceleration, with a drag figure that is 8% wrong */
  private acc: Vec = [0, 0, 0];
  private watch(dt: number) {
    const b = this.up(), T = this.omega.reduce((s, o) => s + D.kf * o * o, 0), f = [D.mass * this.acc[0] - T * b[0], 0, D.mass * this.acc[2] - T * b[2]], F = Math.hypot(f[0]!, f[2]!) + 1e-9, k = .5 * RHO * D.area * 1.08, h = D.rotorDrag * 1.08, speed = (Math.sqrt(h * h + 4 * k * F) - h) / 2 / k, near = shear(this.p[1]);
    if (this.p[1] < 2) return;
    for (const i of [0, 2]) this.windSeen[i]! += ((this.v[i]! + f[i]! / F * speed) / near - this.windSeen[i]!) * dt / 1.6;
    this.windMean += (Math.hypot(this.windSeen[0], this.windSeen[2]) - this.windMean) * dt / 6;
  }

  /* Energy to fly home from here, now, in the wind it feels, with the fault it measures. Plus 20%, plus 7% of the battery that is never planned for. */
  reserve(): number {
    let from: Vec = this.p, joule = 0, time = 5;
    /* what is left of the way: the next corner counts as passed once the drone is nearer to the one after it */
    if (this.phase === 'home') while (this.route.length > 1 && Math.hypot(this.p[0] - this.route[1]![0], this.p[1] - this.route[1]![1], this.p[2] - this.route[1]![2]) < Math.hypot(this.route[0]![0] - this.route[1]![0], this.route[0]![1] - this.route[1]![1], this.route[0]![2] - this.route[1]![2])) this.route = this.route.slice(1);
    const calm = this.p[1] < 1, w = calm ? [BEARING[0] * this.windMean, 0, BEARING[2] * this.windMean] : this.windSeen;
    for (const to of [...(this.p[1] < 9 && Math.hypot(this.p[0] - PAD[0], this.p[2] - PAD[2]) < 8 ? [] : this.route), [PAD[0], Math.min(2, this.p[1]), PAD[2]] as Vec, PAD]) {
      const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as Vec, n = Math.hypot(...d);
      if (n < .05) continue;
      const u = d.map(x => x / n) as Vec, k = shear((to[1] + from[1]) / 2), head = -(u[0] * w[0]! + u[2] * w[2]!) * k;
      let sp = homeSpeed(head);
      if (u[1] < -.01) sp = Math.min(sp, FLY.down / -u[1]); else if (u[1] > .01) sp = Math.min(sp, FLY.up / u[1]);
      if (to === PAD) sp = .6;
      joule += cruise(u[0] * sp - w[0]! * k, u[1] * sp, u[2] * sp - w[2]! * k) * n / sp; time += n / sp;
      from = to;
    }
    return (joule + 5 * cruise(-w[0]!, 0, -w[2]!) + this.extraSeen * time) * RULES.margin + RULES.reserve * D.battery;
  }
  private goHome() {
    this.phase = 'home';
    const w = this.windSeen, legs: Leg[] = [], start: Vec = [...this.ref];
    let from = start;
    for (const to of wayHome(start)) { const n = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) || 1; legs.push({ to, speed: homeSpeed(-((to[0] - from[0]) * w[0] + (to[2] - from[2]) * w[2]) / n) }); from = to; }
    /* the last part aims below the ground: height is only known to a few decimeters, so it goes down gently until it touches */
    legs.push({ to: [PAD[0], 2, PAD[2]], speed: 2.4 }, { to: [PAD[0], PAD[1] - 1.5, PAD[2]], speed: .6 });
    this.path = new Path(start, legs, 3); this.s = this.sv = 0; this.route = legs.slice(0, -2).map(l => l.to);
  }

  /* ---- pictures */
  aimAt(s: number): Vec {
    const i = Math.min(this.next, SHOTS.length - 1), b = SHOTS[i]!.aim, a = SHOTS[i - 1]?.aim, from = this.stops[i - 1] ?? -1, to = this.stops[i]!;
    if (!a || from < 0 || to - from < 1.2) return b;
    const k = clamp((s - from) / (to - from), 0, 1);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }
  /* near enough to the planned point, looking at the blade, and slow enough for the shutter */
  private sharp(i: number, late: number) {
    const d = SHOTS[i]!.aim, p = this.p, f = facing(this.camYaw, this.camPitch).ahead, x = d[0] - p[0], y = d[1] - p[1], z = d[2] - p[2], n = Math.hypot(x, y, z);
    return late < .9 && (x * f[0] + y * f[1] + z * f[2]) / n > .993 && this.speed * LENS.shutter < LENS.blur;
  }
  get speed() { return Math.hypot(...this.v); }
  private shoot(i: number) {
    const eye = [...this.p] as Vec, { camYaw: yaw, camPitch: pitch } = this, found = this.damage.filter(d => project(eye, yaw, pitch, d.at, d.normal));
    for (const d of found) if (!this.found.includes(d)) this.found.push(d);
    SKIN.forEach((k, j) => { if (!this.seen[j] && project(eye, yaw, pitch, k.at, k.face)) this.seen[j] = 1; });
    this.next = i + 1;
    const photo: Photo = { n: this.photos.length + 1, shot: i, eye, yaw, pitch, found, blur: this.speed * LENS.shutter, time: this.time };
    this.photos.push(photo); this.onPhoto(photo);
  }

  /* ---- attitude */
  up(): Vec { const [w, x, y, z] = this.q as [number, number, number, number]; return [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)]; }
  heading() { const [w, x, y, z] = this.q as [number, number, number, number]; return Math.atan2(-2 * (x * z - w * y), 1 - 2 * (y * y + z * z)); }

  /* ---------------------------------------------------------------- 250 times a second: attitude, rates, motors, then the physics */
  private fly() {
    const { p, v, q, w, omega } = this, [qw, qx, qy, qz] = q as [number, number, number, number], air = this.wind.now;
    /* rotation matrix, body to world */
    const m00 = 1 - 2 * (qy * qy + qz * qz), m01 = 2 * (qx * qy - qw * qz), m02 = 2 * (qx * qz + qw * qy), m10 = 2 * (qx * qy + qw * qz), m11 = 1 - 2 * (qx * qx + qz * qz), m12 = 2 * (qy * qz - qw * qx), m20 = 2 * (qx * qz - qw * qy), m21 = 2 * (qy * qz + qw * qx), m22 = 1 - 2 * (qx * qx + qy * qy);
    /* lean first: the shortest turn that brings the thrust to where it should point. Heading is corrected separately, and more gently. */
    const [lx, ly, lz] = this.lift, dx = m00 * lx + m10 * ly + m20 * lz, dy = m01 * lx + m11 * ly + m21 * lz, dz = m02 * lx + m12 * ly + m22 * lz, s = Math.hypot(dx, dz), k = s > 1e-9 ? Math.min(6.5 * Math.atan2(s, dy), 3.8) / s : 0;
    const yaw = Math.atan2(-m20, m00), wx = dz * k, wz = -dx * k, wy = clamp(1.9 * wrap(this.yawRef - yaw) + this.yawRate, -1.4, 1.4);
    const tx = IX * 20 * (wx - w[0]) + (IZ - IY) * w[1] * w[2], ty = IY * 5 * (wy - w[1]) + (IX - IZ) * w[2] * w[0], tz = IZ * 20 * (wz - w[2]) + (IY - IX) * w[0] * w[1];
    /* Shares for the four motors. When they do not all fit, heading gives way first, then lift, and lean last. */
    const a = -tx / 4 / AZ, c = tz / 4 / AX, spread = Math.abs(a) + Math.abs(c), span = D.fmax - D.fmin, fit = spread * 2 > span ? span / 2 / spread : 1, lean = spread * fit, base = clamp(this.thrust / 4, D.fmin + lean, D.fmax - lean), spare = Math.max(0, Math.min(D.fmax - lean - base, base - lean - D.fmin)), t = clamp(ty / 4 / D.torque, -spare, spare), lag = DT / D.lag;
    const rx = v[0] - air[0], ry = v[1] - air[1], rz = v[2] - air[2], through = rx * m01 + ry * m11 + rz * m21;
    let T = 0, mx = 0, my = 0, mz = 0;
    for (let i = 0; i < 4; i++) {
      const [sx, sz, turn] = ROTORS[i]!, want = Math.sqrt((base + (sz * a + sx * c) * fit + turn * t) / D.kf), o = omega[i]! += (want - omega[i]!) * lag, f = Math.max(0, D.kf * o * o - D.inflow * o * through);
      T += f; mx -= sz * AZ * f; mz += sx * AX * f; my += turn * D.torque * f;
    }
    const d = drag(Math.sqrt(rx * rx + ry * ry + rz * rz)), acc = this.acc;
    acc[0] = (T * m01 - d * rx) / D.mass; acc[1] = (T * m11 - d * ry) / D.mass - G; acc[2] = (T * m21 - d * rz) / D.mass;
    for (let i = 0; i < 3; i++) { v[i]! += acc[i]! * DT; p[i]! += v[i]! * DT; }
    const w0 = w[0] + (mx - (IZ - IY) * w[1] * w[2]) / IX * DT, w1 = w[1] + (my - (IX - IZ) * w[2] * w[0]) / IY * DT, w2 = w[2] + (mz - (IY - IX) * w[0] * w[1]) / IZ * DT;
    w[0] = w0; w[1] = w1; w[2] = w2;
    const h = DT / 2, a0 = qw - h * (qx * w0 + qy * w1 + qz * w2), a1 = qx + h * (qw * w0 + qy * w2 - qz * w1), a2 = qy + h * (qw * w1 + qz * w0 - qx * w2), a3 = qz + h * (qw * w2 + qx * w1 - qy * w0), n = 1 / Math.sqrt(a0 * a0 + a1 * a1 + a2 * a2 + a3 * a3);
    q[0] = a0 * n; q[1] = a1 * n; q[2] = a2 * n; q[3] = a3 * n;
    this.log.tilt = Math.max(this.log.tilt, 1 - m11);
    if (p[1] < D.gear) this.touch();
  }
  /* the ground: it holds the drone up, and ends the flight when the drone meant to land */
  private touch() {
    const { p, v, w } = this, landing = this.phase === 'home' && this.s > this.path!.length - 3;
    p[1] = D.gear;
    if (landing) { v.fill(0); w.fill(0); const y = this.heading(); this.q = [Math.cos(y / 2), 0, Math.sin(y / 2), 0]; this.omega.fill(0); this.sv = 0; this.phase = 'landed'; this.windSeen = [0, 0, 0]; this.need = this.reserve(); return; }
    if (v[1] < -3) { this.phase = 'crashed'; return; }
    v[1] = Math.max(0, v[1]); v[0] *= .9; v[2] *= .9;
  }
}
