// Run from checkout root with Node and ImageMagick. No runtime pixel extraction.
import { execFileSync } from 'node:child_process';
import { prints, separate } from '../src/engine/prints.js';
import { mkdirSync } from 'node:fs';
const dir = 'src/assets/masks';
mkdirSync(dir, { recursive: true });
const decode = (id, size) =>
  execFileSync(
    'convert',
    ['src/assets/art/' + id + '.webp', '-resize', size + '!', '-depth', '8', 'rgba:-'],
    { maxBuffer: 8000000 },
  );
const write = (name, size, type, input) =>
  execFileSync(
    'convert',
    [
      '-size',
      size,
      '-depth',
      '8',
      type + ':-',
      '-strip',
      '-define',
      'png:exclude-chunk=date,time',
      dir + '/' + name + '.png',
    ],
    { input },
  );
for (const { id } of prints.filter((p) => process.argv.length === 2 || process.argv.slice(2).includes(p.id)))
  for (const part of ['sky', 'front']) {
    const key = id + '-' + part,
      size = part === 'front' ? '800x1120' : '480x672',
      src = decode(key, size),
      pixels = src.length / 4;
    const metal = part === 'front' ? decode(id + '-metal', size) : null;
    const rgb = new Uint8ClampedArray(pixels * 3);
    for (let k = 0, j = 0; k < src.length; k += 4, j += 3) {
      rgb.set(separate(src[k] / 255, src[k + 1] / 255, src[k + 2] / 255, src[k + 3]), j);
      if (metal) rgb[j] = metal[k + 3];
    }
    write(key, size, 'rgb', rgb);
    // Lossless alpha-only plates for Canvas2D fallback.
    for (let c = metal ? 1 : 0; c < 3; c++) {
      const data = new Uint8Array(pixels * 2);
      for (let i = 0; i < pixels; i++) data[2 * i + 1] = rgb[3 * i + c];
      write(key + '-' + c, size, 'graya', data);
    }
  }
// Lookup rows use the same gradient stops as the CSS fallback, in premultiplied sRGB.
import { readFileSync } from 'node:fs';
const css = readFileSync('src/skin.css', 'utf8');
const ramps = [
  '.hero-ink .metal i{',
  '.metal i{',
  '.prism i{',
  '.pearl i{',
  '[data-finish="1"] .prism i{',
  '[data-finish="2"] .prism i{',
  '[data-finish="3"] .prism i{',
];
const lut = new Uint8ClampedArray(1024 * ramps.length * 4);
for (const [row, prefix] of ramps.entries()) {
  const rule = css
    .split('\n')
    .find((l) => l.startsWith(prefix))
    .split('gradient(')[1]
    .split(')')[0];
  const stops = [...rule.matchAll(/(transparent|#[a-f0-9]+|white) ([\d.]+)%/g)].map(([, s, t]) => {
    const hex = s === 'transparent' ? '00000000' : s === 'white' ? 'ffffffff' : s.slice(1).padEnd(8, 'f');
    const rgba = hex.match(/../g).map((x) => parseInt(x, 16));
    // CSS paints wider planes to cover the rotated viewport. The GPU
    // evaluates an infinite gradient, so bake its original stop positions.
    const scale = row === 0 ? 0.5 : [2, 4, 5, 6].includes(row) ? 0.7 : 1;
    const origin = row === 5 ? 0 : 50;
    const pos = +(origin + (Number(t) - origin) / scale).toFixed(5);
    return [pos, rgba.map((v, i) => (i === 3 ? v : (v * rgba[3]) / 255))];
  });
  if (stops.length < 2) throw Error(prefix);
  for (let i = 0; i < 1024; i++) {
    const t = (i * 100) / 1023,
      hi = stops.findIndex(([pos]) => pos >= t);
    const [b, B] = stops[hi < 0 ? stops.length - 1 : hi],
      [a, A] = stops[Math.max(0, hi - 1)];
    const k = hi < 0 || hi === 0 ? 1 : (t - a) / (b - a);
    lut.set(
      A.map((v, j) => v + (B[j] - v) * k),
      4 * (row * 1024 + i),
    );
  }
}
write('coatings', '1024x7', 'rgba', lut);
