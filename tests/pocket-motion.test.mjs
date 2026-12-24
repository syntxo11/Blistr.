import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginMotion, updateMotion } from '../src/engine/pocket-motion.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.0001, a + ' expected ' + b);

test('Return follows the original CSS animation, including overshoot and settle', () => {
  const state = beginMotion(false);
  assert.equal(state.duration, 340);
  // Computed transform and opacity from the paused pill-return animation in A.
  for (const [ms, scale, alpha] of [
    [0, 0.72, 0.15],
    [32, 0.867844, 0.548943],
    [90, 0.987136, 0.870843],
    [160, 1.02642, 0.976834],
    [238, 1.035, 1],
    [270, 1.00737, 1],
    [330, 1.00007, 1],
    [340, 1, 1],
  ]) {
    const v = updateMotion(state, ms);
    near(v.pill, scale);
    near(v.opacity, alpha);
  }
  near(state.current.foil, 0);
  near(state.current.plastic, 1);
  near(state.current.dome, 0);
});

test('Film, pill, tear and specular dome have independent timelines', () => {
  const state = beginMotion(true);
  assert.equal(state.duration, 370);
  const v = updateMotion(state, 370 * 0.38);
  near(v.film, 0.88);
  near(v.plastic, 0.82);
  assert.ok(v.opacity > 0 && v.foil < 1);
  updateMotion(state, 170);
  near(v.opacity, 0);
  updateMotion(state, 270);
  near(v.foil, 1);
  near(v.tear, 1);
  assert.ok(v.plastic > 0.23);
  updateMotion(state, 370);
  near(v.film, 0.93);
  near(v.plastic, 0.23);
  near(v.pill, 0.71);
  near(v.dome, 1);
});

test('Reversals start at the last displayed state, independent of other pockets', () => {
  const a = beginMotion(true);
  const b = beginMotion(true);
  const snapshot = { ...updateMotion(a, 95) };
  updateMotion(b, 255);
  const undo = beginMotion(false, a);
  assert.deepEqual(updateMotion(undo, 0), snapshot);
  const again = beginMotion(true, undo);
  assert.deepEqual(updateMotion(again, 0), snapshot);
  updateMotion(undo, 340);
  assert.deepEqual(a.current, snapshot);
  assert.equal(b.current.opacity, 0);
  assert.equal(undo.current.opacity, 1);
});
