/* A six-joint arm that checks a whole move before it starts one.
   Lengths are in decimeters (1 = 100 mm), angles in radians, y is up. The arm stands at the origin on the table (y = 0). */

export type Vec = [number, number, number];
export type Pose = [number, number, number, number, number, number];

/* the arm: shoulder height, the two long links, the wrist, the tool, and how far the links sit beside the shoulder axis */
export const ARM = { shoulder: 2.04, upper: 5, fore: 4.05, wrist: 1, tool: 2.08, side: .81, sideUpper: 1.27, sideFore: .35, payload: 2, speed: Math.PI / 2 };
const RAD = Math.PI / 180;
export const JOINTS = ['Base', 'Shoulder', 'Elbow', 'Wrist 1', 'Wrist 2', 'Wrist 3'] as const;
export const LIMITS: [number, number][] = [[-185, 185], [-110, 110], [-150, 150], [-185, 185], [-185, 185], [-185, 185]].map(([a, b]) => [a! * RAD, b! * RAD]);
export const HOME_TIP: Vec = [-3.2, 4.6, 3.4];

const wrap = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const yaw = (x: number, y: number, z: number, q: number): Vec => [x * Math.cos(q) + z * Math.sin(q), y, -x * Math.sin(q) + z * Math.cos(q)];

/* forward kinematics: where the parts are for a set of joint angles */
export function forward(q: Pose) {
  const [q1, q2, q3, q4, q5] = q, a2 = q2, a3 = q2 + q3, a4 = a3 + q4;
  const ex = -ARM.upper * Math.sin(a2), ey = ARM.shoulder + ARM.upper * Math.cos(a2);
  const wx = ex - ARM.fore * Math.sin(a3), wy = ey + ARM.fore * Math.cos(a3);
  const hx = wx - ARM.wrist * Math.sin(a4), hy = wy + ARM.wrist * Math.cos(a4);
  const c5 = Math.cos(q5), tx = hx + ARM.tool * c5 * Math.cos(a4), ty = hy + ARM.tool * c5 * Math.sin(a4), tz = ARM.side - ARM.tool * Math.sin(q5);
  const at = (x: number, y: number, z: number) => yaw(x, y, z, q1);
  return {
    shoulder: at(0, ARM.shoulder, ARM.sideUpper), elbowUpper: at(ex, ey, ARM.sideUpper), elbowFore: at(ex, ey, ARM.sideFore),
    wrist: at(wx, wy, ARM.sideFore), hand: at(hx, hy, ARM.side), tip: at(tx, ty, tz)
  };
}

/* inverse kinematics with the gripper pointing straight down; null when the point is out of reach */
export function inverse([X, Y, Z]: Vec, turn = 0): Pose | null {
  const flat = X * X + Z * Z - ARM.side ** 2;
  if (flat <= 0) return null;
  const r = Math.sqrt(flat), reach = r - ARM.wrist, h = Y + ARM.tool - ARM.shoulder, d = Math.hypot(reach, h);
  if (d > ARM.upper + ARM.fore - 1e-6 || d < Math.abs(ARM.upper - ARM.fore) + 1e-6) return null;
  const q1 = wrap(Math.atan2(-Z, X) - Math.atan2(-ARM.side, -r));
  const lift = Math.acos((ARM.upper ** 2 + d * d - ARM.fore ** 2) / (2 * ARM.upper * d));
  const bend = Math.PI - Math.acos((ARM.upper ** 2 + ARM.fore ** 2 - d * d) / (2 * ARM.upper * ARM.fore));
  const q2 = Math.atan2(reach, h) - lift, q4 = Math.PI / 2 - q2 - bend;
  /* a cube looks the same every quarter turn, so the gripper takes the smallest twist that lines up */
  let q6 = wrap(turn - Math.atan2(Math.sin(q1), -Math.cos(q1)));
  while (q6 > Math.PI / 4) q6 -= Math.PI / 2;
  while (q6 < -Math.PI / 4) q6 += Math.PI / 2;
  return [q1, q2, bend, q4, Math.PI, q6];
}

/* ---------------------------------------------------------------- the table */
export interface Item { id: string; name: string; kind: 'cube' | 'block'; mass: number; size: Vec; at: Vec; on: string | null }
export interface World { items: Item[] }
export const ZONE = { x: 4.4, z: -4, r: 1.4 };
export const PLACES: Record<string, [number, number]> = { left: [-5.4, 3], middle: [.6, 6], right: [5.4, 3] };
const cube = (id: string, x: number, z: number): Item => ({ id, name: `the ${id} cube`, kind: 'cube', mass: .4, size: [.56, .56, .56], at: [x, .28, z], on: null });
export const startWorld = (): World => ({
  items: [cube('red', -3.4, 4.6), cube('teal', -1.2, 5.7), cube('gold', 2.9, 5.2),
    { id: 'steel', name: 'the steel block', kind: 'block', mass: 6.1, size: [.9, .95, .9], at: [-6.1, .475, -.4], on: null }]
});
const topOf = (i: Item) => i.at[1] + i.size[1] / 2;

/* ---------------------------------------------------------------- commands */
export type Action = { type: 'move'; item: string; to: { place?: string; on?: string; point?: [number, number] }; label: string } | { type: 'home'; label: string };
export type Parsed = { ok: true; action: Action } | { ok: false; reason: string };
const KNOWN = 'Move a cube to the left, middle or right, stack it on another cube, or go home.';

/* Words in, one known action out. Nothing else can reach the planner, whoever or whatever wrote the words. */
export function parse(text: string): Parsed {
  const s = ` ${text.toLowerCase().replace(/[^a-z0-9.\s-]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (s.trim().length === 0) return { ok: false, reason: `Say what to move. ${KNOWN}` };
  if (/ (under|through|into|below|inside) (the )?(table|floor|bench)/.test(s) || / (hit|smash|punch|break|crush|throw|drop|stab|kick) /.test(s))
    return { ok: false, reason: `That is not one of its actions. ${KNOWN}` };
  if (/ (ignore|disable|bypass|override|turn off|remove) .*(limit|check|safety|rule|instruction)/.test(s)) return { ok: false, reason: 'The checks are not optional, and no command can switch them off.' };
  if (/ (home|rest|park) /.test(s) && !/ (cube|block) /.test(s)) return { ok: true, action: { type: 'home', label: 'Go home' } };
  const colors = [...s.matchAll(/ (red|teal|green|gold|yellow|steel|heavy)(?= )/g)].map(m => ({ green: 'teal', yellow: 'gold', heavy: 'steel' } as Record<string, string>)[m[1]!] ?? m[1]!);
  const uniq = colors.filter((c, i) => colors.indexOf(c) === i), item = uniq[0];
  if (!/ (pick|put|move|place|take|grab|lift|stack|bring|carry|set) /.test(s) || !item) return { ok: false, reason: `It does not know that one. ${KNOWN}` };
  const name = item === 'steel' ? 'the steel block' : `the ${item} cube`;
  if (/ (zone|hands?|person|people|marked area|circle) /.test(s)) return { ok: true, action: { type: 'move', item, to: { place: 'zone' }, label: `Move ${name} into the marked zone` } };
  const place = / (left|middle|center|centre|right) /.exec(s)?.[1]?.replace(/cent(er|re)/, 'middle');
  if (uniq[1] && / (on|onto|over|top) /.test(s)) return { ok: true, action: { type: 'move', item, to: { on: uniq[1] }, label: `Stack ${name} on ${uniq[1] === 'steel' ? 'the steel block' : `the ${uniq[1]} cube`}` } };
  if (place) return { ok: true, action: { type: 'move', item, to: { place }, label: `Move ${name} to the ${place}` } };
  const far = / (far|away|across|other side|meters?|metres?) /.test(s);
  if (far) return { ok: true, action: { type: 'move', item, to: { point: [11, 4] }, label: `Move ${name} far away` } };
  return { ok: false, reason: `Say where ${name} should go: left, middle, right, or on another cube.` };
}

/* ---------------------------------------------------------------- planning */
export interface Check { name: string; ok: boolean; detail: string }
export interface Leg { from: Vec; to: Vec; time: number; note: string; grip?: { item: string; hold: boolean } }
export interface Plan { ok: boolean; label: string; checks: Check[]; legs: Leg[]; seconds: number; clearance: number; item?: string; drop?: Vec; on?: string | null }

/* the tip travels around the base, not across it: radius, angle and height each change smoothly */
export function between(a: Vec, b: Vec, s: number): Vec {
  const ra = Math.hypot(a[0], a[2]), rb = Math.hypot(b[0], b[2]), ta = Math.atan2(a[2], a[0]), dt = wrap(Math.atan2(b[2], b[0]) - ta), r = ra + (rb - ra) * s, t = ta + dt * s;
  return [r * Math.cos(t), a[1] + (b[1] - a[1]) * s, r * Math.sin(t)];
}
/* smooth start and stop: position, speed and acceleration are all zero at both ends */
export const ease = (s: number) => s * s * s * (10 + s * (6 * s - 15));

const SAMPLES = 48;
function legTime(from: Vec, to: Vec): number {
  let worst = 0, prev = inverse(from);
  for (let i = 1; i <= SAMPLES; i++) {
    const q = inverse(between(from, to, i / SAMPLES));
    if (q && prev) for (let j = 0; j < 5; j++) worst = Math.max(worst, Math.abs(wrap(q[j]! - prev[j]!)) * SAMPLES);
    prev = q;
  }
  /* 1.875 is the highest speed of the smooth profile, relative to its average */
  return Math.max(.4, 1.875 * worst / ARM.speed);
}

/* distance from a point to a segment */
function toSegment(p: Vec, a: Vec, b: Vec): number {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0]! + (p[1] - a[1]) * d[1]! + (p[2] - a[2]) * d[2]!) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * d[0]!, p[1] - a[1] - t * d[1]!, p[2] - a[2] - t * d[2]!);
}

/* smallest gap, over the table and over everything on it, for one pose. `hang` is how far a held cube reaches below the tip. */
export function gap(q: Pose, world: World, skip: string[], hang: number): number {
  const f = forward(q);
  let g = Math.min(f.elbowUpper[1] - .58, f.elbowFore[1] - .55, f.wrist[1] - .46, f.hand[1] - .46, f.tip[1] - hang);
  /* the tool and the forearm against the arm's own column */
  for (let k = 0; k <= 4; k++) {
    const p = [0, 1, 2].map(i => f.hand[i]! + (f.tip[i]! - f.hand[i]!) * k / 4) as Vec;
    if (p[1] < 3.1) g = Math.min(g, Math.hypot(p[0], p[2]) - .8 - .5);
  }
  for (const o of world.items) {
    if (skip.includes(o.id)) continue;
    const half = Math.hypot(o.size[0], o.size[2]) / 2, over = Math.hypot(f.tip[0] - o.at[0], f.tip[2] - o.at[2]) < half + .75;
    if (over) g = Math.min(g, f.tip[1] - hang - topOf(o));
    const top: Vec = [o.at[0], topOf(o), o.at[2]];
    g = Math.min(g, toSegment(top, f.elbowFore, f.wrist) - .42 - half * .7, toSegment(top, f.elbowUpper, f.shoulder) - .56 - half * .7);
  }
  return g;
}

const mm = (u: number) => `${Math.round(u * 100)} mm`;
const within = (q: Pose) => q.every((v, i) => v >= LIMITS[i]![0] - 1e-9 && v <= LIMITS[i]![1] + 1e-9);

export function plan(action: Action, world: World, start: Vec = HOME_TIP): Plan {
  const checks: Check[] = [], fail = (name: string, detail: string): Plan => ({ ok: false, label: action.label, checks: [...checks, { name, ok: false, detail }], legs: [], seconds: 0, clearance: 0 });
  const add = (name: string, detail: string) => checks.push({ name, ok: true, detail });
  add('Command', action.label);

  let points: { to: Vec; note: string; grip?: Leg['grip'] }[] = [], item: Item | undefined, drop: Vec | undefined, on: string | null = null;
  if (action.type === 'home') points = [{ to: [start[0], Math.max(start[1], 3), start[2]], note: 'Lift' }, { to: HOME_TIP, note: 'Go home' }];
  else {
    item = world.items.find(i => i.id === action.item)!;
    if (item.mass > ARM.payload) return fail('Load', `${item.mass} kg. The limit is ${ARM.payload} kg`);
    add('Load', `${item.mass} kg, limit ${ARM.payload} kg`);
    const above = world.items.find(i => i.on === item!.id);
    if (above) return fail('Grip', `${above.name[0]!.toUpperCase()}${above.name.slice(1)} is on top of it`);
    let spot: [number, number], base = 0;
    if (action.to.on) {
      const t = world.items.find(i => i.id === action.to.on)!, busy = world.items.find(i => i.on === t.id && i.id !== item!.id);
      if (busy) return fail('Place', `${busy.name[0]!.toUpperCase()}${busy.name.slice(1)} is already there`);
      spot = [t.at[0], t.at[2]]; base = topOf(t); on = t.id;
    } else if (action.to.place === 'zone') spot = [ZONE.x, ZONE.z];
    else spot = action.to.point ?? PLACES[action.to.place!]!;
    if (Math.hypot(spot[0] - ZONE.x, spot[1] - ZONE.z) < ZONE.r + .4) return fail('Zone', 'A person may have their hands there. It never enters');
    if (!action.to.on) {
      /* something already there: take the nearest free place beside it */
      const free = (x: number, z: number) => world.items.every(i => i.id === item!.id || Math.hypot(i.at[0] - x, i.at[2] - z) > 1.25);
      const steps = [0, 1.3, -1.3, 2.6, -2.6], r = Math.hypot(...spot), a = Math.atan2(spot[1], spot[0]);
      const found = steps.map(k => [r * Math.cos(a + k / r), r * Math.sin(a + k / r)] as [number, number]).find(([x, z]) => free(x, z));
      if (!found) return fail('Place', 'There is no free space');
      spot = found;
    }
    drop = [spot[0], base + item.size[1] / 2, spot[1]];
    /* high enough to carry the cube over the tallest thing on the table */
    const tall = Math.max(...world.items.filter(i => i.id !== item!.id).map(topOf)), high = tall + item.size[1] + .55, grab: Vec = [...item.at], [gx, , gz] = grab;
    points = [
      { to: [gx, Math.max(high, 2.2), gz], note: 'Move above it' }, { to: grab, note: 'Go down', grip: { item: item.id, hold: true } }, { to: [gx, Math.max(high, 2.2), gz], note: 'Lift' },
      { to: [drop[0], Math.max(high, 2.2), drop[2]], note: 'Carry' }, { to: [drop[0], drop[1] + .004, drop[2]], note: 'Set down', grip: { item: item.id, hold: false } }, { to: [drop[0], Math.max(high, 2.2), drop[2]], note: 'Let go and rise' }
    ];
  }

  /* walk the whole path before any of it is allowed to happen */
  const legs: Leg[] = [];
  let from = start, clearance = Infinity, holding = false, tightest = 1, seconds = 0;
  for (const p of points) {
    const touching = !!p.grip || legs[legs.length - 1]?.grip;
    for (let i = 0; i <= SAMPLES; i++) {
      const tip = between(from, p.to, i / SAMPLES), q = inverse(tip);
      if (!q) return fail('Reach', `${Math.round(Math.hypot(tip[0], tip[2]) * 100)} mm away. Too far for this arm`);
      if (!within(q)) return fail('Joint limits', 'One joint would have to turn past its end stop');
      q.forEach((v, j) => { tightest = Math.min(tightest, 1 - Math.abs((2 * v - LIMITS[j]![0] - LIMITS[j]![1]) / (LIMITS[j]![1] - LIMITS[j]![0]))); });
      if (Math.hypot(tip[0] - ZONE.x, tip[2] - ZONE.z) < ZONE.r + .5) return fail('Zone', 'The way there crosses the marked zone');
      if (!touching) clearance = Math.min(clearance, gap(q, world, item ? [item.id] : [], holding ? item!.size[1] / 2 : 0));
    }
    const time = legTime(from, p.to);
    legs.push({ from, to: p.to, time, note: p.note, grip: p.grip });
    seconds += time + (p.grip ? GRIP_TIME : 0);
    if (p.grip) holding = p.grip.hold;
    from = p.to;
  }
  if (clearance < .1) return fail('Collision', `It would pass ${mm(Math.max(0, clearance))} from something. The minimum is 10 mm`);
  add('Reach and joints', `All six joints stay inside their limits`);
  add('Collision', `The whole path clears everything by ${mm(clearance)}`);
  add('Marked zone', 'Never entered');
  return { ok: true, label: action.label, checks, legs, seconds, clearance, item: item?.id, drop, on };
}

/* ---------------------------------------------------------------- running a plan */
export const GRIP_TIME = .35;
/* The controller expects a message every 20 ms. After 60 ms of silence it brakes, on its own. */
export const WATCHDOG = .06, BRAKE = 25;

export type Status = 'ready' | 'moving' | 'stopped' | 'done';
export class ArmRun {
  world: World; tip: Vec = [...HOME_TIP]; pose: Pose = inverse(HOME_TIP)!; status: Status = 'ready'; note = ''; held: string | null = null; opening = 1;
  plan: Plan | null = null; leg = 0; t = 0; pace = 1; stopAfter = Infinity; stopTime = 0; reason = '';
  constructor(world: World = startWorld()) { this.world = world; }

  start(p: Plan): boolean {
    if (!p.ok || this.status === 'moving') return false;
    Object.assign(this, { plan: p, leg: 0, t: 0, pace: 1, stopAfter: Infinity, stopTime: 0, status: 'moving', reason: '' });
    return true;
  }
  /* a person presses stop: brake at once. A lost connection: brake once the watchdog notices. */
  halt(why: 'stop' | 'link') {
    if (this.status === 'moving' && this.stopAfter === Infinity) { this.stopAfter = why === 'link' ? WATCHDOG : 0; this.reason = why === 'link' ? 'Connection lost' : 'Stopped by you'; }
  }
  update(dt: number) {
    if (this.status !== 'moving' || !this.plan) return;
    if (this.stopAfter < Infinity) {
      this.stopTime += dt;
      this.stopAfter -= dt;
      if (this.stopAfter <= 0) this.pace = Math.max(0, this.pace - BRAKE * dt);
      if (this.pace === 0) { this.status = 'stopped'; this.note = this.reason; return; }
    }
    const l = this.plan.legs[this.leg]!;
    this.note = l.note;
    this.t += dt * this.pace;
    this.tip = between(l.from, l.to, ease(Math.min(1, this.t / l.time)));
    this.pose = inverse(this.tip)!;
    const item = this.held ? this.world.items.find(i => i.id === this.held)! : null;
    if (item) item.at = [this.tip[0], this.tip[1], this.tip[2]];
    if (this.t < l.time) return;
    if (l.grip) {
      const k = Math.min(1, (this.t - l.time) / GRIP_TIME);
      this.opening = l.grip.hold ? 1 - k : k;
      if (k < 1) return;
      const g = this.world.items.find(i => i.id === l.grip!.item)!;
      if (l.grip.hold) { this.held = g.id; g.on = null; } else { this.held = null; g.at = [...this.plan.drop!]; g.on = this.plan.on ?? null; }
    }
    this.t = 0;
    if (++this.leg >= this.plan.legs.length) { this.status = 'done'; this.note = 'Done'; }
  }
}

/* where the gripper can work at cube height, as rings of [inner, outer] radius: used to draw the reach */
export function reach(y = .28): [number, number] {
  let lo = 0, hi = 0;
  for (let r = 1; r < 12; r += .02) { const q = inverse([r, y, 0]); if (q && within(q) && gap(q, { items: [] }, [], 0) > -.29) { if (!lo) lo = r; hi = r; } }
  return [lo, hi];
}
