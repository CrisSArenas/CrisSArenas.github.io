import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STAGE, simModel } from './model.mjs';

/* flown in small time steps, without the formula */
function fly({ startAt, power }) { let h = startAt, v = STAGE.speed, t = 0, dt = 1e-3; while (h > 0 && v > 0) { v -= (power * STAGE.thrust / STAGE.mass - STAGE.g) * dt; h -= v * dt; t += dt; } return { h, v, t }; }
test('the formula agrees with a flight in small steps', () => {
  for (const startAt of [600, 1500, 2500]) for (const power of [60, 75, 100]) { const s = simModel({ startAt, power }, 'fixed'), f = fly(s); if (s.hitsAt) assert.ok(Math.abs(f.v - s.hitsAt) < 1, `${startAt} ${power}`); else assert.ok(Math.abs(f.h - s.stopsAt) < 1.5, `${startAt} ${power} ${f.h} ${s.stopsAt}`); assert.ok(Math.abs(f.t - s.seconds) < .1); }
});
test('the stage has the numbers of the simulation on the website', async () => { const { STAGE: W } = await import('../../../site/src/systems/rocket-landing/sim.ts'); for (const [a, b] of [[W.thrust, STAGE.thrust], [W.low, STAGE.low], [W.isp, STAGE.isp], [W.fuel, STAGE.fuel]]) assert.equal(a, b); assert.ok(STAGE.mass > W.dry && STAGE.mass < W.dry + W.fuel); });
test('it cannot hover: its lowest power pushes harder than it weighs', () => { const s = simModel(); assert.ok(s.lowestPushTonnes > s.weightTonnes); });
test('1,200 meters is the last chance on the slider', () => { assert.equal(simModel({ startAt: 1200 }).lands, true); assert.equal(simModel({ startAt: 1150 }).lands, false); });
test('a later start saves fuel', () => { assert.ok(simModel({ startAt: 1200 }).fuelKg < simModel({ startAt: 2000 }).fuelKg); });
