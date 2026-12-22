import { master } from './pill-optics.js';
// Orthographic relief sampler shared by the inspection lens and every filled well.
// The map stores surface normals, distance through the fill, and the equatorial seam.
export const models = [
  ['Softgel', 'softgel', 0.61, 1],
  ['Драже', 'round', 1, 1],
  ['Капсула', 'capsule', 0.53, 2],
  ['З рискою', 'round', 1, 3],
  ['Каплета', 'oblong', 0.57, 3],
  ['Подвійна риска', 'round', 1, 4],
];
export const coats = [
  ['Бурштин', '#ffac18', '#8c2905', 'oil'],
  ['М’ята', '#57d9bb', '#155d67', 'glass'],
  ['Фарфор', '#fff8e9', '#dad2c5', 'chalk'],
  ['Корал', '#ea6551', '#ffe6c0', 'satin'],
  ['Опал', '#cfbaff', '#85ebff', 'opal'],
  ['Індиго', '#344583', '#edf2ff', 'fleck'],
];
export const breaks = ['Пелюстки', 'Діагональ', 'Відгин', 'Залом'];
export const clamp = (x) => Math.min(1, Math.max(0, x));
const { sin, cos, sqrt, abs, max, min, exp, PI } = Math,
  tau = 2 * PI;
const color = (s) => [1, 3, 5].map((i) => parseInt(s.substring(i, i + 2), 16));
const maps = new Map(),
  layers = new Map();
export function relief(model, n) {
  const key = model + '/' + n;
  if (maps.has(key)) return maps.get(key);
  const [, , ratio, kind] = models[model],
    w = Math.round(n * ratio),
    v = new Float32Array(w * n * 7);
  for (let j = 0, k = 0; j < n; j++)
    for (let i = 0; i < w; i++, k += 7) {
      const x = (2 * i + 1) / w - 1,
        y = (2 * j + 1) / n - 1;
      const u = kind === 2 && y > 0 ? x * 1.065 : x;
      const dy = kind === 2 || model === 4 ? (Math.sign(y) * max(0, abs(y) - 1 + ratio)) / ratio : y;
      const r = sqrt(u * u + dy * dy);
      if (r >= 1) continue;
      const h = sqrt(1 - r * r);
      let nx = u,
        ny = dy * (kind === 1 ? ratio : 1),
        nz = h,
        ao = 1;
      if (kind >= 3) {
        nz = 0.16 + min(1, (1 - r) * 9);
        nx *= 0.24;
        ny *= 0.24;
        const crease = (s) => exp(-s * s * 1300);
        const cut = crease(y),
          cross = kind === 4 ? crease(x) : 0;
        ny -= y * cut * 103;
        nx -= x * cross * 103;
        ao -= 0.27 * max(cut, cross);
      }
      if (kind === 2) {
        ny += exp(-y * y * 5000) * 0.62;
        ao -= 0.45 * exp(-((y - 0.01) ** 2) * 7000);
      }
      const len = 1 / sqrt(nx * nx + ny * ny + nz * nz);
      v[k] = nx * len;
      v[k + 1] = ny * len;
      v[k + 2] = nz * len;
      v[k + 3] = h;
      v[k + 4] = ao;
      v[k + 5] = clamp((1 - r) * w * 0.55);
      const a = Math.imul(i, 374761393) + Math.imul(j, 668265263);
      v[k + 6] = (Math.imul(a ^ (a >>> 13), 1274126177) >>> 0) / 4294967296;
    }
  const mesh = { v, w, n };
  if (maps.size >= 4) maps.delete(maps.keys().next().value);
  maps.set(key, mesh);
  return mesh;
}
function body(model, skin, n, tx, ty) {
  const key = [model, skin, n, tx, ty].join('/');
  if (layers.has(key)) return layers.get(key);
  const [, , ratio, kind] = models[model],
    [, base, secondary, mat] = coats[skin],
    A = color(base),
    B = color(secondary);
  const obj = document.createElement('canvas'),
    { v, w } = relief(model, n);
  obj.width = w;
  obj.height = n;
  const ctx = obj.getContext('2d'),
    im = ctx.createImageData(w, n),
    pixels = im.data;
  const gel = kind === 1 && mat !== 'chalk',
    chalk = mat === 'chalk' || kind >= 3,
    op = mat === 'opal';
  const ax = -0.39 - tx * 0.33,
    ay = -0.48 + ty * 0.32;
  for (let j = 0, k = 0, o = 0; j < n; j++)
    for (let i = 0; i < w; i++, k += 7, o += 4) {
      const alpha = v[k + 5];
      if (!alpha) continue;
      const x = ((i + 0.5) * 2) / w - 1,
        y = ((j + 0.5) * 2) / n - 1,
        X = v[k],
        Y = v[k + 1],
        Z = v[k + 2],
        h = v[k + 3],
        noise = v[k + 6];
      const diffuse = clamp(0.72 * Z + ax * X + ay * Y),
        edge = 1 - Z;
      const a = X - ax,
        b = Y - ay,
        strip = max(0, abs(b) - 0.24);
      const keyLight = clamp(1 - 7 * a * a - 4 * strip * strip),
        pin = clamp(1 - 38 * a * a - 22 * strip * strip);
      const rim = clamp(1 - 11 * (X - 0.76 + tx * 0.22) ** 2 - 3 * (Y - 0.18 - ty * 0.4) ** 2);
      const gloss =
        (chalk ? 0.12 : gel ? 0.96 : 0.61) *
        (keyLight ** 3 * 0.47 + pin ** 3 * 0.75 + rim ** 4 * 0.54 + edge ** 4 * 0.5);
      const seam = gel ? clamp(1 - abs(sqrt(x * x + y * y) - 0.946) * 130) : 0;
      const caustic = gel
        ? max(0, clamp(1 - 28 * (h - 0.55 + tx * 0.08) ** 2) * (0.54 + 0.42 * y + 0.27 * x))
        : 0;
      const fleck = noise > 0.98 && mat === 'fleck' ? 0.42 : 0;
      const sparkle = mat === 'fleck' && noise > 0.987 ? 110 : 0;
      const mix = kind === 2 ? Number(y > 0) : mat === 'satin' ? clamp(0.34 + y * 0.65) : 0.03;
      const grain = (noise - 0.5) * (chalk ? 18 : 3);
      for (let c = 0; c < 3; c++) {
        const dye = A[c] * (1 - mix) + B[c] * mix;
        const spectral = op ? cos(5 * X + 3 * Y + tx * 4 + c * 2.094) * 34 : 0;
        // Approximate double pass through the transparent shell and absorbing liquid.
        let light = gel
          ? 245 *
              (0.84 + 0.16 * diffuse) *
              Math.pow(max(0.018, dye / 255), 0.52 + 1.17 * h) *
              (0.28 + 0.73 * clamp(h * 3)) *
              (0.77 + 0.22 * y + 0.12 * x) +
            caustic * (56 + 0.36 * dye) +
            seam * 35
          : dye * (0.58 + 0.46 * diffuse - 0.21 * edge ** 3) * v[k + 4];
        light += spectral + grain + sparkle - fleck * light;
        pixels[o + c] = light + (255 - light) * clamp(gloss);
      }
      pixels[o + 3] = 255 * alpha;
    }
  ctx.putImageData(im, 0, 0);
  if (gel) {
    ctx.scale(w, n);
    ctx.strokeStyle = '#fff9';
    ctx.lineWidth = 0.004;
    ctx.beginPath();
    ctx.ellipse(0.5, 0.501, 0.483, 0.485, 0, 0, tau);
    ctx.stroke();
    for (const [x, y, r] of [
      [0.64, 0.26, 0.022],
      [0.596, 0.232, 0.009],
      [0.68, 0.29, 0.005],
    ]) {
      ctx.beginPath();
      ctx.ellipse(x + tx * 0.022, y + ty * 0.014, r, r * ratio, 0, 0, tau);
      const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
      g.addColorStop(0, '#4e240c9a');
      g.addColorStop(0.52, '#ffffff08');
      g.addColorStop(1, '#fffa');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = '#ffffff45';
      ctx.stroke();
    }
  }
  if (layers.size >= 6) layers.delete(layers.keys().next().value);
  layers.set(key, obj);
  return obj;
}
function path(c, pts) {
  c.beginPath();
  c.moveTo(...pts[0]);
  for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]);
  c.closePath();
}
function ellipse(c, r, fill) {
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fillStyle = fill;
  c.fill();
}
function gradient(g, stops) {
  stops.forEach((v, i) => g.addColorStop(i / (stops.length - 1), v));
  return g;
}
export function facets(type, seed, amount, tx, ty) {
  const count = [8, 6, 5, 11][type],
    flaps = [];
  const at = (i) => (tau * i) / count + 0.17 * sin(((i * tau) / count) * 3 + seed) + seed * 0.87;
  const point = (a, r, z) => [cos(a) * r + tx * z, sin(a) * r - ty * z];
  for (let i = 0; i < count; i++) {
    const a = at(i),
      b = at(i + 1),
      mid = (a + b) * 0.5;
    const delay = [
      0.06 * (1 + sin(mid + seed)),
      0.3 * (0.5 + 0.5 * cos(mid - 0.74)),
      0.46 * (0.5 + 0.5 * sin(mid + 1)),
      0.16 * (1 + cos(3 * mid)),
    ][type];
    const open = clamp((amount - delay) / (1 - delay));
    const spread =
      type === 1
        ? 0.34 + 0.59 * abs(cos(mid + 0.8))
        : type === 2
          ? 0.55 + 0.46 * cos(mid)
          : type === 3
            ? 0.6 + 0.26 * sin(5 * mid)
            : 0.6 + 0.21 * cos(mid * 3);
    const angle = open * (0.76 + spread * 0.78 + 0.18 * sin(14 * mid)),
      L = 0.765;
    const r = L * (1 - cos(angle)),
      z = -0.31 * sin(angle);
    const rootA = point(a, L, 0),
      rootB = point(b, L, 0),
      ridge = point(mid, L * 0.93, 0);
    const tip = point(mid + 0.09 * sin(i * 26 + seed), r, z);
    const left = point(a + 0.06, r * 0.72 + 0.16 * open, z * 0.73),
      right = point(b - 0.06, r * 0.84 + 0.13 * open, z * 0.94);
    const kink = point(mid, L * 0.58 + r * 0.42, z * 0.4 + 0.14 * open);
    flaps.push({ mid, angle, rootA, rootB, ridge, tip, left, right, kink });
  }
  return flaps;
}
// Deterministic irregular edge so a glint travels along a crease as the foil moves.
function rag(u, v, n, seed) {
  const pts = [],
    dx = v[0] - u[0],
    dy = v[1] - u[1];
  for (let k = 1; k < n; k++) {
    const h = k / n,
      q = (0.035 * sin(k * 41.23 + seed) + 0.021 * cos(k * 8.6 + seed)) * sin(PI * h);
    pts.push([u[0] + dx * h + dy * q, u[1] + dy * h - dx * q]);
  }
  return pts;
}
function fracture(c, type, seed, t, tx, ty, depth) {
  const leaves = facets(type, seed, t, tx * 0.5 * depth, ty * 0.5 * depth);
  c.save();
  c.globalAlpha = clamp(t * 9);
  c.beginPath();
  c.arc(0, 0, 0.91, 0, tau);
  c.clip();
  const wall = gradient(c.createLinearGradient(-0.7 + tx * 0.16, -0.6, 0.6, 0.8), [
    '#212733',
    '#76848e',
    '#e8f4ff',
    '#707783',
    '#192636',
    '#b3c2c8',
  ]);
  ellipse(c, 0.895, wall);
  c.save();
  c.translate(-tx * 0.17 * depth, ty * 0.17 * depth);
  ellipse(
    c,
    0.77,
    gradient(c.createRadialGradient(0.1, 0.38, 0.01, 0, 0, 0.84), [
      '#485360',
      '#26303a',
      '#0d141e',
      '#090e17',
      '#6e808a',
    ]),
  );
  c.restore();
  for (const { rootA: A, rootB: B, ridge: R, tip: T, left: L, right: F, kink: K, mid, angle } of leaves) {
    const light = cos(mid + 0.84 + tx * 0.82 - ty * 0.52 + angle * 1.4);
    const p = clamp(0.47 + 0.38 * light);
    const close = c.canvas.width > 250,
      grain = close ? 23 : 6;
    const edge = [L, ...rag(L, T, grain, mid), T, ...rag(T, F, grain, angle + seed), F];
    path(c, [A, ...edge, B, R]);
    c.fillStyle = '#061521a8';
    c.shadowColor = '#030a13';
    c.shadowBlur = close ? 9 : 2;
    c.shadowOffsetY = close ? 4 : 1;
    c.fill();
    c.shadowBlur = c.shadowOffsetY = 0;
    c.save();
    c.clip();
    const g = gradient(c.createLinearGradient(...A, ...T), [
      '#8e989e',
      '#e3edf2',
      '#697888',
      '#f7fcff',
      '#909ea8',
    ]);
    c.fillStyle = g;
    c.fill();
    // Creases share a hinge, but each has a different reflecting normal.
    const contour = [A, L, T, F, B, R, A];
    for (let j = 0; j < 6; j++) {
      const u = contour[j],
        v = contour[j + 1];
      const q = 0.5 + 0.48 * cos(mid * 4 + j * 5.2 + angle + tx * 1.35 - ty * 0.8);
      const v1 = 30 + q * 190,
        v2 = 70 + p * 154;
      const silver = (n) => 'rgb(' + n + ',' + (n + 6) + ',' + (n + 11) + ')';
      const spec = gradient(c.createLinearGradient(...u, ...v), [
        silver(v1),
        silver(v2),
        '#f7fafc',
        silver(v1 * 0.68),
        silver(v2),
      ]);
      path(c, [K, u, v]);
      c.fillStyle = spec;
      c.fill();
      if (close) {
        for (let k = 0; k < 11; k++) {
          const a = (k + 0.5) / 11,
            b = 0.1 + 0.8 * abs(sin(seed + k * 17.12 + mid * 3));
          const x = u[0] + (v[0] - u[0]) * a,
            y = u[1] + (v[1] - u[1]) * a;
          path(c, [
            [x, y],
            [K[0] + (x - K[0]) * b, K[1] + (y - K[1]) * b],
            [x + 0.009 * sin(k * 2), y + 0.015 * cos(k * 7)],
          ]);
          c.fillStyle = k % 2 ? '#ffffff36' : '#22304726';
          c.fill();
        }
      }
    }
    c.restore();
    c.beginPath();
    c.moveTo(...A);
    for (const q of edge) c.lineTo(...q);
    c.lineTo(...B);
    c.lineWidth = 0.009;
    c.strokeStyle = '#ffffffe0';
    c.stroke();
    c.beginPath();
    c.moveTo(...R);
    c.lineTo(...K);
    c.lineTo(...T);
    c.lineWidth = 0.004;
    c.strokeStyle = '#fffb';
    c.stroke();
  }
  c.restore();
}
export function paint(
  canvas,
  model,
  skin,
  type,
  seed,
  t,
  tx,
  ty,
  horizontal = false,
  lens = false,
  depth = 1,
  form = null,
) {
  const c = canvas.getContext('2d'),
    n = canvas.width;
  c.setTransform(n / 2, 0, 0, n / 2, n / 2, n / 2);
  c.clearRect(-1, -1, 2, 2);
  if (horizontal) {
    c.rotate(-PI / 2);
    [tx, ty] = [-ty, tx];
  }
  const rim = gradient(c.createLinearGradient(-0.74, -0.7, 0.7, 0.76), [
    '#d7e5ef',
    '#faffff',
    '#75818d',
    '#c3cdd5',
    '#fff',
    '#53616c',
  ]);
  ellipse(c, 0.997, rim);
  ellipse(
    c,
    0.958,
    gradient(c.createRadialGradient(0.09, 0.18, 0, 0, 0, 0.985), [
      '#eef2ed',
      '#d5d9d9',
      '#c5cfd0',
      '#839299',
      '#425260',
      '#fff',
    ]),
  );
  const compression = sin(PI * clamp(t / 0.82));
  const tear = clamp((t - 0.21) / 0.62),
    sink = clamp((t - 0.15) / 0.64);
  if (tear > 0) fracture(c, type, seed, tear, tx, ty, depth);
  if (sink < 1) {
    const m = models[model],
      wellHeight = { round: 0.94, oblong: 0.97, capsule: 0.98, softgel: 0.96 }[form?.seat];
    const height =
      (form ? (2 * form.length) / wellHeight : model === 2 ? 1.54 : 1.65) * (1 - 0.18 * depth * sink ** 2);
    const width = form
      ? (height * form.width) / form.length / form.aspect
      : (height * m[2]) / (model === 2 ? 0.66 : m[1] === 'round' ? 1 : 0.71);
    c.save();
    c.beginPath();
    c.arc(0, 0, 0.935, 0, tau);
    c.clip();
    c.translate(tx * depth * (0.055 - 0.25 * sink), -ty * depth * (0.055 - 0.25 * sink) + 0.038 * sink);
    c.rotate((type === 1 ? -0.7 : type === 2 ? 0.46 : 0.12) * sink);
    c.scale(1 - 0.39 * sink ** 2, 1 - 0.08 * sink);
    c.globalAlpha = clamp((1 - sink) * 3.1);
    c.shadowColor = '#09111eba';
    c.shadowBlur = n * 0.048;
    c.shadowOffsetX = n * (0.025 - tx * 0.032);
    c.shadowOffsetY = n * (0.05 + ty * 0.035);
    if (form && form.profile !== 'original') {
      const [, base, secondary] = coats[skin];
      const upright = form.seat !== 'round';
      const image = master(form, base, secondary, lens ? 420 : 156, upright ? -ty : tx, upright ? -tx : ty);
      if (upright) {
        c.rotate(PI / 2);
        c.scale(1, -1);
      }
      c.drawImage(image, -height / 2, -width / 2, height, width);
    } else {
      const s = body(model, skin, lens ? 358 : 116, Math.round(tx * 23) / 23, Math.round(ty * 23) / 23);
      c.drawImage(s, -width / 2, -height / 2, width, height);
    }
    c.restore();
  }
  // Compressed clear film and its oblique strip lights above the metal.
  c.save();
  c.globalAlpha = 1 - 0.55 * tear;
  const arc = (a, b, r, w, fill) => {
    c.beginPath();
    c.arc(0, 0, r, a, b);
    c.strokeStyle = fill;
    c.lineWidth = w;
    c.lineCap = 'round';
    c.stroke();
  };
  const lean = tx * 0.52 - ty * 0.34;
  if (compression > 0 || tear > 0) {
    const fold = clamp(0.65 * tear + 0.57 * compression);
    for (let i = 0; i < 7; i++) {
      const a = (tau * i) / 7 + seed * 0.8,
        b = a + 0.16 + 0.09 * sin(i * 3);
      const r = 0.91 - fold * (0.12 + 0.09 * cos(i + seed));
      c.beginPath();
      c.moveTo(0.935 * cos(a), 0.935 * sin(a));
      c.quadraticCurveTo(r * cos(b), r * sin(b), 0.92 * cos(b + 0.12), 0.92 * sin(b + 0.12));
      c.strokeStyle = 'rgba(255,255,255,' + fold * (0.4 + 0.3 * cos(a + lean)) + ')';
      c.lineWidth = 0.013;
      c.stroke();
    }
  }
  c.scale(1 - 0.17 * compression, 1 - 0.21 * compression);
  arc(3.21 + lean, 4.76 + lean, 0.92, 0.032, '#ffffffce');
  arc(5.28 - lean, 5.86 - lean, 0.886, 0.012, '#ffffffa1');
  arc(0.33 + lean, 1.64 + lean, 0.94, 0.045, '#ffffff99');
  const light = c.createRadialGradient(
    -0.48 - tx * 0.32,
    -0.57 + ty * 0.32,
    0,
    -0.48 - tx * 0.32,
    -0.57 + ty * 0.32,
    0.52,
  );
  light.addColorStop(0, '#ffffff4d');
  light.addColorStop(1, '#fff0');
  ellipse(c, 0.95, light);
  c.restore();
}
