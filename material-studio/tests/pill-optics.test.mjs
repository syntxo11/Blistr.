import { test } from 'node:test';
import assert from 'node:assert/strict';
import { forms } from '../src/engine/pill-set.js';
import { raster, light } from '../src/engine/pill-optics.js';
const samples = forms.filter((f) => f.profile !== 'original');
const surface = (f, size = 112) => raster(f, '#d9af65', null, size);
const render = (tile, x = 0, y = 0) => {
  const image = new Uint8ClampedArray(tile.base.length);
  light(tile, image, x, y);
  return image;
};
test('Rasters fit the mould and carry finite unit normals even at the joins', () => {
  for (const f of samples) {
    const { w, h, base, normals } = surface(f);
    assert.equal(h, Math.round((w * f.width) / f.length));
    let covered = 0;
    for (let i = 0; i < w * h; i++) {
      if (!base[4 * i + 3]) continue;
      covered++;
      assert(Math.abs(Math.hypot(normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]) - 1) < 1e-5, f.id);
    }
    assert(covered > w * h * 0.7 && covered < w * h * 0.96, f.id);
    for (const corner of [0, w - 1, (h - 1) * w, w * h - 1]) assert.equal(base[4 * corner + 3], 0);
  }
});
test('Highlights move without changes to the occupied pixels, and return exactly', () => {
  const images = new Set();
  for (const f of samples) {
    const tile = surface(f),
      a = render(tile, -1, 0.86),
      b = render(tile, 1, -0.86);
    assert.deepEqual(render(tile, -1, 0.86), a);
    let changed = 0;
    for (let i = 3; i < a.length; i += 4) {
      assert.equal(!!a[i], !!b[i], f.id);
      if (a[i - 1] !== b[i - 1]) changed++;
    }
    assert(changed > tile.w * tile.h * 0.02, f.id);
    images.add(Buffer.from(a).toString('base64'));
  }
  assert.equal(images.size, samples.length);
});
test('Softgels use a translucent fill, a denser rim and an opaque milk shell', () => {
  const alpha = (id) => {
    const { w, h, base } = surface(
      forms.find((f) => f.id === id),
      156,
    );
    const at = (t) => base[(w * Math.floor(h * t) + w / 2) * 4 + 3];
    return { centre: at(0.5), edge: at(0.03) };
  };
  for (const id of ['softgel', 'oil', 'pearl']) {
    const { centre, edge } = alpha(id);
    assert(centre > 150 && centre < 240 && edge > centre, id);
  }
  assert.equal(alpha('milky').centre, 255);
  assert(alpha('oil').centre < alpha('softgel').centre);
});
test('Seeded granules and a partially filled powder capsule differ behind the clear wall', () => {
  const get = (id) =>
    surface(
      forms.find((f) => f.id === id),
      156,
    );
  const beads = get('granules'),
    powder = get('powder');
  assert.deepEqual(beads.base, get('granules').base);
  const air = (tile, t) => tile.base[(Math.floor(tile.h * t) * tile.w + Math.floor(tile.w * 0.67)) * 4 + 3];
  assert(air(powder, 0.12) < air(powder, 0.55));
  const texture = (tile) => {
    let d = 0;
    for (let j = 25; j < 45; j++)
      for (let i = 90; i < 127; i++) {
        const k = 4 * (j * tile.w + i);
        d += Math.abs(tile.base[k] - tile.base[k + 4]);
      }
    return d;
  };
  assert(texture(beads) > texture(powder));
});
test('The oil tint keeps a blue, coral or sage fill in the selected hue family', () => {
  for (const f of forms.filter((f) => f.family === 3)) {
    for (const [hex, dominant] of [
      ['#a8c3d7', 2],
      ['#dea6a0', 0],
      ['#aec3ad', 1],
    ]) {
      const { w, h, base } = raster(f, hex, null, 108);
      const k = (Math.floor(h / 2) * w + w / 2) * 4;
      const rgb = base.slice(k, k + 3);
      assert.equal(rgb.indexOf(Math.max(...rgb)), dominant, f.id + ' ' + hex);
    }
  }
});
