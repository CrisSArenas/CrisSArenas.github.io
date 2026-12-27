import { describe, expect, it } from 'vitest';
import { DT, Flight, LIMITS, Navigator, Rng, STAGE, WIND_LIMIT, airDensity, cleared, windShare, type Sensed } from './sim.ts';
import { anyWind, breakAltimeter } from './proof.ts';

const fly = (o: { wind?: number; seed?: number }, each?: (f: Flight) => void) => { const f = new Flight(o); f.finish(each); return f; };

describe('the machine and the air', () => {
  it('never pushes outside the throttle range, swivels too far or uses fuel that is not there', () => {
    for (let seed = 1; seed < 12; seed++) {
      let last = Infinity, thrust = 0, swivel = 0, fin = 0, refilled = 0;
      const f = fly({ wind: 9, seed }, f => { thrust = Math.max(thrust, f.thrust); swivel = Math.max(swivel, Math.abs(f.gx), Math.abs(f.gz)); fin = Math.max(fin, Math.abs(f.fx), Math.abs(f.fz)); if (f.fuel > last) refilled++; last = f.fuel; });
      expect(thrust).toBeLessThan(STAGE.thrust * 1.06); expect(swivel).toBeLessThanOrEqual(STAGE.swivel + 1e-9); expect(fin).toBeLessThanOrEqual(STAGE.fin + 1e-9);
      expect(refilled).toBe(0); expect(f.fuel).toBeGreaterThan(0);
    }
  });
  it('burns fuel at thrust divided by exhaust speed', () => {
    let pushed = 0;
    const f = new Flight({ wind: 0, seed: 4 }), before = f.fuel;
    f.finish(x => { pushed += x.thrust * DT; });
    expect((before - f.fuel) / (pushed / (STAGE.isp * 9.80665))).toBeCloseTo(1, 2);
  });
  it('cannot hover: the lowest thrust is more than the weight, even at the start of the burn', () => {
    expect(STAGE.thrust * STAGE.low).toBeGreaterThan((STAGE.dry + 3000) * 9.80665);
  });
  it('falls close to the speed at which air drag equals weight', () => {
    const f = new Flight({ wind: 0, seed: 2 });
    f.failStart(); f.failStart();
    let near = 0;
    f.finish(x => { if (x.height > 50 && x.height < 100) near = -x.vy; });
    expect(near / Math.sqrt(2 * f.mass * 9.80665 / (airDensity(0) * 18))).toBeGreaterThan(.93);
    expect(near / Math.sqrt(2 * f.mass * 9.80665 / (airDensity(0) * 18))).toBeLessThan(1.1);
  });
  it('has more wind higher up', () => { expect(windShare(1000)).toBeGreaterThan(1.7); expect(windShare(10)).toBeCloseTo(1, 9); });
  it('is the same flight for the same seed', () => { expect(fly({ wind: 7, seed: 31 }).result).toEqual(fly({ wind: 7, seed: 31 }).result); });
});

describe('landing', () => {
  it('lands inside every limit in any wind it accepts, with at most one rare miss', () => {
    let landed = 0;
    for (let seed = 500; seed < 580; seed++) { const f = fly({ wind: anyWind(new Rng(seed)), seed }); landed += Number(f.result!.landed); expect(f.result!.standing).toBe(true); expect(f.altimeterOk).toBe(true); }
    expect(landed).toBeGreaterThanOrEqual(79);
  });
  it('uses the second igniter when the first start fails', () => {
    for (let seed = 1; seed < 30; seed++) { const f = new Flight({ wind: 5, seed }); f.failStart(); f.finish(); expect(f.pilot.tries).toBe(2); expect(f.result!.landed).toBe(true); }
  });
  it('comes down on empty ground when the engine never starts, and says so', () => {
    for (const wind of [0, 5, 10]) for (let seed = 1; seed < 12; seed++) {
      const f = new Flight({ wind, seed }); f.failStart(); f.failStart(); f.finish();
      expect(f.result!.landed).toBe(false); expect(f.destroyed).toBe(true); expect(f.result!.off).toBeGreaterThan(35);
      expect(f.notes.at(-1)!.now).toBe('Lost, but the pad is safe');
    }
  });
  it('refuses wind above the limit, and does not fake a success there', () => {
    expect(cleared(WIND_LIMIT)).toBe(true); expect(cleared(WIND_LIMIT + 1)).toBe(false);
    for (let seed = 1; seed < 15; seed++) { const f = fly({ wind: 22, seed }); expect(f.result!.landed).toBe(false); expect(['warn', 'bad']).toContain(f.notes.at(-1)!.tone); }
  });
  it('calls a landing good only when all four figures are inside their limits and it stands', () => {
    for (let seed = 1; seed < 40; seed++) { const r = fly({ wind: 14, seed }).result!; expect(r.landed).toBe(r.standing && r.down <= LIMITS.down && r.side <= LIMITS.side && r.tilt <= LIMITS.tilt && r.off <= LIMITS.off); }
  });
});

describe('sensors', () => {
  it('finds every broken altimeter and nearly always still lands', () => {
    let landed = 0;
    for (let seed = 700; seed < 780; seed++) { const r = new Rng(seed), f = new Flight({ wind: anyWind(r), seed }); f.finish(breakAltimeter(f, r) as (f: Flight) => void); expect(f.altimeterOk, `seed ${seed}`).toBe(false); expect(f.pilot.nav.satelliteOk).toBe(true); landed += Number(f.result!.landed); }
    expect(landed).toBeGreaterThanOrEqual(77);
  });
  it('blames the satellite receiver when that is the broken one', () => {
    for (let seed = 1; seed < 25; seed++) { const f = new Flight({ wind: 4, seed }); let hit = false; f.finish(x => { if (!hit && x.t > 12) { hit = true; x.failSatellite(seed % 2 ? 60 : -60); } }); expect(f.pilot.nav.satelliteOk).toBe(false); expect(f.altimeterOk).toBe(true); }
  });
  it('ignores values that are not numbers', () => {
    const n = new Navigator(0, 1016, 0, 0, 0, 0), s: Sensed = { dv: [0, 0, 0], da: [0, 0, 0], sat: null, alt: NaN, pressure: 0, contact: false };
    for (let i = 0; i < 100; i++) { s.dv = i % 7 ? [0, 9.80665 * .02, 0] : [NaN, NaN, NaN]; s.da = i % 5 ? [0, 0, 0] : [NaN, 0, 0]; s.sat = i % 10 ? null : { x: NaN, y: NaN, z: NaN, vx: NaN, vy: NaN, vz: NaN }; n.tick(s, .02); }
    for (const v of [n.x.x, n.y.x, n.z.x, n.y.v, n.qw, n.ux, n.uy]) expect(Number.isFinite(v)).toBe(true);
  });
  it('knows its height within half a meter at the end', () => {
    for (let seed = 1; seed < 40; seed++) { let worst = 0; fly({ wind: 6, seed }, f => { if (!f.touched && f.height < 5) worst = Math.max(worst, Math.abs(f.pilot.height - f.height)); }); expect(worst).toBeLessThan(.5); }
  });
});
