import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PRESETS, sanitizeStyle, viewVector } from '../src/engine/materials.js';
import { goldPosition } from '../src/engine/prints.js';
import { SoftwareSurface } from '../src/engine/software.js';

const hanami = sanitizeStyle(PRESETS.find((p) => p.name === 'Hanami'));
const poses = [
  [0, 0],
  [23, 26],
  [-23, -26],
  [23, -26],
  [-23, 26],
];

test('Hanami grain continues across all four edges at the tilt limits', () => {
  const tex = (name) => ({ w: 512, h: 768, data: readFileSync('src/assets/' + name + '-map.rgba') });
  const lut = { w: 1, h: 1, data: Uint8Array.of(255, 255, 255, 255) };
  const textures = {
    phase: tex('phase'),
    micro: tex('micro'),
    spectrum: lut,
    thin: lut,
    ilettRamp: lut,
    ilettMask: lut,
  };
  const target = {
    getContext: () => ({
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData() {},
    }),
  };
  const surface = new SoftwareSurface(target, textures, 0);
  const w = 256,
    h = 360;
  const render = ([x, y], rim = hanami.rim) => {
    surface.render(w, h, viewVector(x, y), hanami.field, rim, 0.05);
    return surface.image.data;
  };
  const neutral = render(poses[0]).slice();
  for (const pose of poses) {
    const frame = render(pose);
    const axes = surface.coords.axes[1];
    for (const { micro, phase } of axes) {
      for (const a of [micro, phase]) {
        for (const border of [a.slice(0, 6), a.slice(-6)])
          assert.ok(new Set(border).size >= 4, pose + ' collapsed texels');
      }
    }
    assert.ok(frame.some((n) => n > 0));
    render(pose, { ...hanami.rim, scale: 3, depth: 0.28, sparkles: 1.3 });
    for (const { micro, phase } of surface.coords.axes[1]) {
      for (const a of [micro, phase]) assert.ok(a.every((t) => t >= 0 && t < textures.phase.data.length));
    }
  }
  assert.deepEqual(render([0, 0]), neutral);
});

test('Gold remains a single continuous sweep, even across a diagonal drag', () => {
  const css = readFileSync(new URL('../src/studio.css', import.meta.url), 'utf8');
  const rule = css.split('\n').find((r) => r.startsWith('.hero-ink .metal i{'));
  assert.match(rule, /490% 340% no-repeat/);
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) {
      const u = i / 20,
        v = j / 20,
        [x, y] = goldPosition(u, v);
      assert.ok(x > 0 && x < 100 && y > 0 && y < 100);
      assert.ok(Math.abs((x - 50) * 3.9 - (52 * u - 24 * v) * 1.45) < 1e-10);
      assert.ok(Math.abs((y - 50) * 2.4 - (47 * v + 19 * u) * 0.7) < 1e-10);
    }
});

test('Edges of the rotated prism stay outside the print window on tall and compact packs', () => {
  const css = readFileSync(new URL('../src/studio.css', import.meta.url), 'utf8');
  const inset = Number(css.match(/^\.prism i\{inset:-([.\d]+)%/m)?.[1]);
  const half = 0.5 + inset / 100;
  for (const aspect of [1.1, 1.25, 1.4, 1.5, 1.6]) {
    for (let i = -20; i <= 20; i++)
      for (let j = -20; j <= 20; j++) {
        const u = i / 20,
          v = j / 20,
          angle = ((34 * u + 21 * v) * Math.PI) / 180;
        const c = Math.cos(angle),
          s = Math.sin(angle);
        // Apply inverse rotation to all corners of the visible ink mask.
        const dx = 2.66 * 0.26 * (0.72 * u + 0.45 * v),
          dy = -2.66 * 0.23 * (0.83 * v - 0.34 * u);
        const maxX = Math.abs(dx * c + dy * s * aspect) + 0.5 * (Math.abs(c) + Math.abs(s) * aspect);
        const maxY = Math.abs(dy * c - (dx * s) / aspect) + 0.5 * (Math.abs(c) + Math.abs(s) / aspect);
        assert.ok(maxX < half && maxY < half);
      }
  }
});
