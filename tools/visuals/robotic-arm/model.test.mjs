import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JOINT, simModel } from './model.mjs';

test('fifty turns of the motor are one turn of the arm', () => {
  /* counted tooth by tooth: each turn of the oval leaves the cup two teeth behind, until it is one whole turn of 100 teeth behind */
  let turns = 0, behind = 0; while (behind < JOINT.cup) { turns++; behind += JOINT.ring - JOINT.cup; }
  assert.equal(turns, 50); assert.equal(simModel().ratio, turns);
});
test('750 turns a minute are 90 degrees a second, the speed limit of the arm on the site', async () => {
  const { ARM } = await import('../../../site/src/systems/robotic-arm/sim.ts');
  assert.equal(simModel({ motorRpm: 750 }).armDegPerSec, 90); assert.ok(Math.abs(ARM.speed * 180 / Math.PI - 90) < 1e-9); assert.equal(ARM.payload, 2);
});
test('energy is never created: power out is four fifths of power in', () => {
  for (const loadKg of [.5, 1, 2, 2.9]) { const w = 750 * 2 * Math.PI / 60, arm = loadKg * 9.81 * .7, motor = arm / 40; assert.ok(Math.abs(arm * (w / 50) / (motor * w) - .8) < 1e-9); assert.equal(simModel({ loadKg }).motorNm, Math.round(motor * 100) / 100); }
});
test('the heaviest load is 2.9 kg', () => { assert.equal(simModel({ loadKg: 2.9 }).lifts, true); assert.equal(simModel({ loadKg: 3 }).lifts, false); });
test('without power nothing moves, and the brake holds every load of the lesson', () => { for (let k = 0; k <= 40; k++) { const s = simModel({ loadKg: k / 10 }, 'off'); assert.equal(s.held, true); assert.equal(s.armDegPerSec, 0); assert.equal(s.lifts, false); } });
