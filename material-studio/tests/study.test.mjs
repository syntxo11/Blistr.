import { test } from 'node:test';
import assert from 'node:assert/strict';
import { models, coats, breaks, facets, relief, paint } from '../src/engine/pill-surface.js';
test('All relief maps contain normalized normals, finite thickness and smooth clear edges', () => {
  for (let i = 0; i < models.length; i++) {
    const { v, w, n } = relief(i, 116);
    assert(w > 50 && w <= n);
    let fill = 0;
    for (let j = 0; j < v.length; j += 7) {
      if (!v[j + 5]) continue;
      fill++;
      assert(Math.abs(Math.hypot(v[j], v[j + 1], v[j + 2]) - 1) < 1e-5);
      assert(v[j + 3] > 0 && v[j + 3] <= 1);
    }
    assert(fill > w * n * 0.67 && fill < w * n);
  }
});
test('Every tear has a stable seeded edge and angle-dependent depth', () => {
  const forms = new Set();
  for (let i = 0; i < breaks.length; i++) {
    const rest = facets(i, 3, 0, 0, 0),
      open = facets(i, 3, 1, 0, 0);
    assert(rest.every((f) => f.angle === 0));
    assert.deepEqual(open, facets(i, 3, 1, 0, 0));
    assert.notDeepEqual(open, facets(i, 3, 1, 1, -1));
    assert.notDeepEqual(open, facets(i, 4, 1, 0, 0));
    forms.add(open.length);
  }
  assert.equal(forms.size, breaks.length);
});
test('The six finishes change actual pixels for all six forms', () => {
  let data;
  const ctx = {
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: (im) => (data = im.data),
    createLinearGradient: () => ({ addColorStop() {} }),
    scale() {},
    beginPath() {},
    ellipse() {},
    stroke() {},
    fill() {},
  };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  const canvas = {
    width: 160,
    getContext: () =>
      new Proxy(
        {
          canvas,
          createLinearGradient: ctx.createLinearGradient,
          createRadialGradient: ctx.createLinearGradient,
        },
        { get: (t, k) => t[k] ?? (() => {}) },
      ),
  };
  for (let m = 0; m < models.length; m++) {
    const set = new Set();
    for (let s = 0; s < coats.length; s++) {
      paint(canvas, m, s, 0, 0, 0, 0.1, 0.2);
      set.add(Buffer.from(data).toString('base64'));
      for (let f = 0; f < 4; f++) paint(canvas, m, s, f, 0, 1, 0.4, -0.8);
    }
    assert.equal(set.size, coats.length);
  }
  delete globalThis.document;
});
