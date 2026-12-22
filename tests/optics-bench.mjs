import { domeNormals, shadeDome } from '../src/engine/pocket-optics.js';
import { viewVector } from '../src/engine/materials.js';
import assert from 'node:assert/strict';
const before = process.argv[2] ? await import(process.argv[2]) : null;
const settings = { plastic: 0.84, domeGloss: 0.96, domeIridescence: 0.76 };
const cases = ['round', 'capsule', 'oblong', 'softgel'].map((shape, i) => [shape, i ? 1.47 : 1]);
const views = Array.from({ length: 60 }, (_, i) =>
  viewVector(23 * Math.sin(i * 0.15), 26 * Math.cos(i * 0.15)),
);
const count = 56 * 56 * 4;
const input = cases.map(([shape, r]) => domeNormals(56, shape, r));
if (before)
  for (const [i, [shape, r]] of cases.entries()) {
    const orig = before.domeNormals(56, shape, r);
    const a = new Uint8ClampedArray(count),
      b = new Uint8ClampedArray(count);
    for (const v of views) {
      before.shadeDome(orig, v, settings, a);
      shadeDome(input[i], v, settings, b);
      assert.deepEqual(a, b);
    }
  }
function bench(fn) {
  const pixels = new Uint8ClampedArray(count),
    start = performance.now();
  for (const n of input) for (const v of views) fn(n, v, settings, pixels);
  return (performance.now() - start) / 240;
}
for (const fn of [before?.shadeDome, shadeDome].filter(Boolean)) {
  bench(fn);
  const times = Array.from({ length: 7 }, () => bench(fn)).sort((a, b) => a - b);
  console.log('median ms/tile', times[3].toFixed(4));
}
