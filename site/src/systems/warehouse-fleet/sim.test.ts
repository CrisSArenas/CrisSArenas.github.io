import { describe, expect, it } from 'vitest';
import { AISLES, DOCKS, FLOOR, KIND, PLACE_CELLS, SLOT, SLOTS, aisleCells, cell, crossingCells, slotName, zoneOf } from './floor.ts';
import { DRIVES, TABLES, along, brakeAt, runTime, speedAt, timeAt } from './motion.ts';
import { Bookings, FloorMap, search, stopRoute, type Booking } from './planner.ts';
import { ITEMS, MAX_ROBOTS, createFleet, type Fleet } from './sim.ts';
import { look, watch, witness } from './check.ts';
import { tell } from './words.ts';

/* no cell may ever have two owners at the same time, now or later */
function doubleBooked(f: Fleet): string | null {
  const by = new Map<number, (Booking & { id: number })[]>();
  for (const r of f.robots) for (const b of r.book) if (b.to > f.now) (by.get(b.cell) ?? by.set(b.cell, []).get(b.cell)!).push({ ...b, id: r.id });
  for (const [c, list] of by) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const a = list[i]!, b = list[j]!; if (a.id !== b.id && Math.max(a.from, f.now) < b.to - 1e-5 && Math.max(b.from, f.now) < a.to - 1e-5) return `cell ${c}: robots ${a.id} and ${b.id} at ${f.now}`; }
  return null;
}
const random = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe('motion', () => {
  it('starts and ends at rest, never too fast, never too hard', () => {
    for (const d of DRIVES) for (const n of [1, 2, 3, 7, 25]) {
      const T = runTime(d, n), dt = T / 2000;
      let s = 0, v = 0;
      for (let t = 0; t <= T + dt; t += dt) {
        const p = along(d, n, t), u = speedAt(d, n, t);
        expect(p).toBeGreaterThanOrEqual(s - 1e-12); expect(u).toBeLessThanOrEqual(d.speed + 1e-9); expect(Math.abs(u - v) / dt).toBeLessThanOrEqual(d.accel * 1.01);
        s = p; v = u;
      }
      expect(s).toBeCloseTo(n, 9);
      expect(v).toBeCloseTo(0, 2);
      for (const x of [.1, n / 2, n - .03]) expect(along(d, n, timeAt(d, n, x))).toBeCloseTo(x, 9);
    }
  });
  it('a short run and a long one are the same until the short one brakes', () => {
    for (const d of DRIVES) for (let t = 0; t < brakeAt(d, 3); t += .05) expect(along(d, 3, t)).toBeCloseTo(along(d, 12, t), 12);
  });
});

describe('planning', () => {
  it('on an empty floor the route takes exactly the time that was estimated', () => {
    const map = new FloorMap(), t = new Bookings();
    for (let i = 0; i < 200; i++) for (const mode of [0, 1]) {
      const a = SLOTS[(i * 37) % SLOTS.length]!, goal = mode ? PLACE_CELLS[i % PLACE_CELLS.length]! : DOCKS[i % DOCKS.length]!, r = search(t, map, mode, { at: 'rest', cell: a, axis: i % 2, now: 5, time: 5 }, goal)!;
      expect(r.end - 5).toBeCloseTo(map.toGoal(mode, goal)[a * 2 + i % 2]!, 6);
      expect(r.book.at(-1)).toMatchObject({ cell: goal, to: Infinity });
    }
  });
  it('a loaded robot never plans through a place for shelves', () => {
    const map = new FloorMap(), t = new Bookings();
    for (const s of SLOTS.filter((_, i) => i % 7 === 0)) for (const b of search(t, map, 1, { at: 'rest', cell: s, axis: 1, now: 0, time: 0 }, PLACE_CELLS[4]!)!.book) if (b.cell !== s) expect(KIND[b.cell]).not.toBe(SLOT);
  });
  it('two robots that meet head-on in one aisle never share a cell or swap places', () => {
    const map = new FloorMap(), t = new Bookings(), up = SLOTS.filter(c => c % 33 === 2), down = PLACE_CELLS[0]!;
    for (const a of up) for (const b of up) if (a !== b) {
      t.drop(1); t.drop(2);
      const one = search(t, map, 1, { at: 'rest', cell: a, axis: 0, now: 0, time: 0 }, down)!;
      t.add(1, one.book, 0);
      const two = search(t, map, 1, { at: 'rest', cell: PLACE_CELLS[1]!, axis: 1, now: 0, time: 0 }, b)!;
      expect(t.clash(2, two.book, new Set()).size).toBe(0);
      expect(two.end).toBeGreaterThanOrEqual(map.toGoal(1, b)[PLACE_CELLS[1]! * 2 + 1]! - 1e-6);
    }
  });
  it('stopping uses only cells the robot already owns', () => {
    for (const mode of [0, 1]) for (let now = 0; now < 8; now += .13) {
      const T = TABLES[mode as 0 | 1], run = { kind: 'run' as const, t0: 0, t1: T.time[8]!, cell: cell(1, 1), axis: 0, sign: 1, n: 8 };
      if (now >= run.t1) continue;
      const s = stopRoute(mode, { at: 'run', run, now });
      for (const b of s.book) expect(b.from).toBeLessThanOrEqual(now + 1e-9);
    }
  });
});

describe('the fleet', () => {
  it('gives the same day for the same calls', () => {
    const day = () => { const f = createFleet({ robots: 20, seed: 4, stream: 20 }); f.at(1, x => x.break(3)); f.at(2, x => x.closeAisle(1)); f.run(6); return JSON.stringify([f.done, f.robots.map(r => f.pose(r.id)), f.events]); };
    expect(day()).toBe(day());
  });
  it('works through trouble: no collision, no double booking, no jump, no entry, and every order arrives', () => {
    for (const seed of [21, 22, 23, 24, 25, 26]) {
      const rnd = random(seed * 91), robots = [10, 20, 30, 40, 51, 24][seed - 21]!, f = createFleet({ robots, seed }), w = witness();
      f.addOrders(Array.from({ length: 90 }, () => ({ item: Math.floor(rnd() * ITEMS) })));
      for (let i = 0; i < 9; i++) { const m = .3 + rnd() * 4, id = Math.floor(rnd() * robots), a = Math.floor(rnd() * 4); f.at(m, x => x.break(id)); f.at(m + .5 + rnd() * 2, x => x.repair(id)); if (i < 4) { f.at(m + .1, x => x.closeAisle(a)); f.at(m + 1.5, x => x.openAisle(a)); } f.at(m + .2, x => x.loseLink((id + 5) % robots)); }
      watch(f, 5, w, .1, () => { const d = doubleBooked(f); if (d) throw new Error(d); });
      for (let i = 0; i < 25 && f.done < 90; i++) watch(f, 1, w);
      expect(w, w.last).toMatchObject({ collisions: 0, entries: 0, jumps: 0 });
      expect(f.done).toBe(90);
      expect(f.robots.every(r => r.phase !== 'broken')).toBe(true);
    }
  }, 60000);
  it('without trouble, every booked route ends where the robot is in nobody’s way', () => {
    const f = createFleet({ robots: 45, seed: 12, stream: 30 });
    for (let i = 0; i < 1200; i++) { f.advance(f.now + .5); for (const r of f.robots) expect(KIND[r.book.find(b => b.to === Infinity)!.cell]).not.toBe(FLOOR); }
  });
  it('hands the order of a broken robot to another one', () => {
    const f = createFleet({ robots: 12, seed: 2, stream: 10 });
    f.run(2);
    const r = f.robots.find(q => q.phase === 'toStation')!, order = r.order;
    f.break(r.id);
    expect(f.orders[order]!.robot).toBe(-1);
    f.run(4);
    expect(f.orders[order]!.done).toBeGreaterThan(0);
    expect(f.orders[order]!.robot).not.toBe(r.id);
    expect(f.events.some(e => e.type === 'handover' && e.order === order && e.from === r.id)).toBe(true);
    const p = f.pose(r.id);
    f.run(1);
    expect(f.pose(r.id)).toEqual(p);
  });
  it('empties an aisle before a person walks in, and keeps it empty', () => {
    const f = createFleet({ robots: 30, seed: 6, stream: 30 }), w = witness();
    f.run(2);
    f.closeAisle(2);
    watch(f, 3, w);
    expect(f.aisles[2]!.stage).toBe('inside');
    expect(f.personAt(2)).toBeGreaterThan(3);
    const cells = new Set(aisleCells(2));
    expect(f.robots.some(r => r.book.some(b => cells.has(b.cell) && b.to > f.now))).toBe(false);
    f.openAisle(2);
    watch(f, 2, w);
    expect(f.aisles[2]!.stage).toBe('open');
    f.closeAisle(2); f.run(2); f.openAisle(2); f.run(.05); f.closeAisle(2);
    watch(f, 3, w);
    expect(f.aisles[2]!.stage).toBe('inside');
    f.openAisle(2);
    watch(f, 2, w);
    expect(f.aisles[2]!.stage).toBe('open');
    expect(w.entries + w.collisions).toBe(0);
    const p = f.done;
    f.run(3);
    expect(f.done).toBeGreaterThan(p);
  });
  it('all robots stop at once without touching each other', () => {
    const f = createFleet({ robots: 40, seed: 3, stream: 30 }), w = witness();
    f.run(3);
    const at = f.robots.map(r => f.pose(r.id));
    for (const r of f.robots) f.loseLink(r.id, 5);
    let here: Float64Array | undefined;
    for (let i = 0; i < 40; i++) { f.advance(f.now + .1); here = look(f, w, here); }
    expect(w.collisions + w.jumps).toBe(0);
    f.robots.forEach((r, i) => { if (r.phase === 'lost') { const p = f.pose(r.id); expect(p.speed).toBe(0); expect(Math.hypot(p.x - at[i]!.x, p.z - at[i]!.z)).toBeLessThan(3); } });
  });
});

describe('what another program can ask for', () => {
  it('orders with deadlines, stations and zones', () => {
    const f = createFleet({ robots: 12, seed: 8 });
    f.setZones({ west: 4, east: 4 });
    const ids = f.addOrders([{ item: 3, due: 10, station: 2 }, { item: 9, due: 12 }, ...Array.from({ length: 30 }, (_, i) => ({ item: 20 + i, due: 40 }))]);
    let wrong = 0;
    for (let i = 0; i < 600; i++) { f.advance(f.now + 1); for (const r of f.robots) if (r.zone && r.phase === 'toShelf' && zoneOf(f.shelves[f.orders[r.order]!.shelf]!.slot) !== r.zone) wrong++; }
    expect(wrong).toBe(0);
    f.run(20);
    const out = f.results();
    expect(out).toMatchObject({ ordered: 32, done: 32, open: 0, late: 0, onTime: 32 });
    expect(ids).toHaveLength(32);
    expect(out.byStation[2]).toBeGreaterThan(0);
  });
  it('an urgent order goes first', () => {
    const f = createFleet({ robots: 3, seed: 8 });
    f.addOrders(Array.from({ length: 40 }, (_, i) => ({ item: i, due: 120 })));
    f.run(1);
    const [id] = f.addOrders([{ item: 77, due: 5 }]);
    f.run(4);
    expect(f.orders[id!]!.done).toBeGreaterThan(0);
    expect(f.orders[id!]!.done).toBeLessThanOrEqual(300);
  });
  it('charges robots, and sends the rest home', () => {
    const f = createFleet({ robots: 10, seed: 5, stream: 10, battery: [40, 60] });
    f.run(1);
    f.charge(3);
    f.run(4);
    expect(f.robots.filter(r => r.phase === 'parked' && r.on).length).toBeGreaterThanOrEqual(3);
    f.setRobots(4);
    f.run(4);
    expect(f.robots.filter(r => r.phase !== 'parked').length).toBeLessThanOrEqual(4);
    f.setRobots(999);
    expect(f.robots.filter(r => r.on)).toHaveLength(MAX_ROBOTS);
  });
  it('explains what is wrong with a request', () => {
    const f = createFleet();
    expect(() => f.addOrders([{ item: 999 }])).toThrow(/no item 999/);
    expect(() => f.addOrders([{ item: 1, station: 7 }])).toThrow(/no station 7/);
    expect(() => f.closeAisle(9)).toThrow(/no aisle 9/);
  });
});

describe('words', () => {
  it('says what happened, in full sentences', () => {
    expect(tell({ t: 0, type: 'broken', robot: 13, changed: 6, order: 3, waits: false })).toBe('Robot 14 stopped. Six robots changed their route. Its order goes to another robot.');
    expect(tell({ t: 0, type: 'closing', aisle: 1, inside: 1, changed: 1 })).toBe('Aisle 2 is being cleared. One robot inside drives out. One robot changed its route.');
  });
  it('the floor plan is consistent', () => {
    expect(new Set(SLOTS.map(slotName)).size).toBe(SLOTS.length);
    expect(DOCKS.length).toBe(MAX_ROBOTS);
    AISLES.forEach((_, i) => { for (const c of [...aisleCells(i), ...crossingCells(i)]) expect(KIND[c]).toBe(1); });
  });
});
