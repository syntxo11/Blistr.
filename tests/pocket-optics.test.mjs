import { test } from 'node:test';
import assert from 'node:assert/strict';
import { domeNormals, shadeDome } from '../src/engine/pocket-optics.js';
import { sanitizeStyle, viewVector } from '../src/engine/materials.js';

const size = 56;
const object = sanitizeStyle({}).object;
const render = (field, x, y, settings = object) => {
  const pixels = new Uint8ClampedArray(size * size * 4);
  shadeDome(field, viewVector(x, y), settings, pixels);
  return pixels;
};

test('dome light moves on tilt and stays within the pocket contour', () => {
  for (const [shape, aspect] of [
    ['round', 1],
    ['oblong', 0.7],
    ['capsule', 1.5],
    ['softgel', 0.71],
  ]) {
    const field = domeNormals(size, shape, aspect);
    const front = render(field, 0, 0);
    const tilt = render(field, 17, -24);
    let moved = 0,
      peak = 0;
    for (let i = 0; i < size * size; i++) {
      if (!field[i * 6 + 3]) assert.equal(tilt[i * 4 + 3], 0);
      peak = Math.max(peak, tilt[i * 4 + 3]);
      if (Math.abs(front[i * 4 + 3] - tilt[i * 4 + 3]) > 25) moved++;
    }
    assert.ok(peak >= 130, 'the clear plastic has a visible specular highlight');
    assert.ok(moved > 180, 'the highlight shifts over the curved film');
    assert.deepEqual(front, render(field, 0, 0));
  }
});

test('a saved style can independently turn off gloss and interference', () => {
  const field = domeNormals(size, 'round', 1);
  const oldStyle = sanitizeStyle({ version: 1, object: { plastic: 0.7 } });
  assert.ok(oldStyle.object.domeGloss > 0 && oldStyle.object.domeIridescence > 0);
  const hidden = sanitizeStyle({ object: { domeGloss: -1, domeIridescence: 0 } });
  assert.ok(render(field, 13, 20, hidden.object).every((x) => x === 0));
  const edgeOnly = render(field, 13, 20, { ...object, domeGloss: 0 });
  const beamOnly = render(field, 13, 20, { ...object, domeIridescence: 0 });
  assert.ok(edgeOnly.some((x) => x > 0));
  assert.ok(beamOnly.some((x) => x > 0));
  assert.notDeepEqual(edgeOnly, beamOnly);
});
