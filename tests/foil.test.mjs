import test from 'node:test';
import assert from 'node:assert/strict';
import { MaterialEngine } from '../src/engine/renderer.js';
import { SoftwareSurface } from '../src/engine/software.js';
import { PRESETS, visibleStyle, sanitizeStyle, viewVector } from '../src/engine/materials.js';
import { all } from '../src/engine/vault.js';

test('A busy foil renderer retains only the latest pending tilt', () => {
  const sent = [];
  const engine = Object.assign(Object.create(MaterialEngine.prototype), {
    worker: { postMessage: (v) => sent.push(v) },
  });
  for (let i = 1; i <= 120; i++) engine.sendFoil(i);
  assert.deepEqual(sent, [1]);
  assert.equal(engine.latestFoil, 120);
  engine.pendingFoil = false;
  engine.sendFoil(engine.latestFoil);
  assert.deepEqual(sent, [1, 120]);
  assert.equal(engine.latestFoil, null);
});
test('Worker output matches direct RGBA for 44 skins, 3 planes and 3 poses', async () => {
  globalThis.ImageData = class {
    constructor(w, h) {
      this.width = w;
      this.height = h;
      this.data = new Uint8ClampedArray(w * h * 4);
    }
  };
  let result;
  globalThis.self = {
    postMessage: (v, transfer) => {
      result = structuredClone(v, { transfer });
    },
  };
  await import('../src/engine/foil-worker.js');
  const texture = { w: 32, h: 32, data: Uint8Array.from({ length: 4096 }, (_, i) => (i * 31) % 256) };
  const textures = Object.fromEntries(
    'phase micro spectrum thin ilettRamp ilettMask dust gold opal'.split(' ').map((k) => [k, texture]),
  );
  self.onmessage({ data: { textures } });
  const direct = [0, 1, 2].map(
    (i) =>
      new SoftwareSurface(
        { getContext: () => ({ createImageData: (w, h) => new ImageData(w, h), putImageData() {} }) },
        textures,
        i,
      ),
  );
  for (const id of all) {
    const style = visibleStyle(sanitizeStyle(PRESETS[id]));
    for (const [x, y] of [
      [0, 0],
      [12, -18],
      [-23, 26],
    ]) {
      const jobs = ['field', 'rear', 'front'].map((key, i) => ({
        i,
        args: [24, 36, viewVector(x, y), style[key], style.rim, 0.05],
      }));
      self.onmessage({ data: { jobs, revision: id } });
      assert.equal(result.revision, id);
      for (const { i, args } of jobs) {
        direct[i].render(...args);
        assert.deepEqual(result.frames[i].pixels, direct[i].image.data);
      }
    }
  }
});
test('The worker can reclaim a presented buffer and resize without stale pixels', async () => {
  let frame;
  globalThis.self = {
    postMessage: (v, transfer) => {
      frame = structuredClone(v, { transfer }).frames[0];
    },
  };
  await import('../src/engine/foil-worker.js?pool');
  const texture = { w: 32, h: 32, data: Uint8Array.from({ length: 4096 }, (_, i) => (i * 31) % 256) };
  const textures = Object.fromEntries(
    'phase micro spectrum thin ilettRamp ilettMask dust gold opal'.split(' ').map((k) => [k, texture]),
  );
  self.onmessage({ data: { textures } });
  const s = sanitizeStyle(PRESETS[41]);
  const direct = new SoftwareSurface(
    {
      getContext: () => ({
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
      }),
    },
    textures,
    0,
  );
  for (const [w, h, x] of [
    [24, 36, 0],
    [24, 36, 7],
    [30, 40, 9],
    [30, 40, 0],
  ]) {
    const args = [w, h, viewVector(x, 10), s.field, s.rim, 0.05];
    self.onmessage({ data: { jobs: [{ i: 0, args }], recycle: frame ? [frame.pixels] : [] } });
    direct.render(...args);
    assert.deepEqual(frame.pixels, direct.image.data);
  }
});
test('the first composite waits for the worker and both illustrated planes', () => {
  let count = 0;
  const surface = () => ({ draws: 0, canvas: { hidden: false } });
  const plate = () => ({ el: { parentNode: {} }, presented: false });
  const engine = Object.assign(Object.create(MaterialEngine.prototype), {
    onPresented: () => count++,
    surfaces: [surface(), surface(), surface()],
    inkToken: {},
  });
  engine.surfaces[0].draws = 1;
  engine.surfaces[1].canvas.hidden = true;
  engine.checkPresentation();
  assert.equal(count, 0);
  engine.surfaces[2].draws = 1;
  engine.checkPresentation();
  assert.equal(count, 0);
  engine.plates = [plate(), plate()];
  engine.plates[0].presented = true;
  engine.checkPresentation();
  assert.equal(count, 0);
  engine.plates[1].presented = true;
  engine.checkPresentation();
  engine.checkPresentation();
  assert.equal(count, 1);
});
