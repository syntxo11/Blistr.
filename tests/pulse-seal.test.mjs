import test from 'node:test';
import assert from 'node:assert/strict';
import { advancePulse, normalize, redeem, reserve } from '../src/engine/vault.js';
import { series, grade, pulseRoll, weight, effectScore } from '../src/engine/series.js';
import { PRESETS, visibleStyle, sanitizeStyle } from '../src/engine/materials.js';
test('four persisted taps, reload, stale second tab, guaranteed upgrade opportunity and a single reward', () => {
  let state = normalize();
  const original = reserve(state, 2, true, () => true),
    token = original.token;
  original.id = 8;
  assert.equal(redeem(state, 2, 8, token), null);
  assert.equal(advancePulse(state, 'another', 0), null);
  for (const [j, g] of [1, 2, 3, 4].entries()) {
    const seq = [0, 0.8, 0.955, 0.999];
    const roll = advancePulse(state, token, j, () => seq[j]);
    assert.equal(grade(roll.entry.id), g);
    state = normalize(JSON.parse(JSON.stringify(roll.next)));
    assert.equal(state.owned.length, j < 3 ? 4 : 5);
    assert.equal(advancePulse(state, token, j), null);
    if (j < 3) assert.equal(state.pending[2].taps, j + 1);
    else assert.ok(state.owned.includes(roll.entry.id));
  }
  assert.equal(state.opening, null);
});
test('all 44 finishes use the actual active effect count, in ascending order', () => {
  const styles = PRESETS.map((p, id) => ({
    score: effectScore(visibleStyle(sanitizeStyle(p))),
    tier: grade(id),
  })).sort((a, b) => a.score - b.score);
  assert.equal(styles.length, 44);
  assert.equal(new Set(styles.map((v) => v.tier)).size, 5);
  for (let i = 1; i < styles.length; i++) {
    assert.ok(styles[i].tier >= styles[i - 1].tier);
    if (styles[i].score === styles[i - 1].score) assert.equal(styles[i].tier, styles[i - 1].tier);
  }
});
test('best of four Pulse draws matches the displayed odds and never downgrades', () => {
  const pool = series[2].items,
    sum = pool.reduce((a, id) => a + weight(id), 0),
    counts = {};
  let seed = 341,
    rand = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 20000; i++) {
    let id = pulseRoll(pool, [], rand);
    for (let n = 1; n < 4; n++) {
      const replacement = pulseRoll(pool, [], rand);
      if (grade(replacement) > grade(id)) id = replacement;
    }
    counts[id] = (counts[id] || 0) + 1;
  }
  for (const id of pool) assert.ok(Math.abs(counts[id] / 20000 - weight(id) / sum) < 0.01);
  const missing = pool.at(-1);
  assert.equal(pulseRoll(pool, pool.slice(0, -1), rand), missing);
});
