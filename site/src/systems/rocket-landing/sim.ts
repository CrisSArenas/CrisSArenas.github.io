/* A reusable rocket stage falls toward a pad and lands itself.
   SI units. World frame: x and z are level, y is up, the pad is the origin. Body frame: y runs from the engine to the top.
   Two halves that only meet through sensors and commands:
   Flight  the true world: rigid body, fuel, engine, air, gusts, legs.
   Pilot   the onboard computer: Navigator (what do I know?), guidance (where to?), attitude control (how?). It never reads the true state. */

const G = 9.80665, RAD = Math.PI / 180, clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, len = (a: number, b: number) => Math.sqrt(a * a + b * b);

/* round, illustrative numbers for the first stage of a medium-lift rocket */
export const STAGE = {
  length: 47, radius: 2.2, dry: 26000, fuel: 6000,
  /* one engine: full thrust, lowest throttle, specific impulse, time from command to thrust, lag, throttle rate */
  thrust: 800e3, low: .38, isp: 285, delay: .6, lag: .18, throttleRate: 1.2,
  /* the engine swivels, the fins turn */
  swivel: 8 * RAD, swivelRate: 20 * RAD, fin: 20 * RAD, finRate: 70 * RAD,
  /* heights above the feet: center of mass, engine pivot, fins. The fuel left in the two tanks sits on both sides of the center of mass, which moves less than half a meter during the burn, so it is kept fixed */
  cg: 16, pivot: 3.5, finAt: 44, feet: 9.5, legs: 2.4,
  /* moments of inertia, dry, plus what each kilogram of fuel adds across the long axis */
  across: 4.7e6, along: 9e4, fuelAcross: 64
};
/* areas (m²) times coefficients: drag along the body, sideways force at the blunt lower end and at the fins (per radian), broadside force */
const AIR = { drag: 18, front: 30, frontAt: 5, side: 80, sideAt: 24, fins: 14, shield: .4 };
const L_PIVOT = STAGE.cg - STAGE.pivot, L_FIN = STAGE.finAt - STAGE.cg, L_FRONT = AIR.frontAt - STAGE.cg, L_SIDE = AIR.sideAt - STAGE.cg, FLOW = 1 / (STAGE.isp * G);

/* a landing counts only inside all four limits, measured when the first foot touches */
export const LIMITS = { down: 3, side: 1.5, tilt: 5, off: 10 };
export const WIND_LIMIT = 10, WIND_MAX = 24;
export const START_HEIGHT = 3000;
/* The stage arrives against the wind. Until the engine has proved that it runs, it aims at empty ground behind the pad: at least 50 m from the center, and farther in stronger wind. The burn stops it short of that point, and the wind carries it back over the pad */
export const PAD = 20;
const behind = (x: number, z: number) => ({ x: Math.max(50, 30 - 8.5 * x), z: -8.5 * z });
/* the last part is flown slowly: from this height, at this braking, to this speed at the ground. Without an altimeter the height is less certain, so it brakes more gently: an error in height then costs less speed */
const GATE = 45, SLOWLY = { brake: 3, touch: 1.5 }, CAREFUL = { brake: 2.2, touch: 1.7 }, PLAN_THROTTLE = .75, gateSpeed = (e: typeof SLOWLY) => Math.sqrt(e.touch ** 2 + 2 * e.brake * GATE);
/* the sideways errors are gone this many seconds after the main braking ends */
const SETTLE = 2.8, SLOW = 85;

export const airDensity = (h: number) => 1.225 * Math.exp(-Math.max(0, h) / 8500);
/* wind grows with height (power law) and turns slightly */
export const windShare = (h: number) => (Math.min(Math.max(h, 4), 2500) / 10) ** .14;

export class Rng {
  private s: number;
  constructor(seed: number) { this.s = (seed * 2654435761 + 1013904223) >>> 0; }
  next() { let t = this.s = (this.s + 0x6D2B79F5) >>> 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  /* normal distribution, drawn from a table of 8,192 values */
  gauss() { return BELL[this.next() * 8192 | 0]!; }
}
const BELL = (() => { const r = new Rng(7), t = new Float64Array(8192); for (let i = 0; i < 8192; i += 2) { const a = Math.sqrt(-2 * Math.log(1 - r.next())), b = 2 * Math.PI * r.next(); t[i] = a * Math.cos(b); t[i + 1] = a * Math.sin(b); } return t; })();

/* ------------------------------------------------------------------ navigation */

/* One axis of the Kalman filter: position, speed, accelerometer bias, and how far the satellite height is off. */
class Axis {
  x = 0; v = 0; b = 0; s = 0;
  p00 = 0; p01 = 0; p02 = 0; p03 = 0; p11 = 0; p12 = 0; p13 = 0; p22 = 0; p23 = 0; p33 = 0;
  /* the last innovation, in standard deviations */ nu = 0;
  predict(a: number, dt: number, q: number) {
    const f = a - this.b, h = .5 * dt * dt;
    this.x += this.v * dt + f * h; this.v += f * dt;
    const a00 = this.p00 + dt * this.p01 - h * this.p02, a01 = this.p01 + dt * this.p11 - h * this.p12, a02 = this.p02 + dt * this.p12 - h * this.p22, a03 = this.p03 + dt * this.p13 - h * this.p23;
    const a11 = this.p11 - dt * this.p12, a12 = this.p12 - dt * this.p22, a13 = this.p13 - dt * this.p23;
    this.p00 = a00 + dt * a01 - h * a02; this.p01 = a01 - dt * a02; this.p02 = a02; this.p03 = a03;
    this.p11 = a11 - dt * a12 + q * dt; this.p12 = a12; this.p13 = a13; this.p22 += 1e-7 * dt; this.p33 += 1e-3 * dt;
  }
  /* a measurement of h0 * position + h1 * speed + h3 * satellite offset with variance r; ignored beyond `gate` standard deviations */
  update(h0: number, h1: number, h3: number, z: number, r: number, gate: number) {
    const k0 = this.p00 * h0 + this.p01 * h1 + this.p03 * h3, k1 = this.p01 * h0 + this.p11 * h1 + this.p13 * h3, k2 = this.p02 * h0 + this.p12 * h1 + this.p23 * h3, k3 = this.p03 * h0 + this.p13 * h1 + this.p33 * h3;
    const S = h0 * k0 + h1 * k1 + h3 * k3 + r, y = z - h0 * this.x - h1 * this.v - h3 * this.s;
    this.nu = y / Math.sqrt(S);
    if (!(Math.abs(this.nu) < gate)) return false;
    const g = y / S;
    this.x += k0 * g; this.v += k1 * g; this.b += k2 * g; this.s += k3 * g;
    this.p00 -= k0 * k0 / S; this.p01 -= k0 * k1 / S; this.p02 -= k0 * k2 / S; this.p03 -= k0 * k3 / S; this.p11 -= k1 * k1 / S; this.p12 -= k1 * k2 / S; this.p13 -= k1 * k3 / S; this.p22 -= k2 * k2 / S; this.p23 -= k2 * k3 / S; this.p33 -= k3 * k3 / S;
    return true;
  }
  save(to: Float64Array, at: number) { to[at] = this.x; to[at + 1] = this.v; to[at + 2] = this.b; to[at + 3] = this.s; to[at + 4] = this.p00; to[at + 5] = this.p01; to[at + 6] = this.p02; to[at + 7] = this.p03; to[at + 8] = this.p11; to[at + 9] = this.p12; to[at + 10] = this.p13; to[at + 11] = this.p22; to[at + 12] = this.p23; to[at + 13] = this.p33; }
  load(f: Float64Array, at: number) { this.x = f[at]!; this.v = f[at + 1]!; this.b = f[at + 2]!; this.s = f[at + 3]!; this.p00 = f[at + 4]!; this.p01 = f[at + 5]!; this.p02 = f[at + 6]!; this.p03 = f[at + 7]!; this.p11 = f[at + 8]!; this.p12 = f[at + 9]!; this.p13 = f[at + 10]!; this.p22 = f[at + 11]!; this.p23 = f[at + 12]!; this.p33 = f[at + 13]!; }
}

/* what the sensors deliver in one step; NaN where a sensor has no new value */
export interface Sensed { /* motion sensors: change of speed and angle since the last step, body frame */ dv: [number, number, number]; da: [number, number, number]; sat: { x: number; y: number; z: number; vx: number; vy: number; vz: number } | null; alt: number; pressure: number; contact: boolean }

/* expected errors, one standard deviation */
const SAT = { pos: .5, height: .7, offset: .35, speed: .07 }, HISTORY = 100, KEEP = 14 + 3;
/* the altimeter has noise, and a scale error that is the same in every reading: averaging does not remove it, so it counts far more in the weight than in the check */
const altNoise = (h: number) => (.1 + .003 * Math.max(0, h) + (h < 25 ? .15 : 0)) ** 2, altScale = (h: number) => (.0018 * h) ** 2;
const altWeight = (h: number) => altNoise(h) + 200 * altScale(h), altCheck = (h: number) => altNoise(h) + altScale(h);

/* Motion sensors carry the estimate; satellite position and radar altimeter correct it.
   A height sensor that stops agreeing is found, dropped, and its last two seconds are taken back out of the estimate. */
export class Navigator {
  x = new Axis(); y = new Axis(); z = new Axis();
  qw = 1; qx = 0; qy = 0; qz = 0; wx = 0; wy = 0; wz = 0; ux = 0; uy = 1; uz = 0; ax = 0; az = 0;
  altimeterOk = true; satelliteOk = true; foundAfter = NaN;
  private hist = new Float64Array(HISTORY * KEEP); private n = 0; private strikes = 0; private satStrikes = 0; private lean = 0;
  constructor(px: number, py: number, pz: number, vx: number, vy: number, vz: number) {
    for (const [a, p, v] of [[this.x, px, vx], [this.y, py, vy], [this.z, pz, vz]] as const) { a.x = p; a.v = v; a.p00 = 9; a.p11 = .25; a.p22 = .0025; }
    this.y.p33 = SAT.offset ** 2;
  }
  tick(s: Sensed, dt: number) {
    /* attitude: integrate the gyroscopes */
    const [ax, ay, az] = s.da, w = this.qw, x = this.qx, y = this.qy, z = this.qz;
    if (ax === ax && ay === ay && az === az) {
      this.qw = w - .5 * (x * ax + y * ay + z * az); this.qx = x + .5 * (w * ax + y * az - z * ay); this.qy = y + .5 * (w * ay + z * ax - x * az); this.qz = z + .5 * (w * az + x * ay - y * ax);
      const n = 1 / Math.sqrt(this.qw * this.qw + this.qx * this.qx + this.qy * this.qy + this.qz * this.qz);
      this.qw *= n; this.qx *= n; this.qy *= n; this.qz *= n;
      this.wx = ax / dt; this.wy = ay / dt; this.wz = az / dt;
    }
    const a = this.qw, b = this.qx, c = this.qy, d = this.qz;
    this.ux = 2 * (b * c - a * d); this.uy = 1 - 2 * (b * b + d * d); this.uz = 2 * (c * d + a * b);
    /* acceleration in the world frame */
    const [dx, dy, dz] = s.dv;
    let fx = ((1 - 2 * (c * c + d * d)) * dx + this.ux * dy + 2 * (b * d + a * c) * dz) / dt, fy = (2 * (b * c + a * d) * dx + this.uy * dy + 2 * (c * d - a * b) * dz) / dt - G, fz = (2 * (b * d - a * c) * dx + this.uz * dy + (1 - 2 * (b * b + c * c)) * dz) / dt;
    if (!(fx * fx + fy * fy + fz * fz < 1e5)) fx = fy = fz = 0;
    this.ax = fx; this.az = fz;
    /* keep two seconds of history of the height axis */
    const at = (this.n % HISTORY) * KEEP, alt = s.alt * this.uy + STAGE.cg * this.uy;
    this.y.save(this.hist, at);
    this.hist[at + 14] = fy; this.hist[at + 15] = s.sat ? s.sat.y : NaN; this.hist[at + 16] = alt;
    this.n++;
    this.x.predict(fx, dt, .004); this.y.predict(fy, dt, .004); this.z.predict(fz, dt, .004);
    if (s.sat && this.satelliteOk) {
      const g = s.sat, ok = this.x.update(1, 0, 0, g.x, SAT.pos ** 2, 5) && this.z.update(1, 0, 0, g.z, SAT.pos ** 2, 5) && this.y.update(1, 0, 1, g.y, SAT.height ** 2, 5);
      if (ok) { this.x.update(0, 1, 0, g.vx, SAT.speed ** 2, 5); this.y.update(0, 1, 0, g.vy, SAT.speed ** 2, 5); this.z.update(0, 1, 0, g.vz, SAT.speed ** 2, 5); }
      this.satStrikes = ok ? 0 : this.satStrikes + 1;
      if (this.satStrikes >= 3) this.settle(dt);
    }
    if (this.altimeterOk && alt === alt && !s.contact) {
      const h = this.y.x - STAGE.cg, nu = (alt - this.y.x) / Math.sqrt(this.y.p00 + altCheck(h)), ok = Math.abs(nu) < 5;
      if (ok) this.y.update(1, 0, 0, alt, altWeight(h), 9);
      this.lean = .94 * this.lean + .06 * clamp(nu, -6, 6);
      this.strikes = ok ? Math.max(0, this.strikes - 1) : this.strikes + 2;
      /* clearly wrong several times in a row, wrong by a little for long, or it asks for an impossible satellite error */
      if (this.strikes >= 8 || Math.abs(this.lean) > 2.2 || Math.abs(this.y.s) > 5 * SAT.offset) this.settle(dt);
    }
  }
  /* Two height sensors disagree. Fly the last two seconds again on the motion sensors alone: the sensor that moved differently is the broken one. */
  private settle(dt: number) {
    const len = Math.min(this.n, HISTORY), t = new Axis(), H = this.hist, from = this.n - len;
    t.load(H, (from % HISTORY) * KEEP);
    let aSum = 0, aEnd = 0, aN = 0, aM = 0, sSum = 0, sEnd = 0, sN = 0, sM = 0;
    const third = len / 3;
    for (let i = 0; i < len; i++) {
      const at = ((from + i) % HISTORY) * KEEP;
      t.predict(H[at + 14]!, dt, 0);
      const s = H[at + 15]! - t.x - t.s, a = H[at + 16]! - t.x;
      if (s === s) { if (i < third) { sSum += s; sN++; } else if (i > len - third) { sEnd += s; sM++; } }
      if (a === a) { if (i < third) { aSum += a; aN++; } else if (i > len - third) { aEnd += a; aM++; } }
    }
    const h = this.y.x - STAGE.cg, moved = (e: number, m: number, s: number, n: number) => m ? Math.abs(e / m - (n ? s / n : 0)) : 0;
    const altimeter = moved(aEnd, aM, aSum, aN) / Math.sqrt(altCheck(h) / 5 + .04), satellite = moved(sEnd, sM, sSum, sN) / Math.sqrt(SAT.height ** 2 / 3 + .04);
    this.strikes = this.satStrikes = this.lean = 0;
    if (altimeter >= satellite) this.altimeterOk = false; else this.satelliteOk = false;
    /* take the broken sensor back out of the estimate */
    t.load(H, (from % HISTORY) * KEEP);
    for (let i = 0; i < len; i++) {
      const at = ((from + i) % HISTORY) * KEEP, s = H[at + 15]!, a = H[at + 16]!;
      t.predict(H[at + 14]!, dt, .004);
      if (this.satelliteOk && s === s) t.update(1, 0, 1, s, SAT.height ** 2, 6);
      if (this.altimeterOk && a === a) t.update(1, 0, 0, a, altWeight(t.x - STAGE.cg), 6);
    }
    this.y = t;
  }
}

/* ------------------------------------------------------------------ guidance and control */

export type Phase = 'fall' | 'start' | 'brake' | 'final' | 'down';
export interface Orders { start: boolean; cut: boolean; throttle: number; /* swivel and fin angles that push toward body +x and +z, and the fins' twist */ gx: number; gz: number; fx: number; fz: number; twist: number; legs: boolean }
/* wind at the pad, and how much it has turned 1,500 m higher up */
export interface Forecast { x: number; z: number; turn: number }

/* the same wind halfway up the burn, where it matters most */
const halfway = (w: Forecast) => { const c = Math.cos(w.turn * .5), s = Math.sin(w.turn * .5); return behind(w.x * c - w.z * s, w.x * s + w.z * c); };

export class Pilot {
  phase: Phase = 'fall'; proven = false; dead = false; tries = 0; late = false; plan = PLAN_THROTTLE; left = 0;
  o: Orders = { start: false, cut: false, throttle: PLAN_THROTTLE, gx: 0, gz: 0, fx: 0, fz: 0, twist: 0, legs: false };
  nav: Navigator; aim: { x: number; z: number }; private wind: Forecast; private mass: number; private n = 0; private asked = 0; private lit = 0; private gate = gateSpeed(SLOWLY); private endH = 0; private endT = 0; private angle = 0; private distX = 0; private distZ = 0; private offX = 0; private offZ = 0; private byEngine = 0; private ix = 0; private iz = 0;
  constructor(nav: Navigator, wind: Forecast, mass: number) { this.nav = nav; this.wind = wind; this.mass = mass; this.aim = halfway(wind); }

  get height() { return this.nav.y.x - STAGE.cg * this.nav.uy; }
  get speed() { return -this.nav.y.v; }

  /* fly the rest of the burn in advance at one constant throttle: how high is the stage when it has slowed down to the speed of the last part? */
  private ahead(h: number, s: number, m: number, throttle: number, wait: number) {
    const T = STAGE.thrust * throttle, flow = T * FLOW, dt = .2;
    let t = 0;
    for (let i = 0; i < 160 && h > -400; i++) {
      const k = h / 8500, rho = 1.225 * (1 - k + k * k * .46), on = t >= wait, a = ((on ? T : 0) + .5 * rho * AIR.drag * (on ? AIR.shield : 1) * s * s) / m - G;
      if (on && s - a * dt <= this.gate) { const f = (s - this.gate) / a; h -= f * (s + this.gate) / 2; t += f; s = this.gate; break; }
      h -= dt * (s - a * dt / 2); s -= a * dt; t += dt;
      if (on) m -= flow * dt;
    }
    this.endH = h; this.endT = t;
    return h;
  }

  tick(s: Sensed, dt: number) {
    const n = this.nav, o = this.o, h = this.height, v = this.speed, running = s.pressure > .25;
    n.tick(s, dt);
    this.n++;
    if (running) this.mass -= clamp(s.pressure, 0, 1.05) * STAGE.thrust * FLOW * dt;
    const m = this.mass, T = running ? s.pressure * STAGE.thrust : 0;
    const e = n.altimeterOk ? SLOWLY : CAREFUL;
    this.gate = gateSpeed(e);
    this.lit = running ? this.lit + dt : 0;
    if (this.lit > .35) this.proven = true;

    /* ---- up and down */
    if (this.phase === 'fall') {
      if (this.n % 5 === 0 && this.ahead(h, v, m, PLAN_THROTTLE, STAGE.delay + .25) <= GATE + 4) { this.phase = 'start'; o.start = true; this.tries = 1; this.asked = 0; }
      this.left = h / Math.max(v, 1);
    } else if (this.phase === 'start') {
      this.asked += dt;
      o.throttle = PLAN_THROTTLE;
      this.left = h / Math.max(v, 1);
      if (this.proven) this.phase = 'brake';
      /* no pressure in time: use the second igniter */
      else if (this.asked > STAGE.delay + .35 && !running) { if (this.tries < 2) { this.tries++; this.asked = 0; o.start = true; } else this.dead = true; }
    }
    if (this.phase === 'brake') {
      if (this.n % 5 === 0) {
        /* one Newton step, ten times a second, toward the throttle that ends exactly at the gate */
        const a = this.ahead(h, v, m, this.plan, 0), b = this.ahead(h, v, m, this.plan + .03, 0);
        this.plan = clamp(this.plan + clamp((GATE - a) / Math.max(20, (b - a) / .03), -.2, .2), STAGE.low, 1);
        this.ahead(h, v, m, this.plan, 0);
        this.left = this.endT;
        this.late = this.plan >= 1 && this.endH < GATE - 8;
      }
      o.throttle = this.plan;
      if (h < GATE + 1.5 || v < this.gate) this.phase = 'final';
    }
    if (this.phase === 'final') {
      const low = h - STAGE.feet * Math.min(.03, Math.sqrt(Math.max(0, 1 - n.uy * n.uy))), want = Math.sqrt(e.touch ** 2 + 2 * e.brake * Math.max(0, low)), a = e.brake + 1.6 * (v - want);
      o.throttle = clamp((m * (G + a) - .5 * airDensity(h) * AIR.drag * AIR.shield * v * v) / (STAGE.thrust * Math.max(.9, n.uy)), STAGE.low, 1);
      this.left = 2 * h / Math.max(.5, v + e.touch);
      /* the engine cannot hover: switch it off at the first touch, or when the stage has stopped just above the ground */
      if (s.contact || h < 3 && v < .15) { this.phase = 'down'; o.cut = true; }
    }
    if (h < 160 || this.phase === 'brake' && this.left < 3.2) o.legs = true;

    /* ---- sideways. Which point is guided? Swiveling the engine kicks the lower end the wrong way before the stage leans. One point of the body does not feel that kick, the center of percussion, I / (m L) above the center of mass: so that is the point */
    const arm = this.byEngine * (STAGE.across + STAGE.fuelAcross * Math.max(0, m - STAGE.dry)) / (m * L_PIVOT), qa = n.qw, qb = n.qx, qc = n.qy, qd = n.qz;
    const px = n.x.x + arm * n.ux, pz = n.z.x + arm * n.uz, vx = n.x.v + arm * (-n.wz * (1 - 2 * (qc * qc + qd * qd)) + n.wx * 2 * (qb * qd + qa * qc)), vz = n.z.v + arm * (-n.wz * 2 * (qb * qd - qa * qc) + n.wx * (1 - 2 * (qb * qb + qc * qc))), share = windShare(h), rho = airDensity(h);
    const turn = this.wind.turn * Math.min(h, 1500) / 1500, ct = Math.cos(turn), st = Math.sin(turn), ox = (this.wind.x * ct - this.wind.z * st + this.offX) * share, oz = (this.wind.x * st + this.wind.z * ct + this.offZ) * share, wx = vx - ox, wz = vz - oz, side = len(wx, wz), V = len(side, v), q = .5 * rho * V * V;
    /* what does the air do? While the stage falls fast, air pushes a leaning body the opposite way to thrust. `raw` is the sideways force per radian of lean, with its sign */
    const slope = AIR.front + AIR.fins + AIR.side * this.angle, raw = T + q * (AIR.drag * (running ? AIR.shield : 1) - slope), gain = running ? Math.max(0, raw) : raw, inv = gain / (gain * gain + 1.2e5 ** 2);
    const c = -.5 * rho * Math.max(slope * Math.abs(v), AIR.side * side + (AIR.front + AIR.fins) * Math.abs(v)), fast = clamp((V - 25) / 40, 0, 1), ex = -wx / Math.max(V, 1) * fast, ez = -wz / Math.max(V, 1) * fast;

    /* what the motion sensors feel beyond this model, gusts above all, is added to it */
    const press = .5 * rho * v * v * AIR.fins;
    this.distX += .03 * (m * n.ax - c * wx - raw * n.ux - T * o.gx - press * o.fx - this.distX); this.distZ += .03 * (m * n.az - c * wz - raw * n.uz - T * o.gz - press * o.fz - this.distZ);
    /* at high speed the same signal shows how wrong the wind forecast is: correct it slowly */
    if (V > 60) { const g = .025 / (c * share); this.offX = clamp(this.offX - g * this.distX, -4, 4); this.offZ = clamp(this.offZ - g * this.distZ, -4, 4); }
    const fcx = c * wx + this.distX, fcz = c * wz + this.distZ;

    /* which acceleration brings it over the target with no speed left? */
    let ax = 0, az = 0, lean = 14 * RAD;
    if (this.phase === 'fall' || this.phase === 'start') {
      /* only the place matters now: where would it come down if the engine never started? */
      this.aim = behind(ox / share, oz / share);
      const t = Math.max(3, this.left), tau = m * V / (q * AIR.drag + 1), glide = tau * (1 - Math.exp(-t / tau));
      ax = 3 * (this.aim.x - px - ox * t - (vx - ox) * glide) / (t * t) + (fcx + raw * ex) / m; az = 3 * (this.aim.z - pz - oz * t - (vz - oz) * glide) / (t * t) + (fcz + raw * ez) / m;
    } else if (this.phase === 'brake') {
      /* zero-effort miss and zero-effort velocity. At high speed "zero effort" means pointing into the airflow: the engine then brakes the sideways speed too, and the wind carries the stage along */
      const t = this.left + SETTLE;
      ax = (-6 * (px + vx * t) + 2 * vx * t) / (t * t); az = (-6 * (pz + vz * t) + 2 * vz * t) / (t * t);
      if (V > SLOW + 5) {
        /* above about 90 m/s the air cancels most of what a lean can do. Here the natural motion is predicted, pointing into the airflow, and only corrected so that the slower part begins where a steady sideways braking ends over the pad */
        const decel = Math.max(4, (v - this.gate) / Math.max(1, this.left)), t1 = (V - SLOW) / decel, t2 = .35 * (t - t1), k = 1 + G / decel, f = SLOW / V, keep = Math.pow(f, k), hold = (1 - keep * f) / ((k + 1) * (1 - f));
        const nat = (p: number, s: number, o: number) => p + .94 * o * t1 + (s - .94 * o) * t1 * hold + t2 * (.94 * o + (s - .94 * o) * keep), w = clamp((V - SLOW - 5) / 20, 0, 1), g = -3 / ((t1 + 2) * (t1 + 2));
        ax += w * (g * nat(px, vx, ox) + (fcx + raw * ex) / m - ax); az += w * (g * nat(pz, vz, oz) + (fcz + raw * ez) / m - az);
      }
      lean = clamp(8 + h / 25, 8, 22) * RAD;
    } else if (this.phase === 'final') {
      /* slowly to the center, and in the last second only the sideways speed counts */
      const kp = .12 * clamp((this.left - .7) / 1.2, 0, 1), kd = .6;
      ax = -kp * px - kd * vx; az = -kp * pz - kd * vz;
      lean = clamp(2.6 + h / 2.4, 2.6, 7) * RAD;
    }
    const lim = this.phase === 'final' ? 2 : 4, k = Math.min(1, lim / (len(ax, az) + 1e-9));
    ax *= k; az *= k;

    /* the lean that gives this acceleration */
    let dx = ex + (m * ax - fcx - gain * ex) * inv, dz = ez + (m * az - fcz - gain * ez) * inv;
    /* limits: first against the airflow, as pressure times angle, then against upright */
    const flow = len(dx - ex, dz - ez), most = Math.min(35, 1.2e5 / q) * RAD;
    if (flow > most) { dx = ex + (dx - ex) * most / flow; dz = ez + (dz - ez) * most / flow; }
    this.angle += .1 * (Math.min(flow, most) - this.angle);
    const tilt = len(dx, dz);
    if (tilt > lean) { dx *= lean / tilt; dz *= lean / tilt; }
    if (this.phase === 'down') dx = dz = 0;
    this.point(dx, dz, wx, -v, wz, T, rho, m, dt);
  }

  /* attitude control: turn the long axis toward (dx, up, dz) with the engine and the fins, each in proportion to what it can do right now */
  private point(dx: number, dz: number, wx: number, wy: number, wz: number, T: number, rho: number, m: number, dt: number) {
    const n = this.nav, o = this.o, a = n.qw, b = n.qx, c = n.qy, d = n.qz, dy = Math.sqrt(1 - dx * dx - dz * dz);
    const e1x = 1 - 2 * (c * c + d * d), e1y = 2 * (b * c + a * d), e1z = 2 * (b * d - a * c), e3x = 2 * (b * d + a * c), e3y = 2 * (c * d - a * b), e3z = 1 - 2 * (b * b + c * c);
    const errX = dx * e3x + dy * e3y + dz * e3z, errZ = -(dx * e1x + dy * e1y + dz * e1z);
    const I = STAGE.across + STAGE.fuelAcross * Math.max(0, m - STAGE.dry), top = 14 * RAD;
    if (Math.abs(errX) < .04) this.ix = clamp(this.ix + .5 * errX * dt, -.03, .03);
    if (Math.abs(errZ) < .04) this.iz = clamp(this.iz + .5 * errZ * dt, -.03, .03);
    /* expected air moment, taken out in advance */
    const nx = wx * e1x + wy * e1y + wz * e1z, nz = wx * e3x + wy * e3y + wz * e3z, va = wx * n.ux + wy * n.uy + wz * n.uz, across = len(nx, nz), press = .5 * rho * va * va * AIR.fins;
    const k = -.5 * rho * ((AIR.front * L_FRONT + AIR.fins * L_FIN) * Math.abs(va) + AIR.side * L_SIDE * across);
    const mx = I * 2.6 * (clamp(1.2 * (errX + this.ix), -top, top) - n.wx) - k * nz, mz = I * 2.6 * (clamp(1.2 * (errZ + this.iz), -top, top) - n.wz) + k * nx;
    const fins = press * STAGE.fin * L_FIN, engine = T * STAGE.swivel * L_PIVOT, f = fins / (fins + engine + 1), g = 1 - f;
    this.byEngine = T > 0 ? g : 0;
    o.fx = press > 300 ? clamp(-f * mz / (L_FIN * press), -STAGE.fin, STAGE.fin) : 0; o.fz = press > 300 ? clamp(f * mx / (L_FIN * press), -STAGE.fin, STAGE.fin) : 0;
    o.gx = T > 1e5 ? clamp(g * mz / (L_PIVOT * T), -STAGE.swivel, STAGE.swivel) : 0; o.gz = T > 1e5 ? clamp(-g * mx / (L_PIVOT * T), -STAGE.swivel, STAGE.swivel) : 0;
    o.twist = clamp(-n.wy * 2 - n.qy * 1.2, -.2, .2);
  }
}

/* ------------------------------------------------------------------ the true world */

export type Fault = 'freezes' | 'jumps' | 'drifts';
export interface Setup { /* mean wind 10 m above the pad */ wind?: number; seed?: number }
export interface Note { t: number; now: string; why: string; tone: 'calm' | 'good' | 'warn' | 'bad' }
export interface Result { landed: boolean; inside: boolean; standing: boolean; down: number; side: number; tilt: number; off: number; fuel: number }

export const DT = 1 / 100;
const FEET = [45, 135, 225, 315].map(a => [STAGE.feet * Math.cos(a * RAD), -STAGE.cg, STAGE.feet * Math.sin(a * RAD)] as const);
const HULL = [0, 1, 2, 3].flatMap(i => [-STAGE.cg + 2, STAGE.length - STAGE.cg].map(y => [STAGE.radius * Math.cos(i * Math.PI / 2), y, STAGE.radius * Math.sin(i * Math.PI / 2)] as const));

/* before anything is lit: is the reported wind inside the limit? */
export const cleared = (wind: number) => wind <= WIND_LIMIT;

export class Flight {
  t = 0; px: number; py: number; pz: number; vx: number; vy: number; vz: number;
  qw = 1; qx = 0; qy = 0; qz = 0; wx = 0; wy = 0; wz = 0;
  fuel: number; thrust = 0; gx = 0; gz = 0; fx = 0; fz = 0; twist = 0; legs = 0;
  engine: 'off' | 'starting' | 'on' | 'cut' = 'off'; failStarts = 0; broken = false; destroyed = false; touched = false; done = false; decided = false; result: Result | null = null;
  altimeter = NaN; satellite = NaN; pilot: Pilot; notes: Note[] = []; readonly wind: number; faultAt = NaN;
  private rng: Rng; private n = 0; private timer = 0; private delay: number; private power: number; private drag: number; private grip: number; private windX: number; private windZ: number; private turn: number;
  private gust = [0, 0, 0]; private wind3 = [0, 0, 0]; private rho = 1; private dv = [0, 0, 0]; private da = [0, 0, 0]; private bias: number[]; private spin: number[]; private satOff = [0, 0, 0]; private scale: number;
  private fault: Fault | null = null; private faultBy = 0; private frozen = 0; private satFault = 0; private contact = false; private late = false; private still = 0;  private said = '';
  private sense: Sensed = { dv: [0, 0, 0], da: [0, 0, 0], sat: null, alt: NaN, pressure: 0, contact: false };

  constructor({ wind = 6, seed = 1 }: Setup = {}) {
    const r = this.rng = new Rng(seed), g = () => r.gauss(), dir = Math.PI + (r.next() - .5) * 60 * RAD, off = (6 * g()) * RAD;
    this.wind = wind;
    this.windX = wind * Math.cos(dir); this.windZ = wind * Math.sin(dir); this.turn = (.6 + .4 * r.next()) * (r.next() < .5 ? -1 : 1) * 15 * RAD;
    /* the forecast is measured at the pad: right within about a tenth, and it knows nothing about gusts */
    const known = 1 + .08 * g(), c = Math.cos(off) * known, s = Math.sin(off) * known, forecast = { x: this.windX * c - this.windZ * s, z: this.windX * s + this.windZ * c, turn: this.turn + 2 * RAD * g() }, aim = halfway(forecast);
    /* on the way to the empty ground behind the pad, with starting errors of about 25 m and 2.5 m/s in every direction */
    this.px = aim.x - 13 * 10.5 - 8 * forecast.x + 25 * g(); this.py = START_HEIGHT + STAGE.cg + 30 * g(); this.pz = aim.z - 8 * forecast.z + 25 * g();
    this.vx = 13 + 2.5 * g(); this.vy = -205 + 4 * g(); this.vz = 2.5 * g();
    /* the real machine is never quite the one in the data sheet */
    this.fuel = STAGE.fuel * (1 + .03 * g()); this.power = 1 + .015 * g(); this.drag = 1 + .06 * g(); this.delay = STAGE.delay + .06 * g(); this.grip = 1 + .06 * g();
    this.bias = [.03 * g(), .03 * g(), .03 * g()]; this.spin = [2e-4 * g(), 2e-4 * g(), 2e-4 * g()]; this.satOff = [.4 * g(), SAT.offset * g(), .4 * g()]; this.scale = 1 + .0015 * g();
    const nav = new Navigator(this.px + 3 * g(), this.py + 3 * g(), this.pz + 3 * g(), this.vx + .4 * g(), this.vy + .4 * g(), this.vz + .4 * g());
    /* start leaning into the airflow, and with a small error in the measured angle */
    const lean = (x: number, z: number, o: { qw: number; qx: number; qz: number }) => { o.qx = z / 2; o.qz = -x / 2; o.qw = Math.sqrt(1 - o.qx ** 2 - o.qz ** 2); };
    const x = -this.vx / this.vy, z = -this.vz / this.vy;
    lean(x + .01 * g(), z + .01 * g(), this); lean(2 * -this.qz + .002 * g(), 2 * this.qx + .002 * g(), nav);
    this.pilot = new Pilot(nav, forecast, STAGE.dry + STAGE.fuel);
    for (let i = 0; i < 3; i++) this.gust[i] = this.wind * .15 * g();
    this.say('Falling, engine off', 'Falling costs no fuel. The four fins near the top steer it through the air.', 'calm');
  }

  private get upY() { return 1 - 2 * (this.qx * this.qx + this.qz * this.qz); }
  get up(): [number, number, number] { return [2 * (this.qx * this.qy - this.qw * this.qz), 1 - 2 * (this.qx * this.qx + this.qz * this.qz), 2 * (this.qy * this.qz + this.qw * this.qx)]; }
  get tilt() { return Math.acos(clamp(this.up[1], -1, 1)) / RAD; }
  /* height of the feet above the ground, and the distance of the feet from the center of the pad */
  get height() { return this.py - STAGE.cg * this.upY; }
  get off() { const u = this.up; return Math.hypot(this.px - STAGE.cg * u[0], this.pz - STAGE.cg * u[2]); }
  get mass() { return STAGE.dry + Math.max(0, this.fuel); }
  /* wind at the stage right now */
  get airflow(): [number, number] { return [this.wind3[0]!, this.wind3[2]!]; }
  get altimeterOk() { return this.pilot.nav.altimeterOk; }

  say(now: string, why: string, tone: Note['tone']) { if (now !== this.said) { this.said = now; this.notes.push({ t: this.t, now, why, tone }); } }

  /* ---- what a visitor can break */
  failAltimeter(kind: Fault = 'jumps', by = 80) {
    if (this.fault || this.touched) return false;
    this.fault = kind; this.faultBy = by; this.frozen = this.altimeter; this.faultAt = this.t;
    return true;
  }
  failSatellite(by = 60) { this.satFault = by; }
  /* the next engine start will not work; twice means that the engine never runs */
  failStart() { if (this.engine === 'on' || this.failStarts > 1 || this.touched) return false; this.failStarts++; return true; }

  /* ---- one step of the world */
  step() {
    if (this.done) return;
    if (this.n % 2 === 0) this.computer();
    this.n++;
    /* near the ground the legs are stiff springs and need shorter steps */
    const low = this.touched || this.py - STAGE.cg * this.upY - STAGE.feet * Math.sqrt(Math.max(0, 1 - this.upY ** 2)) < 1, parts = low ? 3 : 1;
    for (let i = 0; i < parts && !this.destroyed; i++) this.move(DT / parts, low);
    this.t += DT;
    this.judge();
  }

  private computer() {
    const r = this.rng, dt = 2 * DT, s = this.sense, h = this.height, share = windShare(h), turn = this.turn * Math.min(h, 1500) / 1500, c = Math.cos(turn), k = Math.sin(turn), g = this.gust;
    /* gusts: smooth random wind with a length of 60 to 300 m, after Dryden */
    const speed = Math.max(12, Math.abs(this.vy)), tau = clamp(h, 60, 300) / speed, d = dt / tau, amp = this.wind * .15 * Math.sqrt(2 * d);
    for (let i = 0; i < 3; i++) g[i]! += -g[i]! * d + amp * (i === 1 ? .5 : 1) * r.gauss();
    this.wind3[0] = (this.windX * c - this.windZ * k) * share + g[0]!; this.wind3[1] = g[1]! * clamp(h / 100, 0, 1); this.wind3[2] = (this.windX * k + this.windZ * c) * share + g[2]!;
    this.rho = airDensity(h);
    /* motion sensors, every step */
    for (let i = 0; i < 3; i++) { s.dv[i] = this.dv[i]! + (this.bias[i]! + .05 * r.gauss()) * dt; s.da[i] = this.da[i]! + (this.spin[i]! + 6e-4 * r.gauss()) * dt; this.dv[i] = 0; this.da[i] = 0; }
    /* satellite position five times a second, radar altimeter twenty-five times a second */
    const tick = this.n / 2;
    s.sat = null;
    if (tick % 10 === 0) {
      const j = this.satFault;
      s.sat = { x: this.px + this.satOff[0]! + .4 * r.gauss() + j, y: this.py + this.satOff[1]! + .6 * r.gauss() + j, z: this.pz + this.satOff[2]! + .4 * r.gauss(), vx: this.vx + .05 * r.gauss(), vy: this.vy + .05 * r.gauss(), vz: this.vz + .05 * r.gauss() };
      this.satellite = s.sat.y - STAGE.cg;
    }
    s.alt = NaN;
    if (tick % 2 === 0) {
      const u = this.upY, range = h / Math.max(.3, u), dust = h < 25 && this.thrust > 0 ? .15 : 0;
      let a = range * this.scale + (.1 + .003 * range + dust) * r.gauss();
      if (this.fault === 'freezes') a = this.frozen; else if (this.fault === 'jumps') a += this.faultBy; else if (this.fault === 'drifts') a += this.faultBy * (this.t - this.faultAt);
      this.altimeter = s.alt = Math.max(0, a);
    }
    s.pressure = this.thrust / STAGE.thrust / this.power + .004 * r.gauss();
    s.contact = this.contact;
    const p = this.pilot, was = p.nav.altimeterOk;
    p.tick(s, dt);
    if (was && !p.nav.altimeterOk) p.nav.foundAfter = this.t - this.faultAt;
    /* orders become motion only as fast as the hardware allows */
    const o = p.o;
    if (o.start) { o.start = false; this.engine = 'starting'; this.timer = 0; }
    if (o.cut && this.engine === 'on') this.engine = 'cut';
    this.tell(was);
  }

  private move(dt: number, low: boolean) {
    const o = this.pilot.o, S = STAGE;
    /* engine */
    if (this.engine === 'starting') { this.timer += dt; if (this.timer > this.delay) { if (this.failStarts > 0) { this.failStarts--; this.engine = 'off'; } else this.engine = 'on'; } }
    const on = this.engine === 'on' && this.fuel > 0, want = on ? clamp(o.throttle, S.low, 1) * S.thrust * this.power : 0;
    this.thrust += clamp((want - this.thrust) / (on ? S.lag : .08), -9e6, S.throttleRate * S.thrust * (this.thrust < .4 * S.thrust ? 3 : 1)) * dt;
    if (this.thrust < 1) this.thrust = 0;
    this.fuel -= this.thrust * FLOW * dt;
    /* swivel, fins, legs */
    const sr = S.swivelRate * dt, fr = S.finRate * dt;
    this.gx += clamp(o.gx - this.gx, -sr, sr); this.gz += clamp(o.gz - this.gz, -sr, sr); this.fx += clamp(o.fx - this.fx, -fr, fr); this.fz += clamp(o.fz - this.fz, -fr, fr); this.twist += clamp(o.twist - this.twist, -fr, fr);
    if (o.legs) this.legs = Math.min(1, this.legs + dt / S.legs);

    const w = this.qw, x = this.qx, y = this.qy, z = this.qz, m = this.mass;
    const ax = 1 - 2 * (y * y + z * z), ay = 2 * (x * y + w * z), az = 2 * (x * z - w * y), ux = 2 * (x * y - w * z), uy = 1 - 2 * (x * x + z * z), uz = 2 * (y * z + w * x), cx = 2 * (x * z + w * y), cy = 2 * (y * z - w * x), cz = 1 - 2 * (x * x + y * y);
    /* air moving past the body, in the body frame */
    const rx = this.vx - this.wind3[0]!, ry = this.vy - this.wind3[1]!, rz = this.vz - this.wind3[2]!;
    const nx = rx * ax + ry * ay + rz * az, va = rx * ux + ry * uy + rz * uz, nz = rx * cx + ry * cy + rz * cz, half = .5 * this.rho, av = Math.abs(va);
    const k1 = half * AIR.front * this.grip * av, k2 = half * AIR.side * this.grip * Math.sqrt(nx * nx + nz * nz), k3 = half * AIR.fins * this.grip * av, kf = half * AIR.fins * va * va;
    const f1x = -k1 * nx, f1z = -k1 * nz, f2x = -k2 * nx, f2z = -k2 * nz, f3x = -k3 * (nx - this.wz * L_FIN) + kf * this.fx, f3z = -k3 * (nz + this.wx * L_FIN) + kf * this.fz;
    const T = this.thrust, tx = T * Math.sin(this.gx), tz = T * Math.sin(this.gz), ty = T * Math.cos(this.gx) * Math.cos(this.gz), shield = 1 - (1 - AIR.shield) * Math.min(1, T / (.3 * S.thrust));
    /* the running engine pushes the air away from the blunt end, which removes most of the drag */
    let Fx = f1x + f2x + f3x + tx, Fy = ty - half * AIR.drag * this.drag * shield * av * va, Fz = f1z + f2z + f3z + tz;
    let Mx = L_FRONT * f1z + L_SIDE * f2z + L_FIN * f3z - L_PIVOT * tz, Mz = -(L_FRONT * f1x + L_SIDE * f2x + L_FIN * f3x) + L_PIVOT * tx, My = kf * this.twist * .5 * S.radius - 4e4 * this.wy;
    /* legs and hull against the ground: springs, dampers, friction */
    this.contact = false;
    if (low) {
      const pts = this.legs > .95 && !this.broken ? 12 : 8;
      for (let i = 0; i < pts; i++) {
        const foot = i >= 8, p = foot ? FEET[i - 8]! : HULL[i]!, X = p[0], Y = p[1], Z = p[2], depth = -(this.py + ay * X + uy * Y + cy * Z);
        if (depth <= 0) continue;
        const bx = this.wy * Z - this.wz * Y, by = this.wz * X - this.wx * Z, bz = this.wx * Y - this.wy * X;
        const sx = this.vx + ax * bx + ux * by + cx * bz, sy = this.vy + ay * bx + uy * by + cy * bz, sz = this.vz + az * bx + uz * by + cz * bz;
        const N = Math.max(0, foot ? 4.2e5 * depth - 1.1e5 * sy : 2.5e6 * depth - 2.5e5 * sy), slip = Math.hypot(sx, sz), mu = -.6 * N / Math.max(slip, .06);
        this.contact = true;
        /* a leg gives way beyond its stroke of 0.9 m */
        if (foot && depth > .9 || !foot && !this.touched) { this.broken = true; if (Math.hypot(this.vx, this.vy, this.vz) > 9) { this.destroyed = true; } }
        const Gx = mu * sx, Gz = mu * sz, Bx = Gx * ax + N * ay + Gz * az, By = Gx * ux + N * uy + Gz * uz, Bz = Gx * cx + N * cy + Gz * cz;
        Fx += Bx; Fy += By; Fz += Bz;
        Mx += Y * Bz - Z * By; My += Z * Bx - X * Bz; Mz += X * By - Y * Bx;
      }
    }
    const fx = Fx / m, fy = Fy / m, fz = Fz / m, gx = fx * ax + fy * ux + fz * cx, gy = fx * ay + fy * uy + fz * cy - G, gz = fx * az + fy * uz + fz * cz;
    if (this.contact && !this.touched) this.touch();
    this.px += (this.vx + .5 * gx * dt) * dt; this.py += (this.vy + .5 * gy * dt) * dt; this.pz += (this.vz + .5 * gz * dt) * dt;
    this.vx += gx * dt; this.vy += gy * dt; this.vz += gz * dt;
    /* Euler's equations for a body that is symmetric about its long axis */
    const I = S.across + S.fuelAcross * Math.max(0, this.fuel), J = S.along, p = this.wx, q = this.wy, r = this.wz;
    this.wx += (Mx + (I - J) * q * r) / I * dt; this.wy += My / J * dt; this.wz += (Mz - (I - J) * p * q) / I * dt;
    const hx = (p + this.wx) * .25 * dt, hy = (q + this.wy) * .25 * dt, hz = (r + this.wz) * .25 * dt;
    this.qw = w - x * hx - y * hy - z * hz; this.qx = x + w * hx + y * hz - z * hy; this.qy = y + w * hy + z * hx - x * hz; this.qz = z + w * hz + x * hy - y * hx;
    const nn = 1 / Math.sqrt(this.qw * this.qw + this.qx * this.qx + this.qy * this.qy + this.qz * this.qz);
    this.qw *= nn; this.qx *= nn; this.qy *= nn; this.qz *= nn;
    /* what the motion sensors feel */
    this.dv[0]! += fx * dt; this.dv[1]! += fy * dt; this.dv[2]! += fz * dt; this.da[0]! += 2 * hx; this.da[1]! += 2 * hy; this.da[2]! += 2 * hz;
  }

  /* the four figures that decide, taken at the first touch */
  private touch() {
    this.touched = true;
    const down = -this.vy, side = Math.hypot(this.vx, this.vz), tilt = this.tilt, off = this.off;
    this.result = { landed: false, inside: down <= LIMITS.down && side <= LIMITS.side && tilt <= LIMITS.tilt && off <= LIMITS.off, standing: false, down, side, tilt, off, fuel: Math.max(0, this.fuel) };
  }
  private judge() {
    const r = this.result;
    if (!r) return;
    this.still += DT;
    if (this.tilt > 25) this.broken = true;
    if (this.broken) this.engine = 'cut';
    if (this.destroyed) this.thrust = 0;
    const moving = Math.hypot(this.vx, this.vy, this.vz) + 10 * Math.hypot(this.wx, this.wy, this.wz), steady = this.still > 1.6 && moving < .5 && this.tilt < 8;
    if (!this.decided && (this.broken || steady || this.still > 14)) {
      this.decided = true;
      r.standing = !this.broken && this.tilt < 8;
      r.landed = r.inside && r.standing;
      if (r.landed) this.say('Landed', `It touched the ground at ${r.down.toFixed(1)} meters per second, ${r.off.toFixed(1)} meters from the center.`, 'good');
      else if (r.standing) this.say(r.off > PAD ? 'It missed the pad' : 'It stands, but this is not a success', r.off > PAD ? `It came down ${Math.round(r.off)} meters from the center. The wind was stronger than its corrections.` : 'At least one figure was outside its limit at the touch.', 'warn');
      else if (this.pilot.dead) this.say('Lost, but the pad is safe', `Without an engine it came down ${Math.round(r.off)} meters from the center, on the empty ground it had aimed at.`, 'bad');
      else this.say('Lost', r.down > 9 ? `It hit the ground at ${Math.round(r.down)} meters per second.` : r.off > PAD ? `The wind carried it ${Math.round(r.off)} meters from the center, and it fell over.` : 'It touched the ground outside its limits and fell over.', 'bad');
    }
    if (this.decided && (this.destroyed || moving < .5 || this.still > 14)) this.done = true;
  }

  /* what it is doing, in plain words */
  private tell(altimeterWas: boolean) {
    const p = this.pilot, since = this.t - (this.notes.at(-1)?.t ?? 0), warned = this.notes.at(-1)!.tone === 'warn' && since < 2.6;
    if (this.touched) return;
    if (altimeterWas && !p.nav.altimeterOk) return this.say(`The two height readings disagree by ${Math.max(1, Math.round(Math.abs(this.altimeter - this.height)))} meters`, 'It trusts the one that agrees with the motion sensors. The altimeter is ignored from now on.', 'warn');
    if (p.dead) return this.say('The engine does not start', 'Both igniters were tried. It keeps aiming at the empty ground beside the pad.', 'bad');
    if (p.tries === 2 && !p.proven) return this.say('The engine did not start', 'It fires the second igniter. Less height is left now, so it must brake harder.', 'warn');
    if (p.late && !this.late) { this.late = true; return this.say('Too late to stop in time', 'Full power is not enough for the height that is left.', 'bad'); }
    if (warned || this.late) return;
    if (p.phase === 'final' && since > 1.6 && Math.hypot(p.nav.x.x, p.nav.z.x) > 14) return this.say('The wind is too strong', 'It leans as far as it safely can, and still drifts away from the pad.', 'warn');
    if (p.phase === 'fall' && this.t > 3.4) this.say('Aiming beside the pad, not at it', 'If the engine never starts, it comes down on empty ground.', 'calm');
    else if (p.phase === 'start') this.say('Engine start', 'It waited for the last safe moment. An earlier start would only waste fuel.', 'calm');
    else if (p.phase === 'brake' && !p.o.legs) this.say('Braking, and moving over to the pad', 'The engine runs, so now it aims at the pad. It plans the rest of the flight again ten times a second.', 'calm');
    else if (p.phase === 'brake') this.say('Legs out', 'They stay folded until the end, because open legs catch the wind.', 'calm');
    else if (p.phase === 'final' && since > 1.6) this.say('The last meters', 'Even at its lowest power the engine is stronger than the weight. It cannot hover, so the speed must reach zero at the ground.', 'calm');
  }

  /* fly to the end, for tests and measurements */
  finish(each?: (f: Flight) => void) { while (!this.done && this.t < 90) { each?.(this); this.step(); } return this.result; }
}
