import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { IDLE, mix, simModel } from './model.mjs';

/* the real firmware does the same mixing: its C source, run by the interpreter of the website */
const source = readFileSync(new URL('../../../firmware/flight-controller/flight.c', import.meta.url), 'utf8') + '\nvoid lesson_mix(float t, float r, float p, float y) { thrust = t; turn[0] = r; turn[1] = p; turn[2] = y; mix(); }\n';
test('the lesson and the firmware in C give every motor the same work', async () => {
  const { interpret } = await import('../../../site/src/systems/flight-controller/chip.ts'); let seed = 7, worst = 0; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  for (let i = 0; i < 60; i++) {
    const w = [rnd(), rnd() * .8 - .4, rnd() * .8 - .4, rnd() * .4 - .2], chip = interpret(source); for (let k = 0; k < 120; k++) chip.call('lesson_mix', w);
    mix(...w).forEach((share, m) => { worst = Math.max(worst, Math.abs(Math.sqrt(Math.max(0, share)) - chip.read('speed', m) / 1000)); });
  }
  assert.ok(worst < 1e-3, `largest difference ${worst}`);
});
test('leaning does not change the lift, and turning changes neither', () => { const a = simModel({ lift: 40, roll: 15 }), b = simModel({ lift: 40, yaw: 10 }); assert.equal(a.gotLift, 40); assert.equal(b.gotLift, 40); assert.ok(Math.abs(b.gotRoll) < 1e-9 && Math.abs(b.gotPitch) < 1e-9); });
test('at the limit the firmware keeps the whole balance, and plain cutting does not', () => { const p = { lift: 85, roll: 25, yaw: 10 }, a = simModel(p), b = simModel(p, 'naive'); assert.equal(a.balance, 100); assert.equal(a.gotLift, 65); assert.equal(b.balance, 80); });
test('no motor is ever asked for more than it has', () => { for (let l = 0; l <= 100; l += 10) for (let r = -40; r <= 40; r += 10) for (let y = -20; y <= 20; y += 10) for (const m of simModel({ lift: l, roll: r, pitch: r / 2, yaw: y }).motors) assert.ok(m <= 1 + 1e-9 && m >= IDLE - 1e-9); });
