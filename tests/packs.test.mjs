import { test } from 'node:test';
import assert from 'node:assert/strict';
import { series, ids, draw, readAlbum, gesture } from '../src/engine/series.js';
import { PRESETS, sanitizeStyle } from '../src/engine/materials.js';
test('All series grant unique skins until complete. Preview list contains valid IDs', () => {
  assert.equal(ids.length, new Set(ids).size);
  for (const { items } of series) {
    const got = [];
    for (const _ of items) {
      const id = draw(items, got);
      assert.ok(items.includes(id) && !got.includes(id));
      got.push(id);
      assert.ok(sanitizeStyle(PRESETS[id]).name);
    }
    assert.ok(items.includes(draw(items, got)));
  }
});
test('Album import validation and different gesture directions', () => {
  assert.deepEqual(readAlbum('["23",23,23,88]'), [23]);
  assert.deepEqual(readAlbum('invalid'), []);
  assert.equal(gesture('signal', 80, 0, 100, 200), 1);
  assert.equal(gesture('signal', -90, 0, 100, 200), 0);
  assert.equal(gesture('wild', 0, -110, 100, 200), 1);
  assert.equal(gesture('wild', 90, 0, 100, 200), 0);
});
import { seriesIndex, grade, weight } from '../src/engine/series.js';
import { existsSync } from 'node:fs';
test('All pack links select the requested wrapper and default to Peel', () => {
  for (const [i, s] of series.entries()) assert.equal(seriesIndex('#' + s.id), i);
  for (const hash of ['', '#unknown']) assert.equal(series[seriesIndex(hash)].id, 'peel');
  assert.equal(gesture('peel', -60, 140, 110, 180), 1);
  assert.equal(gesture('peel', 20, -90, 110, 180), 0);
});
test('Every style has a thumbnail and exactly one series, with five rarity grades', () => {
  assert.equal(ids.length, 38);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(ids.map(grade)).size, 5);
  for (const id of ids) {
    const p = PRESETS[id];
    assert.ok(existsSync('src/assets/' + (p.art ? 'art/' + p.art : 'samples/' + id) + '.webp'));
    assert.ok(weight(id) > 0);
  }
});
test('Each probability interval selects the expected skin before duplicates', () => {
  for (const { items } of series) {
    const total = items.reduce((a, x) => a + weight(x), 0);
    let edge = 0;
    for (const id of items) {
      assert.equal(
        draw(items, [], () => (edge + 0.5) / total),
        id,
      );
      edge += weight(id);
    }
    assert.notEqual(
      draw(items, items, () => 0.999999),
      items.at(-1),
    );
  }
});

import { breaksSeal } from '../src/engine/series.js';
import { assignDefaults } from '../src/engine/vault.js';
test('opening requires deliberate movement in the direction of the seal', () => {
  for (const [kind, x, y] of [
    ['signal', 40, 0],
    ['wild', 0, -44],
    ['peel', 0, 78],
  ]) {
    assert.equal(breaksSeal(kind, x, y, 180, 320), true);
    assert.equal(breaksSeal(kind, -x, -y, 180, 320), false);
    assert.equal(breaksSeal(kind, x / 5, y / 5, 180, 320), false);
  }
});
test('only automatic honey softgels switch to ivory', () => {
  const meds = [
    { shape: 'softgel', color: 'honey' },
    { shape: 'softgel', color: 'honey', customTint: true },
    { shape: 'softgel', color: 'sage' },
    { shape: 'round', color: 'honey' },
  ];
  assignDefaults(meds);
  assert.deepEqual(
    meds.map((m) => m.color),
    ['ivory', 'honey', 'sage', 'honey'],
  );
});

test('the 30% boundary is identical for all foil gestures', () => {
  for (const [kind, x, y] of [
    ['signal', 134, 0],
    ['wild', 0, -126],
    ['peel', 0, 222],
  ]) {
    assert.ok(Math.abs(gesture(kind, x * 0.18, y * 0.18, 200, 300) - 0.18) < 0.00001);
    assert.ok(!breaksSeal(kind, x * 0.2999, y * 0.2999, 200, 300));
    assert.ok(breaksSeal(kind, x * 0.3, y * 0.3, 200, 300));
    assert.ok(!breaksSeal(kind, -x, -y, 200, 300));
  }
  assert.equal(gesture('pulse', 30, -120, 200, 300), 0);
});
