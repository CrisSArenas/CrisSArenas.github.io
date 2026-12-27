import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BEARING, simModel } from './model.mjs';

/* rolled by hand: turn the shaft in tiny steps, let each ball move at the mean speed of the two surfaces it touches, and count the passes */
function count(where, turns = 400) {
  const pitch = 1, ball = BEARING.ratio, inner = (pitch - ball) / 2, step = 1e-3; let shaft = 0, cage = 0, passes = 0, was = 0;
  for (let i = 0; i < turns / step; i++) {
    const surface = inner * step; shaft += step; cage += (surface + 0) / 2 / (pitch / 2);
    const met = Math.floor((where === 'outer' ? cage : shaft - cage) * BEARING.balls); passes += met - was; was = met;
  }
  return passes / turns;
}
test('counting the balls gives the same rhythm as the formula', () => { for (const w of ['outer', 'inner']) assert.ok(Math.abs(count(w) - simModel({}, w).perTurn) < .01, w); });
test('the lesson and the website use the same bearing', async () => { const { KNOCKS } = await import('../../../site/src/systems/machine-fault-detector/signal.ts'); assert.equal(simModel({}, 'outer').perTurn, Math.round(KNOCKS.outer * 100) / 100); assert.equal(simModel({}, 'inner').perTurn, Math.round(KNOCKS.inner * 100) / 100); });
test('every ball passes one of the two rings: together eight in each turn', () => { assert.ok(Math.abs(simModel({}, 'outer').perTurn + simModel({}, 'inner').perTurn - 8) < 1e-9); });
test('99 knocks a second at 20 turns a second fit the inner ring only', () => { assert.equal(simModel({ speed: 20 }, 'inner').perSecond, 99); assert.equal(simModel({ speed: 20 }, 'outer').perSecond, 61); assert.equal(simModel({ speed: 20 }, 'healthy').perSecond, 0); });
