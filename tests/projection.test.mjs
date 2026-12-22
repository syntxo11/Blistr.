import test from 'node:test';
import assert from 'node:assert/strict';
import { viewVector } from '../src/engine/materials.js';
globalThis.window = {};
await import('../src/focus-pack.js');
const { tiltMatrix, fitTiltScale, rollFor, fitSize, envelope, PackController } = window.BlistrPack;
test('Rigid v3 rotation preserves orthogonality and follows horizontal roll', () => {
  for (let x = -23; x <= 23; x++)
    for (let y = -26; y <= 26; y++) {
      const m = tiltMatrix(x, y),
        view = viewVector(x, y);
      assert.equal(rollFor(y), (y / 26) * 1.4);
      for (let i = 0; i < 3; i++) {
        if (i === 2) assert.ok(Math.abs(m[10] - view[2]) < 1e-8);
        for (let j = 0; j < 3; j++) {
          const dot = [0, 1, 2].reduce((s, k) => s + m[4 * i + k] * m[4 * j + k], 0);
          assert.ok(Math.abs(dot - Number(i === j)) < 1e-8);
        }
      }
    }
});
test('Constant scale across a full circular drag, for compact and tall layouts', () => {
  for (const [sw, sh] of [
    [320, 306],
    [370, 480],
    [400, 500],
    [460, 535],
  ])
    for (const [count, layout] of [
      [10, 2],
      [12, 3],
      [16, 4],
      [20, 5],
    ]) {
      const size = fitSize({ count, layout: String(layout), shape: 'round' }, sw, sh);
      const card = { style: {}, classList: { contains: () => true } };
      const ctrl = { size, card, lights: {}, pose: {} };
      const scales = new Set();
      for (let r = 0; r <= 10; r++)
        for (let degree = 0; degree < 360; degree++) {
          const a = (degree * Math.PI) / 180,
            x = ((23 * r) / 10) * Math.cos(a),
            y = ((26 * r) / 10) * Math.sin(a);
          const scale = fitTiltScale(size, x, y),
            box = envelope(size, x, y, rollFor(y), scale);
          assert.ok(box.x < sw / 2 - 2 && box.y < sh / 2 - 2);
          if (r === 0 || r === 10) {
            ctrl.pose = { x, y };
            PackController.prototype.paint.call(ctrl);
            scales.add(card.style.transform.split('scale(')[1]);
          }
        }
      assert.equal(scales.size, 1);
      assert.ok(!scales.has(undefined));
    }
});
test('The rim projects opposite to the finger and disappears face-on', () => {
  const { shellDepth, packHTML } = window.BlistrPack;
  for (const [w, h] of [
    [320, 306],
    [390, 512],
    [470, 550],
  ]) {
    const med = { name: 'Sample', shape: 'round', count: 12, layout: '3', taken: {} };
    const html = packHTML(med);
    const shell = html.match(/<div class="pack-shell".*?<\/div>/)[0];
    assert.equal((shell.match(/<i /g) || []).length, 24);
    assert.ok(!shell.includes('NaN'));
    const size = fitSize(med, w, h);
    const exposure = (x, y, axis, side) => {
      const scale = fitTiltScale(size, x, y),
        m = tiltMatrix(x, y),
        a = axis ? 0 : (side * size.w) / 2,
        b = axis ? (side * size.h) / 2 : 0;
      function project(z) {
        const d = (a * m[2] + b * m[6] + z * m[10]) * scale,
          offset = axis ? h * 0.03 : 0;
        return (
          (((a * m[axis] + b * m[axis + 4] + z * m[axis + 8]) * scale + offset) * 850) / (850 - d) - offset
        );
      }
      return side * (project(-shellDepth) - project(0));
    };
    for (const sign of [-1, 1]) {
      for (const axis of [0, 1]) assert.ok(exposure(0, 0, axis, sign) < 0);
      assert.ok(exposure(0, -26 * sign, 0, sign) > 1);
      assert.ok(exposure(0, -26 * sign, 0, -sign) < 0);
      assert.ok(exposure(23 * sign, 0, 1, sign) > 0);
      assert.ok(exposure(23 * sign, 0, 1, -sign) < 0);
    }
    if (w === 390) console.log('Exposed right edge in CSS px', exposure(0, -26, 0, 1));
  }
});
test('Safe geometric bounds with a 390 by 512 stage and twelve pockets', () => {
  const size = fitSize({ count: 12, layout: '3', shape: 'round' }, 390, 512);
  const actual = [0, 12, 26].map((y) => fitTiltScale(size, 0, y));
  console.log('Rest, half drag, full drag', actual);
  assert.deepEqual(actual, [0.9959, 0.9524, 0.9082]);
  assert.equal(rollFor(-26), -1.4);
});
test('Fixed framing holds one scale across both axes and keeps the shell inside the stage', () => {
  for (const [sw, sh] of [
    [320, 306],
    [370, 480],
    [400, 500],
    [460, 535],
  ])
    for (const [count, layout] of [
      [10, 2],
      [12, 3],
      [16, 4],
      [20, 5],
    ]) {
      const size = fitSize({ count, layout: String(layout), shape: 'round' }, sw, sh);
      const card = { style: {}, classList: { contains: () => true } };
      const ctrl = { size, card, lights: {} };
      const scales = new Set();
      for (let x = -23; x <= 23; x++)
        for (let y = -26; y <= 26; y++) {
          ctrl.pose = { x, y };
          PackController.prototype.paint.call(ctrl);
          const k = Number(card.style.transform.split('scale(')[1].slice(0, -1));
          scales.add(k);
          const box = envelope(size, x, y, rollFor(y), k);
          assert.ok(k > 0.5 && box.x < sw / 2 - 2 && box.y < sh / 2 - 2);
        }
      assert.equal(scales.size, 1);
    }
});
