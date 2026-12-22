import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MaterialEngine } from '../src/engine/renderer.js';
import { PRESETS, sanitizeStyle, visibleStyle } from '../src/engine/materials.js';
import { prints } from '../src/engine/prints.js';

test('Baked RGB maps and fallback alpha masks exist for every illustration', () => {
  for (const { id } of prints)
    for (const part of ['sky', 'front']) {
      const dims = part === 'sky' ? [480, 672] : [800, 1120];
      for (const suffix of part === 'sky' ? ['', '-0', '-1', '-2'] : ['', '-1', '-2']) {
        const buf = readFileSync('src/assets/masks/' + id + '-' + part + suffix + '.png');
        assert.deepEqual([buf.readUInt32BE(16), buf.readUInt32BE(20)], dims);
      }
    }
});
test('Home and preview share one device and submit independent passes', async () => {
  // API doubles only. Actual shader compilation is tested in tools/verify-gles.py.
  let contexts = 0,
    transfers = 0,
    instances = 0;
  const passes = [];
  const gl = new Proxy(
    {
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      getExtension: () => null,
      getUniformLocation: (_, name) => name,
      isContextLost: () => false,
      uniform1f: (key, v) => {
        if (key === 'uPass') passes.push(v);
      },
      drawArraysInstanced: (m, first, count, n) => {
        instances += n;
      },
    },
    { get: (o, k) => o[k] ?? (() => ({})) },
  );
  const element = () => ({
    dataset: {},
    style: {},
    classList: {
      add() {},
      remove() {},
      contains() {
        return false;
      },
    },
    clientWidth: 300,
    clientHeight: 410,
    setAttribute() {},
    addEventListener() {},
    remove() {},
    append() {},
    prepend() {},
    getContext: () => ({
      transferFromImageBitmap() {
        transfers++;
      },
    }),
    closest: () => card,
    querySelector: () => new Image(),
    parentNode: {},
  });
  const plates = [element(), element()];
  const card = { querySelectorAll: () => plates };
  globalThis.OffscreenCanvas = class {
    addEventListener() {}
    getContext() {
      contexts++;
      return gl;
    }
    transferToImageBitmap() {
      return {};
    }
  };
  globalThis.document = { createElement: element, addEventListener() {}, removeEventListener() {} };
  globalThis.getComputedStyle = () => ({ borderTopLeftRadius: '14px' });
  globalThis.Image = class {
    width = 10;
    height = 10;
    set src(v) {
      queueMicrotask(() => this.onload?.());
    }
    async decode() {}
  };
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(512 * 768 * 4) });
  globalThis.ResizeObserver = globalThis.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.devicePixelRatio = 2;
  const make = () => new MaterialEngine({ slots: [element(), element(), element()] });
  const a = make(),
    b = make();
  a.setStyle(visibleStyle(sanitizeStyle(PRESETS.find((p) => p.art))));
  b.setStyle(visibleStyle(sanitizeStyle(PRESETS[0])));
  await Promise.all([a.init(), b.init()]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(contexts, 1);
  assert.equal(a.plates.length, 2);
  const grid = {
    grid: element(),
    canvas: { width: 200, height: 200 },
    ctx: {},
    power: 2,
    width: 200,
    height: 200,
    positions: Array.from({ length: 12 }, () => ({ x: 50, y: 50, w: 20, h: 20, button: element() })),
    pose: { x: 1, y: 2 },
    object: a.style.object,
    draw() {
      this.gpuDraw?.();
    },
  };
  a.attachDomes(grid);
  assert.equal(instances, 12);
  a.follow(-7, 12, true);
  b.follow(9, 8, true);
  assert.deepEqual(passes, [0, 1, 2, 0, 1, 2]);
  assert.equal(transfers, 9);
  b.destroy();
  a.follow(0, 0, true);
  assert.equal(transfers, 14);
  a.destroy();
});
