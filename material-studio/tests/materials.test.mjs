import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  LAYERS,
  sanitizeStyle,
  packed,
  viewVector,
  numericLimits,
} from '../src/engine/materials.js';
globalThis.window = {};
await import('../src/vendor/focus-pack.js');
const pack = window.BlistrPack;
test('all presets are versioned, distinct, JSON round trip', () => {
  const hashes = new Set();
  for (const a of PRESETS) {
    const p = sanitizeStyle(a),
      q = sanitizeStyle(JSON.parse(JSON.stringify(p)));
    assert.deepEqual(p, q);
    assert.equal(p.version, 1);
    hashes.add(JSON.stringify(p.rim) + JSON.stringify(p.field));
    for (const { id } of LAYERS) {
      assert.equal(packed(p[id]).length, 20);
      assert.ok([...packed(p[id])].every(Number.isFinite));
    }
  }
  assert.equal(hashes.size, PRESETS.length);
});
test('malformed style cannot inject markup, unbounded floats, incompatible schema', () => {
  const s = sanitizeStyle({
    name: '<bad>',
    rim: { kind: 99, tint: '<script>', opacity: 2, roughness: NaN, density: 1000 },
    object: { rearZ: -99 },
  });
  assert.equal(s.rim.kind, 6);
  assert.match(s.rim.tint, /^#[\da-f]{6}$/i);
  assert.equal(s.rim.opacity, 1);
  assert.equal(s.rim.density, 12);
  assert.equal(s.object.rearZ, 1.5);
  assert.throws(() => sanitizeStyle({ version: 999 }), /Несумісна/);
});
test('unit optical view vector, clamped independent of geometry', () => {
  for (const [x, y] of [
    [0, 0],
    [23, 26],
    [-90, 170],
    [12, -13],
  ]) {
    const v = viewVector(x, y, 27);
    assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-10);
    assert.ok(v[2] > 0.7);
  }
  assert.deepEqual(viewVector(150, 150, 27), viewVector(27, 27, 27));
});
test('Focus V5 geometry: counts 1–50, columns 2–5, all four shapes', () => {
  for (const shape of pack.shapes)
    for (let count = 1; count <= 50; count++)
      for (let layout = 2; layout <= 5; layout++) {
        const p = pack.spec({ count, layout, shape: shape.id });
        assert.equal(p.count, count);
        assert.equal(p.cols, layout);
        assert.equal(p.rows, Math.ceil(count / layout));
        assert.ok(p.ratio >= 0.68 && p.ratio <= 0.9);
      }
});
test('Focus V5 fit envelope at representative phone and desktop stage sizes', () => {
  let n = 0;
  for (const shape of pack.shapes)
    for (const count of [1, 8, 12, 28, 50])
      for (const layout of [2, 3, 4, 5])
        for (const [sw, sh] of [
          [294, 350],
          [358, 430],
          [390, 510],
          [768, 590],
        ]) {
          const size = pack.fitSize({ count, layout, shape: shape.id }, sw, sh);
          for (const x of [-23, 0, 23])
            for (const y of [-26, 0, 26]) {
              const roll = (y / 26) * 1.4,
                scale = pack.fitTiltScale(size, x, y, roll),
                e = pack.envelope(size, x, y, roll, scale);
              assert.ok(e.x <= sw / 2 + 1 && e.y <= sh / 2 + 1);
              n++;
            }
        }
  assert.ok(n > 2500);
});
test('Focus tear selection avoids adjacent used variants and stays stable', () => {
  const med = {
    id: 'qa',
    packNumber: 1,
    taken: { 1: '2026-01-01T00:00:00Z', 3: '2026-01-02T00:00:00Z' },
    foilTears: { 1: 2, 2: 4, 3: 1 },
  };
  for (const rand of [0, 0.2, 0.5, 0.999]) {
    const v = pack.chooseTearVariant(med, 2, () => rand);
    assert.ok(![1, 2, 4].includes(v));
    assert.ok(v >= 0 && v < 8);
  }
  assert.equal(pack.tearVariant(med, 1), 2);
});
