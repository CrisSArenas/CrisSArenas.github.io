import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLOOR, simModel } from './model.mjs';

/* drive both robots in small steps and look at every moment */
function drive(wait, grow) { const near = 2 * (FLOOR.body + grow); for (let t = 0; t < 14; t += .001) { const ax = t, bz = 6 - Math.max(0, t - wait); if (Math.abs(ax - 3) < near && Math.abs(bz - 3) < near) return t; } return null; }
test('the moment they touch is the one that is found by driving', () => { for (const wait of [0, .5, 1, 1.75]) { const t = drive(wait, 0); assert.ok(Math.abs(t - simModel({ wait }).touchExact) < .01, `${wait} ${t}`); } for (const wait of [2, 2.25, 4]) assert.equal(drive(wait, 0), null); });
test('no shared booking means that they never touch', () => { for (const v of ['margin', 'bare']) for (let wait = 0; wait <= 5; wait += .25) { const s = simModel({ wait }, v); if (s.free) assert.equal(drive(wait, 0), null); } });
test('2.25 seconds is the shortest wait with the margin, 2 without it', () => { const first = v => { for (let wait = 0; ; wait += .25) if (simModel({ wait }, v).free) return wait; }; assert.equal(first('margin'), 2.25); assert.equal(first('bare'), 2); });
test('size and margin are those of the fleet on the website', async () => { const { BODY, MARGIN } = await import('../../../site/src/systems/warehouse-fleet/motion.ts'); assert.equal(BODY, FLOOR.body); assert.equal(MARGIN, FLOOR.margin); });
