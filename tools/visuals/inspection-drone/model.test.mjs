import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DRONE, leanFor, simModel } from './model.mjs';

/* a point with the drone's mass, pushed by propellers and wind, in small steps: at the right lean it neither climbs nor drifts */
test('at the calculated lean, the drone stays where it is', () => {
  for (const wind of [4, 12, 18]) { const a = leanFor(wind) * Math.PI / 180, push = DRONE.mass * DRONE.g / Math.cos(a); let x = 0, y = 0, vx = 0, vy = 0; const dt = 1e-3; for (let i = 0; i < 4000; i++) { const air = wind - vx, f = (.5 * 1.2 * .05 * Math.abs(air) + .25) * air; vx += (push * Math.sin(a) * -1 + f) / DRONE.mass * dt; vy += (push * Math.cos(a) / DRONE.mass - DRONE.g) * dt; x += vx * dt; y += vy * dt; } assert.ok(Math.abs(x) < .001 && Math.abs(y) < .001, `${wind} ${x} ${y}`); }
});
test('with less lean, the wind carries it away', () => { const wind = 12, a = .7 * leanFor(wind) * Math.PI / 180; assert.ok(35.316 * Math.tan(a) < 7.3); });
test('15 is the strongest wind for the way home with a gust of 6', () => { assert.equal(simModel({ wind: 15, gust: 6 }, 'home').holds, true); assert.equal(simModel({ wind: 16, gust: 6 }, 'home').holds, false); });
test('mass, drag and lean are those of the drone on the website', async () => { const { DRONE: D } = await import('../../../site/src/systems/inspection-drone/sim.ts'); assert.equal(D.mass, DRONE.mass); assert.equal(D.area, DRONE.area); assert.equal(D.rotorDrag, DRONE.rotorDrag); assert.ok(Math.abs(D.tilt * 180 / Math.PI - DRONE.maxLean) < 1e-9); });
