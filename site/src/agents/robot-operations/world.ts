/* One morning in the warehouse. Every plan is tried in the simulation of the warehouse fleet project: each robot is planned and driven,
   each order is packed, and the technician walks into a real aisle. Times are minutes after 06:00. */
import { ITEMS, MAX_ROBOTS, createFleet, type Fleet } from '../../systems/warehouse-fleet/sim.ts';
import { AISLES, xOf } from '../../systems/warehouse-fleet/floor.ts';
import { round } from '../stats.ts';

export const clock = (m: number) => `${String(6 + Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
export const minutes = (t: string) => (Number(t.slice(0, 2)) - 6) * 60 + Number(t.slice(3));
const tens = (from: number, to: number) => Array.from({ length: (to - from) / 10 + 1 }, (_, i) => clock(from + i * 10));
export const CHARGE_TIMES = tens(0, 40), REPAIR_TIMES = tens(0, 60), ROBOTS = { least: 10, most: MAX_ROBOTS };

const SEED = 147;
export interface Truck { name: string; leaves: number; orders: number; /* how many of them are for the four products on offer */ offer: number }
export const TRUCKS: Truck[] = [{ name: 'Truck 1', leaves: 30, orders: 520, offer: 400 }, { name: 'Truck 2', leaves: 60, orders: 600, offer: 0 }, { name: 'Truck 3', leaves: 90, orders: 800, offer: 0 }];
export const OFFER = [29, 36, 89, 95], AISLE = 1, REPAIR = { minutes: 35, until: 75 }, EMPTY = 25, CHARGED = 90, CHARGER = 4;
/* every third robot came back late last night */
export const tired = (id: number) => id % 3 === 1;
export const battery = (id: number) => (tired(id) ? 33 + (id * 7) % 10 : 86 + (id * 5) % 13);

export interface Plan { robots: number; charge_robots: number; charge_at: string; repair_at: string }
export interface Outcome {
  trucks: { name: string; leaves: number; /* when its last order was packed */ last: number; late: number; spare: number }[];
  repair: { start: number; end: number; inTime: boolean }; lowest: number; empty: number; /* share of their time in which the robots stood and waited, in percent */ waiting: number; wrong: string[]; ok: boolean; /* minutes the tightest truck has left */ spare: number;
}

/* The shift, half a minute at a time. The agent's tool runs it to the end at once; the page plays it. */
export class Shift {
  fleet: Fleet; ids: number[][]; begun = Infinity; end = Infinity; lowest = 100; empty = new Set<number>(); over = false;
  constructor(plan: Plan) {
    let q = 4567;
    const rnd = () => (q = (q * 48271) % 2147483647) / 2147483647, f = this.fleet = createFleet({ robots: plan.robots, seed: SEED });
    for (const r of f.robots) r.battery = battery(r.id);
    this.ids = TRUCKS.map(t => f.addOrders(Array.from({ length: t.orders }, (_, i) => {
      const offer = Math.floor((i + 1) * t.offer / t.orders) > Math.floor(i * t.offer / t.orders), any = Math.floor(rnd() * ITEMS);
      return { item: offer ? OFFER[i % OFFER.length]! : any, due: t.leaves };
    })));
    if (plan.charge_robots) f.at(minutes(plan.charge_at), x => x.charge(plan.charge_robots, CHARGED));
    f.at(minutes(plan.repair_at), x => x.closeAisle(AISLE));
  }
  get now() { return this.fleet.now / 60; }
  /* look at the floor every half minute: is the technician in, are they out, is a battery empty */
  look() {
    const f = this.fleet, a = f.aisles[AISLE]!;
    if (this.begun === Infinity && a.stage === 'inside') { this.begun = this.now; f.at(this.now + REPAIR.minutes, x => x.openAisle(AISLE)); }
    if (this.begun < Infinity && this.end === Infinity && a.stage === 'open') this.end = this.now;
    for (const r of f.robots) if (r.on) { this.lowest = Math.min(this.lowest, r.battery); if (r.battery <= EMPTY) this.empty.add(r.id); }
    this.over = (this.end < Infinity && f.done === f.orders.length) || this.now >= TRUCKS[2]!.leaves + 45;
  }
  packed(k: number) { return this.ids[k]!.filter(id => this.fleet.orders[id]!.done >= 0).length; }
  outcome(): Outcome {
    const trucks = TRUCKS.map((t, k) => {
      const done = this.ids[k]!.map(id => this.fleet.orders[id]!.done / 60).map(d => (d < 0 ? Infinity : d)), last = Math.max(...done);
      return { name: t.name, leaves: t.leaves, last, late: done.filter(d => d > t.leaves).length, spare: round(t.leaves - last, 1) };
    }), inTime = this.end <= REPAIR.until, n = this.empty.size, wrong = [
      ...trucks.filter(t => t.late).map(t => `${t.name} has to leave at ${clock(t.leaves)} without ${t.late} of its orders`),
      ...(inTime ? [] : [`The repair ends at ${clock(Math.ceil(this.end))}. The technician has to be out by ${clock(REPAIR.until)}`]),
      ...(n ? [`${n} robot${n === 1 ? '' : 's'} ran down to ${EMPTY} percent and left the work`] : [])
    ];
    return { trucks, repair: { start: this.begun, end: this.end, inTime }, lowest: Math.floor(this.lowest), empty: n, waiting: Math.round(100 * this.fleet.results().time.waiting), wrong, ok: !wrong.length, spare: Math.min(...trucks.map(t => t.spare)) };
  }
}
const tried = new Map<string, Outcome>();
export function attempt(p: Plan): Outcome {
  const key = [p.robots, p.charge_robots, p.charge_robots ? p.charge_at : '', p.repair_at].join('|');
  let out = tried.get(key);
  if (!out) { const s = new Shift(p); while (!s.over) { s.fleet.run(.5); s.look(); } tried.set(key, out = s.outcome()); }
  return out;
}

/* where the goods on offer stand when the shift begins: shelves with them, and how many of those face the aisle of the repair */
export function offerShelves(): { all: number; inAisle: number } {
  const f = createFleet({ robots: 0, seed: SEED }), with_ = f.shelves.filter(s => s.items.some(i => OFFER.includes(i)));
  return { all: with_.length, inAisle: with_.filter(s => Math.abs(xOf(s.slot) - AISLES[AISLE]!) === 1).length };
}
export interface World { aisle: number }
export const world = (): World => ({ aisle: AISLE });
