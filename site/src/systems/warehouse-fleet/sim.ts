/* A warehouse floor with a fleet of robots that bring shelves to people. No DOM, no clock, no chance: the same calls give the same day.

   How another program drives it (an agent that plans a day, for example):

     const fleet = createFleet({ robots: 24, seed: 7 });
     fleet.addOrders([{ item: 12, due: 30 }, { item: 40, due: 45, station: 2 }]);   // due in minutes from the start of the day
     fleet.setZones({ west: 6, middle: 10, east: 6 });                              // the rest of the fleet serves every zone
     fleet.at(20, f => f.closeAisle(1));                                            // aisles are numbered from 0; closed once it is empty
     fleet.at(35, f => f.openAisle(1));
     fleet.at(40, f => f.charge(4));                                                // send the 4 lowest batteries to their chargers
     fleet.run(60);                                                                 // minutes
     fleet.results();                                                               // orders done, on time, late, per hour, and so on

   Every call is safe at any moment: it only changes what is wanted. The planner decides how the robots get there. */
import { AISLES, AISLE_FROM, AISLE_TO, CELLS, CROSSING, D, DOCK, DOCKS, FLOOR, KIND, PLACES, PLACE_CELLS, SLOT, SLOTS, STATIONS, W, ZONES, aisleCells, crossingCells, xOf, zOf, zoneOf, type Zone } from './floor.ts';
import { BODY, DRIVES, HARD_BRAKE, LIFT, along, runTime, speedAt } from './motion.ts';
import { Bookings, FloorMap, search, stopRoute, type Booking, type Route, type Run, type Seg, type Start } from './planner.ts';

export type Phase = 'parked' | 'idle' | 'toShelf' | 'lifting' | 'toStation' | 'atStation' | 'returning' | 'lowering' | 'toDock' | 'broken' | 'lost';
export interface Order { id: number; item: number; created: number; due: number; station: number | null; robot: number; shelf: number; done: number; /* the robot that broke down with it, or -1 */ from: number; told?: boolean }
export interface Shelf { id: number; items: number[]; /* the place it stands in, or -1 while a robot carries it */ slot: number }
interface Creep { kind: 'creep'; t0: number; t1: number; from: [number, number, number]; to: [number, number, number] }
export interface Robot {
  id: number; on: boolean; zone: Zone | null; phase: Phase; battery: number; order: number; shelf: number;
  /* where it stands, or will stand when its route is finished */ cell: number; axis: number;
  segs: (Seg | Creep)[]; book: Booking[]; goal: number; next: number; since: number; tries: number; held: boolean; wantCharge: number;
  lift: [number, number, number, number]; stuck: null | { run: Run | null; t0: number; s0: number; v: number; s1: number; pose: [number, number, number] };
  after: Phase; meters: number; work: [number, number]; /* time of the last forced change of route */ rerouted: number;
  /* how many routes led around it since it broke down (only counted with the option `explain`) */ around: number;
}
export interface Pose { x: number; z: number; yaw: number; lift: number; speed: number; loaded: boolean }
export type Stage = 'open' | 'clearing' | 'entering' | 'inside' | 'leaving' | 'crossing';
export interface Aisle { stage: Stage; next: number; wantOpen: boolean; /* asked for again while the person was still leaving */ again: boolean; person: { z0: number; z1: number; t0: number; t1: number } | null }
interface Station { queue: number[]; robot: number; until: number; from: number; picked: number }
export type FleetEvent = { t: number } & (
  { type: 'broken'; robot: number; changed: number; order: number; waits: boolean } | { type: 'handover'; robot: number; from: number; order: number } | { type: 'repaired'; robot: number } |
  { type: 'lost'; robot: number; changed: number } | { type: 'back'; robot: number } |
  { type: 'closing'; aisle: number; inside: number; changed: number } | { type: 'closed'; aisle: number } | { type: 'opening'; aisle: number } | { type: 'open'; aisle: number } |
  { type: 'fleet'; robots: number; before: number });
export interface NewOrder { item: number; /* minutes from the start */ due?: number; station?: number }
export interface Options { robots?: number; seed?: number; /* keep this many orders waiting at all times; 0 for none */ stream?: number; /* batteries at the start, in percent */ battery?: [number, number]; /* plan a second time without the broken robots, to know who had to drive around them */ explain?: boolean }
export interface Results {
  minutes: number; ordered: number; done: number; open: number; onTime: number; late: number; perHour: number; meanMinutes: number;
  byStation: number[]; kilometers: number; /* share of the time in service that robots drove with a shelf, without one, stood, or charged */ time: { loaded: number; empty: number; waiting: number; charging: number };
  battery: { lowest: number; mean: number }; broken: number[]; handedOver: number; closedAisles: number[];
}

export const MAX_ROBOTS = DOCKS.length, ITEMS = 120, SPARE = 14, PEOPLE_SPEED = 1.1;
const LOW = 25, FULL = 90, CHARGE = 4 / 60, DRAIN: Partial<Record<Phase, number>> = { toShelf: 30 / 3600, toStation: 42 / 3600, returning: 42 / 3600, toDock: 30 / 3600 }, REST = 4 / 3600;
const PLACES_OF = Array.from({ length: STATIONS }, (_, s) => PLACE_CELLS.slice(s * PLACES, s * PLACES + PLACES)), stationOf = (c: number) => Math.floor(PLACE_CELLS.indexOf(c) / PLACES);
const PLACE_KIND = 4, moving = (p: Phase) => p === 'toShelf' || p === 'toStation' || p === 'returning' || p === 'toDock';
/* all places for a shelf, nearest first, seen from one cell */
const AROUND = new Map<number, number[]>();
function around(from: number): number[] {
  let list = AROUND.get(from);
  if (!list) { const far = (c: number) => Math.abs(xOf(c) - xOf(from)) + Math.abs(zOf(c) - zOf(from)) * 1.01; AROUND.set(from, list = [...SLOTS].sort((a, b) => far(a) - far(b) || a - b)); }
  return list;
}
/* the cell a robot uses to leave a place for a shelf, a dock or a station */
const EXIT = new Int16Array(CELLS).fill(-1);
for (let c = 0; c < CELLS; c++) if (KIND[c] === SLOT || (KIND[c] === DOCK && zOf(c))) EXIT[c] = KIND[c - 1] === FLOOR ? c - 1 : c + 1; else if (KIND[c] === DOCK) EXIT[c] = c + W; else if (KIND[c] === PLACE_KIND) EXIT[c] = c - W;

export class Fleet {
  now = 0; robots: Robot[] = []; shelves: Shelf[] = []; orders: Order[] = []; queue: number[] = []; aisles: Aisle[] = AISLES.map(() => ({ stage: 'open', next: Infinity, wantOpen: false, again: false, person: null }));
  stations: Station[] = Array.from({ length: STATIONS }, () => ({ queue: [], robot: -1, until: Infinity, from: 0, picked: 0 }));
  events: FleetEvent[] = []; explain: boolean; stream: number; done = 0; plans = 0; searched = 0;
  private table = new Bookings(); private map = new FloorMap(); private at_: { t: number; run: (f: Fleet) => void }[] = [];
  private claim = new Int16Array(CELLS).fill(-1); private shelfAt = new Int16Array(CELLS).fill(-1); private blocked = new Uint8Array(CELLS); private byItem: number[][] = Array.from({ length: ITEMS }, () => []);
  private seed: number; private clock = { loaded: 0, empty: 0, waiting: 0, charging: 0 };

  constructor(o: Options = {}) {
    this.seed = (o.seed ?? 1) * 7919 + 1;
    this.stream = o.stream ?? 0; this.explain = o.explain ?? false;
    /* shelves in every place except a few, which stay free so that a shelf can come back somewhere else */
    const slots = [...SLOTS];
    for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [slots[i], slots[j]] = [slots[j]!, slots[i]!]; }
    slots.slice(SPARE).sort((a, b) => a - b).forEach((slot, id) => { this.shelves.push({ id, slot, items: [] }); this.shelfAt[slot] = id; });
    /* every item is on several shelves, so no shelf is the only one */
    for (let k = 0, i = 0; i < this.shelves.length * 4; i++) {
      const s = this.shelves[(i * 53 + k) % this.shelves.length]!, item = i % ITEMS;
      if (s.items.includes(item)) { k++; continue; }
      s.items.push(item); this.byItem[item]!.push(s.id);
    }
    const [lo, hi] = o.battery ?? [45, 100], n = o.robots ?? 24;
    DOCKS.forEach((c, id) => {
      const axis = zOf(c) === 0 ? 1 : 0;
      this.robots.push({ id, on: id < n, zone: null, phase: 'parked', battery: lo + (hi - lo) * this.random(), order: -1, shelf: -1, cell: c, axis, segs: [], book: [], goal: c, next: id < n ? id * .35 : Infinity, since: 0, tries: 0, held: false, wantCharge: 0, lift: [0, 0, 0, 0], stuck: null, after: 'idle', meters: 0, work: [0, 0], rerouted: -Infinity, around: 0 });
      this.claim[c] = id;
      this.hold(this.robots[id]!, { segs: [], book: [{ cell: c, from: 0, to: Infinity }], end: 0, goal: c, axis, searched: 0 });
    });
    this.topUp();
  }

  /* ---------------------------------------------------------------- what a program or a person can ask for */
  addOrders(list: NewOrder[]): number[] {
    return list.map(o => {
      if (!(o.item >= 0 && o.item < ITEMS)) throw new Error(`There is no item ${o.item}. Items are numbered from 0 to ${ITEMS - 1}.`);
      if (o.station !== undefined && !(o.station >= 0 && o.station < STATIONS)) throw new Error(`There is no station ${o.station}. Stations are numbered from 0 to ${STATIONS - 1}.`);
      const id = this.orders.length;
      this.orders.push({ id, item: Math.floor(o.item), created: this.now, due: o.due === undefined ? Infinity : o.due * 60, station: o.station ?? null, robot: -1, shelf: -1, done: -1, from: -1 });
      this.enqueue(id);
      return id;
    });
  }
  /* the aisle is emptied first; the person walks in when nothing is left inside */
  closeAisle(i: number) {
    const a = this.aisle(i);
    if (a.stage === 'leaving' || a.stage === 'crossing') { a.again = true; return; }
    a.wantOpen = false;
    if (a.stage !== 'open') return;
    a.stage = 'clearing'; a.next = this.now + .1;
    const cells = new Set([...aisleCells(i), ...crossingCells(i)]), inside = this.robots.filter(r => r.phase !== 'broken' && r.book.some(b => cells.has(b.cell) && b.from <= this.now && b.to > this.now)).length;
    this.events.push({ t: this.now, type: 'closing', aisle: i, inside, changed: this.reshut(cells) });
  }
  openAisle(i: number) {
    const a = this.aisle(i);
    a.again = false;
    if (a.stage === 'clearing') { a.stage = 'open'; a.next = Infinity; this.reshut(); this.events.push({ t: this.now, type: 'open', aisle: i }); }
    else if (a.stage !== 'open') { a.wantOpen = true; a.next = Math.min(a.next, Math.max(this.now, a.stage === 'inside' ? this.now : a.next)); }
  }
  /* how many robots are in service. The others finish what they are doing and go to their docks. */
  setRobots(n: number) {
    n = Math.max(0, Math.min(MAX_ROBOTS, Math.round(n)));
    const before = this.robots.filter(r => r.on).length;
    if (n === before) return;
    let k = 0;
    for (const r of this.robots) { const on = r.id < n; if (on && !r.on && (r.phase === 'parked' || r.phase === 'idle')) r.next = this.now + .3 * ++k; r.on = on; }
    this.events.push({ t: this.now, type: 'fleet', robots: n, before });
  }
  /* so many robots serve only one zone; everyone else serves the whole floor */
  setZones(z: Partial<Record<Zone, number>>) {
    let i = 0;
    for (const r of this.robots) r.zone = null;
    for (const name of ZONES) for (let k = 0; k < (z[name] ?? 0) && i < this.robots.length; k++) this.robots[i++]!.zone = name;
  }
  /* send robots to their chargers after their current job: a list of robots, or a number for the lowest batteries */
  charge(who: number[] | number, until = FULL) {
    const ids = typeof who === 'number' ? this.robots.filter(r => r.on && r.phase !== 'broken').sort((a, b) => a.battery - b.battery).slice(0, who).map(r => r.id) : who;
    for (const id of ids) { const r = this.robots[id]; if (r) { r.wantCharge = until; if (r.phase === 'idle') r.next = this.now; } }
  }
  /* run something at a given minute of the day */
  at(minute: number, run: (f: Fleet) => void) { this.at_.push({ t: minute * 60, run }); this.at_.sort((a, b) => a.t - b.t); }
  run(minutes: number) { this.advance(this.now + minutes * 60); }

  /* a robot stops where it is, as hard as it can, and does not move again until somebody repairs it */
  break(id: number) {
    const r = this.robots[id]!, now = this.now;
    if (r.phase === 'broken') return;
    this.meter(r);
    const seg = r.segs.find(s => now >= s.t0 && now < s.t1), p = this.pose(id), was = r.phase, book: Booking[] = [];
    r.stuck = { run: null, t0: now, s0: 0, v: 0, s1: 0, pose: [p.x, p.z, p.yaw] };
    if (seg?.kind === 'run') {
      const d = this.drive(r), s0 = along(d, seg.n, now - seg.t0), v = speedAt(d, seg.n, now - seg.t0), s1 = Math.min(seg.n, s0 + v * v / 2 / HARD_BRAKE), step = seg.sign * (seg.axis ? W : 1);
      r.stuck = { ...r.stuck, run: seg, s0, v, s1 };
      for (let i = 0; i <= seg.n; i++) if (i + .5 > s0 - BODY && i - .5 < s1 + BODY) book.push({ cell: seg.cell + step * i, from: now, to: i + .5 > s1 - BODY ? Infinity : now + v / HARD_BRAKE });
      /* the way back out of it: the cell center it stands closest to */
      r.cell = seg.cell + step * Math.round(s1); r.axis = seg.axis;
    } else { const c = this.standing(r); r.cell = c.cell; r.axis = c.axis; book.push({ cell: c.cell, from: now, to: Infinity }); }
    r.segs = []; r.next = Infinity; r.held = false; r.after = was;
    if (was === 'lifting' || was === 'lowering') { r.lift = [p.lift, 0, now, now + 1]; if (was === 'lowering') this.setDown(r); r.after = 'idle'; }
    r.phase = 'broken'; r.around = 0;
    for (const b of book) if (b.to === Infinity) this.blocked[b.cell] = 1;
    this.table.drop(id); r.book = book; this.table.add(id, book, now);
    /* at a station the person can still take the goods from the shelf. Anywhere else the order goes to another robot. */
    const order = was === 'atStation' ? -1 : r.order;
    if (order >= 0) this.handBack(r, true);
    if (this.claim[r.goal] === id && r.goal !== r.cell) { this.claim[r.goal] = -1; }
    r.goal = r.cell; if (KIND[r.cell] !== FLOOR) this.claim[r.cell] = id;
    const changed = this.settle(this.table.clash(id, book, new Set()));
    this.events.push({ t: now, type: 'broken', robot: id, changed, order, waits: order >= 0 && !this.byItem[this.orders[order]!.item]!.some(s => this.shelves[s]!.slot >= 0) });
  }
  repair(id: number) {
    const r = this.robots[id]!, now = this.now;
    if (r.phase !== 'broken') return;
    const p = this.pose(id), to: [number, number, number] = [xOf(r.cell), zOf(r.cell), r.axis ? Math.PI / 2 : 0], far = Math.hypot(to[0] - p.x, to[1] - p.z), turn = Math.abs(to[2] - p.yaw), t1 = now + .6 + far / .35 + turn * .8;
    for (const b of r.book) this.blocked[b.cell] = 0;
    for (const o of this.robots) if (o !== r && o.phase === 'broken') for (const b of o.book) if (b.to === Infinity) this.blocked[b.cell] = 1;
    r.stuck = null; r.segs = [{ kind: 'creep', t0: now + .5, t1, from: [p.x, p.z, p.yaw], to }];
    this.table.drop(id);
    r.book = r.book.filter(b => b.to === Infinity).map(b => ({ cell: b.cell, from: now, to: b.cell === r.cell ? Infinity : t1 + .1 }));
    if (!r.book.some(b => b.cell === r.cell)) r.book.push({ cell: r.cell, from: now, to: Infinity });
    this.table.add(id, r.book, now);
    r.since = now;
    r.phase = r.after === 'atStation' && r.order >= 0 ? 'atStation' : r.shelf >= 0 ? 'returning' : r.after === 'parked' ? 'parked' : 'idle';
    r.next = r.phase === 'atStation' ? Infinity : t1; r.held = r.phase === 'returning';
    this.events.push({ t: now, type: 'repaired', robot: id });
  }
  /* no message for a moment: the robot brakes on the floor it owns and waits. It keeps its order. */
  loseLink(id: number, seconds = 20) {
    const r = this.robots[id]!;
    if (!moving(r.phase)) return;
    this.meter(r);
    const start = this.startOf(r), stop = stopRoute(this.mode(r), start);
    r.after = r.phase; r.phase = 'lost';
    this.hold(r, stop);
    r.next = this.now + seconds;
    this.events.push({ t: this.now, type: 'lost', robot: id, changed: this.settle(this.table.clash(id, r.book, new Set())) });
  }

  results(since = 0): Results {
    for (const r of this.robots) this.meter(r);
    const done = this.orders.filter(o => o.done >= since * 60 && o.done >= 0), late = done.filter(o => o.done > o.due).length + this.orders.filter(o => o.done < 0 && o.due < this.now).length, span = this.now / 60 - since, c = this.clock, sum = c.loaded + c.empty + c.waiting + c.charging || 1, on = this.robots.filter(r => r.on);
    return {
      minutes: this.now / 60, ordered: this.orders.length, done: done.length, open: this.orders.filter(o => o.done < 0).length, onTime: done.filter(o => o.done <= o.due).length, late, perHour: span > 0 ? done.length / span * 60 : 0,
      meanMinutes: done.length ? done.reduce((s, o) => s + o.done - o.created, 0) / done.length / 60 : 0, byStation: this.stations.map(s => s.picked), kilometers: this.robots.reduce((s, r) => s + r.meters, 0) / 1000,
      time: { loaded: c.loaded / sum, empty: c.empty / sum, waiting: c.waiting / sum, charging: c.charging / sum },
      battery: { lowest: on.length ? Math.min(...on.map(r => r.battery)) : 0, mean: on.length ? on.reduce((s, r) => s + r.battery, 0) / on.length : 0 },
      broken: this.robots.filter(r => r.phase === 'broken').map(r => r.id), handedOver: this.orders.filter(o => o.from >= 0).length, closedAisles: this.aisles.flatMap((a, i) => a.stage === 'open' ? [] : [i])
    };
  }

  /* ---------------------------------------------------------------- reading the floor */
  pose(id: number, t = this.now): Pose {
    const r = this.robots[id]!, loaded = r.shelf >= 0, [a, b, t0, t1] = r.lift, lift = t >= t1 ? b : t <= t0 ? a : a + (b - a) * smooth((t - t0) / (t1 - t0));
    if (r.stuck) {
      const { run, t0: s, s0, v, s1, pose } = r.stuck;
      if (!run) return { x: pose[0], z: pose[1], yaw: pose[2], lift, speed: 0, loaded };
      const e = Math.min(t - s, v / HARD_BRAKE), d = Math.min(s1, s0 + v * e - HARD_BRAKE * e * e / 2);
      return { ...onRun(run, d), lift, speed: Math.max(0, v - HARD_BRAKE * (t - s)), loaded };
    }
    for (const s of r.segs) {
      if (t >= s.t1) continue;
      if (s.kind === 'creep') { const k = smooth(Math.max(0, (t - s.t0) / (s.t1 - s.t0))); return { x: s.from[0] + (s.to[0] - s.from[0]) * k, z: s.from[1] + (s.to[1] - s.from[1]) * k, yaw: s.from[2] + (s.to[2] - s.from[2]) * k, lift, speed: 0, loaded }; }
      if (s.kind === 'turn') { const k = t <= s.t0 ? 0 : smooth((t - s.t0) / (s.t1 - s.t0)); return { x: xOf(s.cell), z: zOf(s.cell), yaw: (s.axis ? 1 - k : k) * Math.PI / 2, lift, speed: 0, loaded }; }
      const d = this.drive(r);
      return { ...onRun(s, t <= s.t0 ? 0 : along(d, s.n, t - s.t0)), lift, speed: speedAt(d, s.n, t - s.t0) * s.sign, loaded };
    }
    return { x: xOf(r.cell), z: zOf(r.cell), yaw: r.axis ? Math.PI / 2 : 0, lift, speed: 0, loaded };
  }
  /* the way it has booked, from where it is to where it is going, as points on the floor */
  path(id: number): [number, number][] {
    const p = this.pose(id), out: [number, number][] = [[p.x, p.z]];
    for (const s of this.robots[id]!.segs) if (s.kind === 'run' && s.t1 > this.now) { const c = s.cell + s.sign * (s.axis ? W : 1) * s.n; out.push([xOf(c), zOf(c)]); }
    return out;
  }
  /* the cells it owns at this moment: where it is, and what it needs to stop */
  owns(id: number): number[] { return this.robots[id]!.book.filter(b => b.from <= this.now && b.to > this.now).map(b => b.cell); }
  /* cells where a person is, or may be. No robot may be on them. */
  sealed(): number[] {
    return this.aisles.flatMap((a, i) => a.stage === 'open' || a.stage === 'clearing' ? [] : a.stage === 'entering' || a.stage === 'crossing' ? [...aisleCells(i), ...crossingCells(i)] : aisleCells(i));
  }
  personAt(i: number, t = this.now): number | null {
    const a = this.aisles[i]!, p = a.person;
    if (!p) return null;
    if (a.stage === 'inside') { const far = p.z0 - p.z1, w = far / PEOPLE_SPEED, k = (t - p.t0) % (2 * (w + 3)); return k < w ? p.z0 - k * PEOPLE_SPEED : k < w + 3 ? p.z1 : k < 2 * w + 3 ? p.z1 + (k - w - 3) * PEOPLE_SPEED : p.z0; }
    const k = Math.max(0, Math.min(1, (t - p.t0) / Math.max(1e-6, p.t1 - p.t0)));
    return p.z0 + (p.z1 - p.z0) * k;
  }

  /* ---------------------------------------------------------------- time passes: from one event to the next */
  advance(to: number) {
    for (;;) {
      let t = to, what = 0, k = -1;
      if (this.at_.length && this.at_[0]!.t <= t) { t = this.at_[0]!.t; what = 1; }
      for (let i = 0; i < this.robots.length; i++) if (this.robots[i]!.next < t) { t = this.robots[i]!.next; what = 2; k = i; }
      for (let i = 0; i < this.stations.length; i++) if (this.stations[i]!.until < t) { t = this.stations[i]!.until; what = 3; k = i; }
      for (let i = 0; i < this.aisles.length; i++) if (this.aisles[i]!.next < t) { t = this.aisles[i]!.next; what = 4; k = i; }
      this.now = Math.max(this.now, t);
      if (what === 1) this.at_.shift()!.run(this);
      else if (what === 2) this.step(this.robots[k]!);
      else if (what === 3) this.picked(k);
      else if (what === 4) this.walk(k);
      else break;
    }
  }

  private step(r: Robot) {
    const now = this.now;
    this.meter(r);
    r.next = now + 1;
    if (r.phase === 'lost') { r.phase = r.after; r.held = true; this.events.push({ t: now, type: 'back', robot: r.id }); }
    if (r.held) { r.held = false; if (!this.aim(r)) this.wait(r); return; }
    switch (r.phase) {
      case 'toShelf': r.phase = 'lifting'; r.lift = [0, 1, now, now + LIFT]; r.next = now + LIFT; return;
      case 'lifting': r.shelf = this.orders[r.order]!.shelf; this.shelves[r.shelf]!.slot = -1; this.shelfAt[r.cell] = -1; r.phase = 'toStation'; r.tries = 0; if (!this.aim(r)) this.wait(r); return;
      case 'toStation':
        if (r.cell !== r.goal || KIND[r.cell] !== PLACE_KIND) { if (!this.aim(r)) this.wait(r); return; }
        r.phase = 'atStation'; r.next = Infinity; { const s = stationOf(r.cell); this.stations[s]!.queue.push(r.id); this.serve(s); } return;
      case 'returning':
        if (r.cell !== r.goal || KIND[r.cell] !== SLOT) { if (!this.aim(r)) this.wait(r); return; }
        r.phase = 'lowering'; r.lift = [1, 0, now, now + LIFT]; r.next = now + LIFT; return;
      case 'lowering': this.setDown(r); r.phase = 'idle'; r.tries = 0; r.next = now; return;
      case 'toDock': r.phase = 'parked'; r.next = now + 2; return;
      case 'idle':
        if (r.on && !r.wantCharge && r.battery > LOW && this.job(r)) return;
        if (!r.on || r.wantCharge || r.battery <= LOW || (now - r.since > 6 && r.battery < FULL) || KIND[r.cell] === FLOOR) { r.phase = 'toDock'; if (!this.aim(r)) { if (KIND[r.cell] === FLOOR) this.wait(r); else r.phase = 'idle'; } }
        return;
      case 'parked':
        if (r.battery >= r.wantCharge) r.wantCharge = 0;
        if (!r.on) { r.next = r.battery >= 100 ? Infinity : now + 20; return; }
        if (!r.wantCharge && r.battery >= (r.work[1] === 1 ? 70 : LOW + 10)) { r.work[1] = 0; if (this.job(r)) return; }
        r.next = now + 1;
        return;
    }
  }
  private wait(r: Robot) { r.held = true; r.tries++; r.next = this.now + (r.phase === 'toStation' ? .5 : Math.min(3, .5 + r.tries * .1)); }
  private mode(r: Robot) { return r.shelf >= 0 ? 1 : 0; }
  private drive(r: Robot) { return DRIVES[this.mode(r) as 0 | 1]; }
  private random() { this.seed = (this.seed + 0x6d2b79f5) | 0; let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  private aisle(i: number) { const a = this.aisles[i]; if (!a) throw new Error(`There is no aisle ${i}. Aisles are numbered from 0 to ${this.aisles.length - 1}.`); return a; }

  /* battery, and what the robots spend their time on */
  private meter(r: Robot) {
    const dt = this.now - r.work[0];
    if (dt <= 0) return;
    r.work[0] = this.now;
    const drives = moving(r.phase) && !r.held;
    if (r.phase === 'parked') r.battery = Math.min(100, r.battery + dt * CHARGE); else r.battery = Math.max(0, r.battery - dt * (drives ? DRAIN[r.phase]! : REST));
    if (r.on && r.phase !== 'broken') this.clock[r.phase === 'parked' && r.battery < 100 ? 'charging' : !drives ? 'waiting' : r.shelf >= 0 ? 'loaded' : 'empty'] += dt;
  }

  /* ---------------------------------------------------------------- orders */
  private topUp() {
    while (this.queue.length < this.stream) {
      /* some goods are asked for more often than others */
      const item = Math.floor(ITEMS * this.random() ** 1.5), id = this.orders.length;
      this.orders.push({ id, item, created: this.now, due: this.now + 900, station: null, robot: -1, shelf: -1, done: -1, from: -1 });
      this.enqueue(id);
    }
  }
  private enqueue(id: number) { const due = this.orders[id]!.due; let i = this.queue.length; while (i > 0 && this.orders[this.queue[i - 1]!]!.due > due) i--; this.queue.splice(i, 0, id); }
  /* the order goes back to the front of the queue; another robot takes it, with another shelf if this one is out of reach */
  private handBack(r: Robot, broken = false) {
    const o = this.orders[r.order]!;
    if (broken) o.from = r.id;
    o.robot = o.shelf = -1; r.order = -1;
    this.queue.unshift(o.id);
  }
  /* can a loaded robot get from this place to a station at all */
  private wayOut(slot: number) { return this.clear(slot) && this.map.toGoal(1, PLACE_CELLS[1]!)[slot * 2]! < Infinity; }

  /* no broken robot stands in a place or right in front of it */
  private clear(c: number) { return !this.blocked[c] && !this.blocked[EXIT[c]!]; }

  /* choose the order and the shelf that cost the least time, with a growing advantage for orders that are close to their deadline */
  private job(r: Robot): boolean {
    const here = this.standing(r).cell, x = xOf(here), z = zOf(here), options: [number, number, number][] = [];
    for (let k = 0; k < Math.min(16, this.queue.length); k++) {
      const o = this.orders[this.queue[k]!]!, wait = this.now - o.created, back = o.from >= 0 ? 60 : 0;
      for (const id of this.byItem[o.item]!) {
        const slot = this.shelves[id]!.slot, c = slot < 0 ? 0 : this.claim[slot]!;
        if (slot < 0 || (c >= 0 && c !== r.id) || (r.zone && zoneOf(slot) !== r.zone) || !this.wayOut(slot)) continue;
        const sx = xOf(slot), sz = zOf(slot), go = Math.abs(sx - x) + Math.abs(sz - z), out = D - sz + (o.station === null ? 0 : Math.abs(sx - 4 - 6 * o.station)), slack = o.due - this.now - (go + out) * 1.5 - 20;
        options.push([go / 1.3 + out - back - wait / 12 - (slack < 150 ? (150 - slack) * .4 : 0) + k * .3, k, id]);
      }
    }
    options.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (const [, k, id] of options.slice(0, 3)) {
      const o = this.orders[this.queue[k]!]!, slot = this.shelves[id]!.slot;
      if (!this.go(r, slot)) continue;
      this.queue.splice(k, 1);
      o.robot = r.id; o.shelf = id; r.order = o.id; r.phase = 'toShelf'; r.tries = 0; r.since = this.now;
      if (o.from >= 0 && o.from !== r.id && !o.told) { o.told = true; this.events.push({ t: this.now, type: 'handover', robot: r.id, from: o.from, order: o.id }); }
      this.topUp();
      return true;
    }
    return false;
  }
  private setDown(r: Robot) { if (r.shelf < 0) return; this.shelves[r.shelf]!.slot = r.cell; this.shelfAt[r.cell] = r.shelf; r.shelf = -1; r.since = this.now; }
  /* people work through the shelves in front of them in the order in which they arrived */
  private serve(i: number) {
    const s = this.stations[i]!;
    if (s.robot >= 0 || !s.queue.length) return;
    s.robot = s.queue.shift()!; s.from = this.now; s.until = this.now + 6 + 4 * this.random();
  }
  private picked(i: number) {
    const s = this.stations[i]!, r = this.robots[s.robot]!, o = this.orders[r.order]!;
    o.done = this.now; this.done++; s.picked++; s.robot = -1; s.until = Infinity; r.order = -1;
    if (r.phase !== 'broken') { this.meter(r); r.phase = 'returning'; r.tries = 0; if (!this.aim(r)) this.wait(r); }
    this.serve(i);
    this.topUp();
  }

  /* ---------------------------------------------------------------- routes */
  private standing(r: Robot): { cell: number; axis: number } {
    const now = this.now;
    let cell = r.cell, axis = r.axis;
    for (const s of r.segs) if (s.t1 > now && s.kind !== 'creep') { cell = s.cell; axis = s.axis; if (s.kind === 'run') cell += s.sign * (s.axis ? W : 1) * Math.round(along(this.drive(r), s.n, now - s.t0)); break; }
    return { cell, axis };
  }
  /* the state from which a new plan can continue without a jump */
  private startOf(r: Robot): Start {
    const now = this.now;
    for (const s of r.segs) {
      if (now >= s.t1) continue;
      if (s.kind === 'creep') break;
      if (now < s.t0) return { at: 'rest', cell: s.cell, axis: s.axis, now, time: now };
      return s.kind === 'run' ? { at: 'run', run: s, now } : { at: 'rest', cell: s.cell, axis: s.axis ^ 1, now, time: s.t1 };
    }
    return { at: 'rest', cell: r.cell, axis: r.axis, now, time: now };
  }
  private hold(r: Robot, route: Route) {
    const turning = r.segs.find(s => s.kind === 'turn' && s.t0 <= this.now && s.t1 > this.now);
    this.table.drop(r.id);
    r.segs = turning ? [turning, ...route.segs] : route.segs;
    r.book = route.book; r.cell = route.goal; r.axis = route.axis;
    this.table.add(r.id, r.book, this.now);
  }
  /* plan a route to `goal` against everything that is booked. Nothing changes if there is none. */
  private go(r: Robot, goal: number): boolean {
    if (this.claim[goal]! >= 0 && this.claim[goal] !== r.id) return false;
    const start = this.startOf(r), old = r.book;
    this.table.drop(r.id);
    const route = search(this.table, this.map, this.mode(r), start, goal);
    this.plans++;
    if (!route) { this.table.add(r.id, old, this.now); return false; }
    this.searched += route.searched;
    if (this.explain) this.compare(r, start, goal, route);
    this.hold(r, route);
    if (this.claim[r.goal] === r.id) this.claim[r.goal] = -1;
    this.claim[goal] = r.id; r.goal = goal; r.next = Math.max(this.now, route.end);
    for (const s of route.segs) if (s.kind === 'run') r.meters += s.n;
    if (start.at === 'run') r.meters -= start.run.n;
    return true;
  }
  /* would it have driven through a broken robot if that robot were not there */
  private compare(r: Robot, start: Start, goal: number, route: Route) {
    const broken = this.robots.filter(b => b.phase === 'broken');
    if (!broken.length) return;
    for (const b of broken) this.table.drop(b.id);
    const free = search(this.table, this.map, this.mode(r), start, goal);
    for (const b of broken) {
      this.table.add(b.id, b.book, this.now);
      if (free && free.end < route.end - .1 && free.book.some(x => b.book.some(y => y.cell === x.cell && y.to === Infinity))) b.around++;
    }
  }
  /* find the way to where the robot wants to be now, or to the next best place */
  private aim(r: Robot): boolean {
    const h = (mode: number, goal: number) => this.map.toGoal(mode, goal), at = this.standing(r), key = at.cell * 2 + at.axis;
    if (r.phase === 'toShelf') {
      const slot = this.shelves[this.orders[r.order]!.shelf]!.slot;
      if (this.wayOut(slot) && h(0, slot)[key]! < Infinity && this.go(r, slot)) return true;
      this.handBack(r); r.phase = 'idle';
      if (r.on && this.job(r)) return true;
      r.phase = 'toDock';
    }
    if (r.phase === 'toDock') {
      if (this.clear(DOCKS[r.id]!) && this.go(r, DOCKS[r.id]!)) return true;
      /* its own dock is out of reach: under the nearest shelf it is in nobody's way */
      if (KIND[at.cell] === FLOOR && this.nearest(r, at.cell, c => this.claim[c]! < 0 && this.clear(c) && h(0, c)[key]! < Infinity)) { r.phase = 'idle'; return true; }
      return false;
    }
    if (r.phase === 'toStation') {
      const o = this.orders[r.order]!, inSlot = KIND[r.cell] === SLOT && !r.segs.some(s => s.t1 > this.now);
      if (inSlot && (!this.wayOut(r.cell) || r.tries > 600)) { this.handBack(r); this.claim[r.goal] = this.claim[r.goal] === r.id ? -1 : this.claim[r.goal]!; r.goal = r.cell; this.claim[r.cell] = r.id; r.phase = 'lowering'; r.lift = [1, 0, this.now, this.now + LIFT]; r.next = this.now + LIFT; return true; }
      const free: [number, number][] = [];
      for (let s = 0; s < STATIONS; s++) if (o.station === null || o.station === s) {
        const cells = PLACES_OF[s]!, load = cells.filter(c => this.claim[c]! >= 0 && this.claim[c] !== r.id).length;
        for (const c of cells) if (this.clear(c) && (this.claim[c]! < 0 || this.claim[c] === r.id)) free.push([h(1, c)[key]! + load * 7 - (c === r.goal ? 4 : 0), c]);
      }
      /* it waits under its shelf, out of everybody's way, and whoever has waited longest goes first */
      if (inSlot && free.length && this.robots.some(q => q !== r && q.held && q.phase === 'toStation' && KIND[q.cell] === SLOT && q.tries > r.tries && q.tries < 240 && this.orders[q.order]!.station === null)) return false;
      free.sort((a, b) => a[0] - b[0]);
      for (const [t, c] of free.slice(0, 3)) if (t < Infinity && this.go(r, c)) return true;
      if (r.tries < 12 || KIND[r.cell] !== FLOOR) return false;
      this.handBack(r); r.phase = 'returning';
    }
    if (r.phase === 'returning') {
      const own = r.goal, ok = (c: number) => KIND[c] === SLOT && this.shelfAt[c]! < 0 && (this.claim[c]! < 0 || this.claim[c] === r.id) && this.clear(c) && h(1, c)[key]! < Infinity;
      if (ok(own) && this.go(r, own)) return true;
      if (this.nearest(r, at.cell, ok)) return true;
    }
    return false;
  }

  /* try the nearest places for a shelf that will do, four at most */
  private nearest(r: Robot, from: number, ok: (c: number) => boolean): boolean {
    let tries = 0;
    for (const c of around(from)) if (ok(c)) { if (this.go(r, c)) return true; if (++tries === 4) break; }
    return false;
  }

  /* Some bookings are no longer valid: a robot stands in the way, or an aisle is closed. Every robot concerned gets a new route from the state it is in.
     A robot without a way stays on the cells it owns; whoever had booked those cells is then concerned as well. The result never contains a conflict. */
  private settle(hit: Set<number>): number {
    const pending = new Set<number>(), before = new Map<number, string>();
    const halt = (id: number) => {
      const r = this.robots[id]!;
      if (pending.has(id)) return;
      pending.add(id);
      if (!before.has(id)) before.set(id, this.trail(r));
      this.meter(r);
      this.hold(r, stopRoute(this.mode(r), this.startOf(r)));
    };
    hit.forEach(halt);
    for (let budget = 3 * this.robots.length; pending.size;) {
      let progress = false;
      if (budget > 0) for (const id of [...pending].sort((a, b) => this.left(a) - this.left(b) || a - b)) if (this.aim(this.robots[id]!)) { pending.delete(id); this.robots[id]!.held = false; progress = true; }
      if (progress && budget-- > 0) continue;
      const more = new Set<number>();
      for (const id of pending) this.table.clash(id, this.robots[id]!.book, more);
      for (const id of pending) more.delete(id);
      if (!more.size) break;
      more.forEach(halt);
      budget--;
    }
    for (const id of pending) this.wait(this.robots[id]!);
    let changed = 0;
    for (const [id, was] of before) { const r = this.robots[id]!; if (this.trail(r) !== was) { changed++; r.rerouted = this.now; } }
    return changed;
  }
  private left(id: number) { const r = this.robots[id]!, at = this.standing(r); return (r.shelf >= 0 ? 0 : 40) + Math.min(999, this.map.toGoal(this.mode(r), r.goal)[at.cell * 2 + at.axis]!); }
  private trail(r: Robot) { return r.segs.filter(s => s.t1 > this.now).map(s => s.kind === 'run' ? s.cell + s.sign * (s.axis ? W : 1) * s.n : 't').join(); }

  /* ---------------------------------------------------------------- people on the floor */
  private reshut(fresh?: Set<number>): number {
    const cells = this.aisles.flatMap((a, i) => a.stage === 'open' ? [] : a.stage === 'inside' ? aisleCells(i) : [...aisleCells(i), ...crossingCells(i)]);
    this.map.close(cells);
    if (!fresh) return 0;
    /* whoever would still enter, and whoever is on the way to a shelf that cannot be brought out any more */
    const hit = new Set<number>();
    for (const r of this.robots) if (moving(r.phase)) {
      if (r.book.some(b => fresh.has(b.cell) && b.from > this.now)) hit.add(r.id);
      else if (r.phase === 'toShelf' && !this.wayOut(this.shelves[this.orders[r.order]!.shelf]!.slot)) hit.add(r.id);
    }
    return this.settle(hit);
  }
  private walk(i: number) {
    const a = this.aisles[i]!, now = this.now, edge = D - .3, line = CROSSING[0]! - .7, empty = (cells: number[]) => !this.robots.some(r => r.book.some(b => b.to > now && cells.includes(b.cell)));
    a.next = now + .25;
    if (a.stage === 'clearing' && empty([...aisleCells(i), ...crossingCells(i)])) {
      a.stage = 'entering'; a.person = { z0: edge, z1: line, t0: now, t1: now + (edge - line) / PEOPLE_SPEED }; a.next = a.person.t1;
      this.events.push({ t: now, type: 'closed', aisle: i });
    } else if (a.stage === 'entering') { a.stage = 'inside'; a.person = { z0: line, z1: AISLE_FROM + 1.4, t0: now, t1: Infinity }; a.next = a.wantOpen ? now : Infinity; this.reshut(); }
    else if (a.stage === 'inside' && a.wantOpen) {
      const z = this.personAt(i)!;
      a.stage = 'leaving'; a.person = { z0: z, z1: line, t0: now, t1: now + (line - z) / PEOPLE_SPEED }; a.next = a.person.t1;
      this.events.push({ t: now, type: 'opening', aisle: i });
      this.reshut(new Set(crossingCells(i)));
    } else if (a.stage === 'leaving' && empty(crossingCells(i))) { a.stage = 'crossing'; a.person = { z0: line, z1: edge, t0: now, t1: now + (edge - line) / PEOPLE_SPEED }; a.next = a.person.t1; }
    else if (a.stage === 'crossing') { a.stage = 'open'; a.person = null; a.wantOpen = false; a.next = Infinity; this.reshut(); this.events.push({ t: now, type: 'open', aisle: i }); if (a.again) { a.again = false; this.closeAisle(i); } }
  }
}

const smooth = (k: number) => k <= 0 ? 0 : k >= 1 ? 1 : k * k * k * (10 + k * (6 * k - 15));
const onRun = (r: Run, s: number) => ({ x: xOf(r.cell) + (r.axis ? 0 : r.sign * s), z: zOf(r.cell) + (r.axis ? r.sign * s : 0), yaw: r.axis ? Math.PI / 2 : 0 });
export const createFleet = (o?: Options) => new Fleet(o);
export { AISLES, AISLE_FROM, AISLE_TO, STATIONS, ZONES, runTime };
