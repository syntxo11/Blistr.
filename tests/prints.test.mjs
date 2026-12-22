import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS, sanitizeStyle, packed } from '../src/engine/materials.js';
test('allowlisted prints and legacy styles', () => {
  assert.equal(sanitizeStyle({ art: '../x' }).art, '');
  assert.equal(sanitizeStyle({ version: 1 }).field.scroll, 7.5);
  const arts = PRESETS.filter((p) => p.art);
  assert.equal(arts.length, 13);
  for (const p of arts)
    assert.equal(readFileSync('src/assets/art/' + p.art + '.webp').toString('ascii', 8, 12), 'WEBP');
});
test('directional scroll reaches the shader including stationary border', () => {
  for (const [idx, layer, v] of [
    [9, 'rim', 0],
    [10, 'field', 1],
    [11, 'front', 3],
  ])
    assert.equal(packed(sanitizeStyle(PRESETS[idx])[layer])[11], v);
});
import { separate, prints, artDefaults } from '../src/engine/prints.js';
test('ink separations preserve outline, alpha, gold, neutral pearl and jade pigment', () => {
  assert.deepEqual(separate(0, 0, 0, 1), [0, 0, 0]);
  assert.deepEqual(separate(1, 0.7, 0.1, 0), [0, 0, 0]);
  assert.deepEqual(separate(1, 0.7, 0.12, 1), [1, 0, 0]);
  assert.deepEqual(separate(1, 1, 1, 1), [0, 0, 1]);
  assert.deepEqual(separate(0.17, 0.95, 0.8, 1), [0, 1, 0]);
});
test('independent scene and coating controls, import guards and old styles', () => {
  assert.deepEqual(sanitizeStyle({ art: 'koi' }).artLayers, artDefaults);
  const style = sanitizeStyle({
    art: 'pyra',
    backdrop: 'aurora',
    artLayers: { sky: -1, near: 2, subject: 0, finish: 99, caption: false },
  });
  assert.deepEqual(style.artLayers, {
    ...artDefaults,
    sky: 0,
    near: 1,
    subject: 0,
    finish: 3,
    caption: false,
  });
  assert.equal(style.backdrop, 'aurora');
  assert.equal(style.art, 'amalfi');
  assert.deepEqual(sanitizeStyle(JSON.parse(JSON.stringify(style))), style);
  assert.equal(sanitizeStyle({ backdrop: '../../x' }).backdrop, '');
  assert.equal(prints.filter((p) => p.scene).length, 0);
});
