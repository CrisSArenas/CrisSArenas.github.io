import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOG, W, simModel } from './model.mjs';

/* the pendulum in small steps: the body accelerates away from the point where the feet press */
function swing(speed, press, seconds) { let x = 0, v = speed; const dt = 1e-5; for (let t = 0; t < seconds; t += dt) { v += W * W * (x - press(t)) * dt; x += v * dt; } return { x, v }; }
test('standing on the spot brings the body to rest right above it', () => { for (const speed of [.4, .8]) { const spot = simModel({ speed }).start, e = swing(speed, () => spot, 1.2); assert.ok(Math.abs(e.x - spot) < .01 && Math.abs(e.v) < .02, `${speed} ${e.x} ${spot}`); } });
test('after a step onto the spot the body comes to rest too', () => { for (const time of [.12, .16, .24]) { const s = simModel({ speed: 1.5, time }), e = swing(1.5, t => (t < time ? DOG.side : s.land), time + 1.2); assert.ok(Math.abs(e.x - s.land) < .02, `${time} ${e.x} ${s.land}`); } });
test('without a step it runs away from the feet', () => { assert.ok(swing(1.5, () => DOG.side, .8).x > 2); assert.equal(simModel({ speed: 1.5 }, 'stand').stands, false); });
test('at 2.5 meters a second, 0.20 seconds is the slowest step that works', () => { assert.equal(simModel({ speed: 2.5, time: .2 }).stands, true); assert.equal(simModel({ speed: 2.5, time: .22 }).stands, false); });
test('size, height and reach belong to the robot of the website', async () => { const { ROBOT } = await import('../../../site/src/systems/four-legged-robot/leg.ts'); assert.equal(ROBOT.height, DOG.height); assert.ok(Math.abs(ROBOT.hipZ + ROBOT.side - DOG.side) < 1e-9); const leg = .95 * (ROBOT.thigh + ROBOT.shank); assert.ok(Math.abs(Math.sqrt(leg ** 2 - DOG.height ** 2) - DOG.reach) < .01); });
