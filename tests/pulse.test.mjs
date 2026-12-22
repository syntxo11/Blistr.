import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { cut, rotate } from '../src/engine/pulse.js';
import { shuffleStyle } from '../src/engine/shuffle.js';
import { sanitizeStyle } from '../src/engine/materials.js';
import { prints } from '../src/engine/prints.js';
test('four sectors share closed solid edges, both caps and walls', () => {
  const faces = cut(),
    edges = new Map();
  assert.equal(new Set(faces.map((f) => f.group)).size, 4);
  for (const { points } of faces) {
    for (let i = 0; i < 3; i++) {
      const k = [points[i], points[(i + 1) % 3]]
        .map((v) => v.map((x) => Math.round(x * 100)).join(','))
        .sort()
        .join('/');
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  }
  assert.ok([...edges.values()].every((n) => n === 2));
  assert.equal(faces.length, 256);
});
test('3D rotations preserve lengths and turn a point edge-on', () => {
  const p = rotate([100, 0, 0], 0, Math.PI / 2, 0);
  assert.ok(Math.abs(p[0]) < 1e-6 && p[2] === -100);
});
test('art plates exist and random styles survive export', () => {
  for (const a of prints) {
    for (const k of ['sky', 'front', 'metal'])
      assert.ok(existsSync('src/assets/art/' + a.id + '-' + k + '.webp'));
    const r = shuffleStyle(a.id);
    assert.notEqual(a.id, r.art);
    assert.deepEqual(r, sanitizeStyle(JSON.parse(JSON.stringify(r))));
  }
});
import { crystal } from '../src/engine/pulse.js';
import { colors } from '../src/engine/series.js';
test('Unselected Pulse and all loot grades have valid colors during reveal', () => {
  let faces = 0;
  const gradient = {
    addColorStop(k, col) {
      assert.ok(!col.includes('NaN'));
      faces++;
    },
  };
  const noop = () => {};
  const ctx = new Proxy(
    { createLinearGradient: () => gradient, createRadialGradient: () => gradient },
    { get: (obj, k) => obj[k] || noop },
  );
  for (const tint of ['#fff', ...colors])
    for (const a of [0, 0.25, 0.5, 0.75, 1]) crystal(ctx, 526, a, 0.6, 0.4, 0.7, tint, a === 1 ? 0.7 : 0);
  assert.ok(faces > 5000);
});
