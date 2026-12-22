import { clamp, viewVector } from './materials.js';

const profiles = { round: 2, oblong: 2.48, capsule: 2.85, softgel: 2.24 };
const quality = {
  eco: { size: 44, dpr: 1, pixelBudget: 90000 },
  balanced: { size: 56, dpr: 1.35, pixelBudget: 165000 },
  quality: { size: 72, dpr: 1.65, pixelBudget: 245000 },
};
const square = (value) => value * value;
const unit = (value) => clamp(value, 0, 1);
function smooth(from, to, value) {
  const t = unit((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
const gaussian = Float32Array.from({ length: 1025 }, (_, i) => Math.exp(-i / 128));
const beam = (distance) => gaussian[Math.min(1024, (distance * 128) | 0)];
const cosine = Float32Array.from({ length: 1024 }, (_, i) => Math.cos((i * 2 * Math.PI) / 1024));
const interference = (path, wavelength) => cosine[Math.round((path / wavelength) * 1024) & 1023];

/** Reusable normal field of a shallow, rolled clear-plastic dome.
 * The outline follows the pocket shape. Only the light is redrawn on tilt. */
const fields = new WeakMap();
export function domeNormals(size, shape, aspect) {
  const power = profiles[shape] ?? profiles.round;
  const data = new Float32Array(size * size * 6);
  const xScale = Math.min(1, 1 / aspect),
    yScale = Math.min(1, aspect);
  for (let row = 0; row < size; row++)
    for (let col = 0; col < size; col++) {
      const u = ((col + 0.5) / size) * 2 - 1,
        v = ((row + 0.5) / size) * 2 - 1;
      const r = (Math.abs(u) ** power + Math.abs(v) ** power) ** (1 / power);
      if (r >= 1) continue;
      const slope = (0.64 * r) / Math.max(0.075, 1 - r * r) ** 0.35;
      const radialDerivative = Math.max(0.0001, r) ** (power - 1);
      const nx = ((Math.sign(u) * Math.abs(u) ** (power - 1)) / radialDerivative) * slope * xScale;
      const ny = ((Math.sign(v) * Math.abs(v) ** (power - 1)) / radialDerivative) * slope * yScale;
      const normalScale = 1 / Math.hypot(nx, ny, 1);
      const at = (row * size + col) * 6;
      data[at] = nx * normalScale;
      data[at + 1] = ny * normalScale;
      data[at + 2] = normalScale;
      data[at + 3] = 1 - smooth(0.955, 1, r);
      data[at + 4] = smooth(0.64, 0.96, r);
      data[at + 5] = smooth(0.77, 0.87, r) * (1 - smooth(0.923, 0.987, r));
    }
  // These coefficients depend only on the molded grid. Preserve double
  // precision and the existing coverage/normal samples.
  const factors = new Float64Array(size * size * 2);
  for (let at = 0, j = 0; at < data.length; at += 6, j += 2) {
    factors[j] = Math.max(0.001, Math.sqrt(1 - data[at + 2] * data[at + 2]));
    factors[j + 1] = 2 * 1.46 * (433 + 28 * data[at + 4] + 48 * data[at] - 22 * data[at + 1]);
  }
  fields.set(data, factors);
  return data;
}

/** Reflection of two light sources and a thin-film color approximation.
 * The clear center transmits the tablet color. The coating is strongest at
 * the rolled edge, where the normal and grazing angle change rapidly. */
export function shadeDome(normals, view, { plastic, domeGloss, domeIridescence }, pixels) {
  const factors = fields.get(normals);
  const [vx, vy, vz] = view;
  const gloss = plastic * domeGloss,
    coating = plastic * domeIridescence;
  const arcX = -0.47 + vx * 1.26,
    arcY = -0.76 + vy * 1.37;
  const arcLength = Math.hypot(arcX, arcY);
  const arcDirX = arcX / arcLength,
    arcDirY = arcY / arcLength;
  for (let at = 0, px = 0; at < normals.length; at += 6, px += 4) {
    const coverage = normals[at + 3];
    if (!coverage) continue;
    const nx = normals[at],
      ny = normals[at + 1],
      nz = normals[at + 2],
      roll = normals[at + 4];
    const nv = unit(nx * vx + ny * vy + nz * vz);
    const rx = 2 * nv * nx - vx,
      ry = 2 * nv * ny - vy,
      rz = 2 * nv * nz - vz;
    const lit = unit((rz + 0.35) * 1.65);
    // A long softbox at upper left and a weaker cool bounce opposite it.
    const keyX = rx + 0.48,
      keyY = ry + 0.6;
    const main = beam(
      square((keyX * 0.89 - keyY * 0.46) / 0.145) + square((keyX * 0.46 + keyY * 0.89) / 0.51),
    );
    const fillX = rx - 0.64,
      fillY = ry - 0.27;
    const fill = beam(
      square((fillX * 0.91 + fillY * 0.41) / 0.11) + square((fillX * 0.41 - fillY * 0.91) / 0.37),
    );
    // At the rolled lip the reflection is a crescent. Its azimuth moves
    // with the viewing ray, and the opposite lip catches a dimmer bounce.
    const azimuth =
      (nx * arcDirX + ny * arcDirY) / (factors ? factors[px >> 1] : Math.max(0.001, Math.sqrt(1 - nz * nz)));
    const arc = beam(square((1 - azimuth) / 0.245));
    const opposite = beam(square((1 + azimuth) / 0.43));
    const lip = normals[at + 5];
    const highlight = unit(
      gloss * (lit * (0.94 * main + 0.39 * fill) + lip * (0.77 * arc + 0.29 * opposite)),
    );
    const fresnel = 1 - nv;
    const color = coating * roll * unit(0.12 + 1.8 * fresnel) * (0.11 + 0.43 * arc + 0.62 * opposite);
    const alpha = highlight + color * (1 - highlight);
    if (alpha < 0.001) {
      pixels[px + 3] = 0;
      continue;
    }
    if (color === 0) {
      pixels[px] = 255 * (1 - 0.045 * opposite);
      pixels[px + 1] = 255 * 0.986;
      pixels[px + 2] = 255 * (0.968 + 0.031 * opposite);
      pixels[px + 3] = 255 * alpha * coverage;
      continue;
    }
    // Approximate the coating with three wavelengths and Snell's law. The
    // rolled edge changes the optical path over the curved surface.
    const opticalPath =
      (factors ? factors[(px >> 1) + 1] : 2 * 1.46 * (433 + 28 * roll + 48 * nx - 22 * ny)) *
      Math.sqrt(1 - (1 - nv * nv) / (1.46 * 1.46));
    const weight = (color * (1 - highlight)) / alpha;
    pixels[px] =
      255 * ((1 - weight) * (1 - 0.045 * opposite) + weight * (0.68 + 0.28 * interference(opticalPath, 630)));
    pixels[px + 1] = 255 * ((1 - weight) * 0.986 + weight * (0.71 + 0.27 * interference(opticalPath, 535)));
    pixels[px + 2] =
      255 *
      ((1 - weight) * (0.968 + 0.031 * opposite) + weight * (0.77 + 0.22 * interference(opticalPath, 460)));
    pixels[px + 3] = 255 * alpha * coverage;
  }
}

/** One non-interactive canvas per grid, using at most three small tiles per
 * frame. Perspective samples are shared between nearby pockets. */
export class PocketOptics {
  constructor(card, shape) {
    this.grid = card.querySelector('.blister-grid');
    this.shape = shape;
    this.power = profiles[shape] ?? 2;
    this.canvas = document.createElement('canvas');
    this.canvas.setAttribute('aria-hidden', 'true');
    this.canvas.className = 'pocket-optics';
    this.ctx = this.canvas.getContext('2d');
    this.quality = 'balanced';
    this.pose = { x: 0, y: 0 };
    this.enabled = true;
    this.tiles = new Map();
    this.positions = [];
    if (!this.ctx) return;
    this.grid.append(this.canvas);
    this.resize = new ResizeObserver(() => this.measure());
    this.resize.observe(this.grid);
    this.measure();
  }

  measure() {
    this.width = this.grid.clientWidth;
    this.height = this.grid.clientHeight;
    if (!this.width || !this.height) return;
    const { size, dpr, pixelBudget } = quality[this.quality];
    const scale = Math.min(devicePixelRatio || 1, dpr, Math.sqrt(pixelBudget / (this.width * this.height)));
    const width = Math.max(1, Math.round(this.width * scale));
    const height = Math.max(1, Math.round(this.height * scale));
    if (width !== this.canvas.width) this.canvas.width = width;
    if (height !== this.canvas.height) this.canvas.height = height;
    this.ctx.setTransform(width / this.width, 0, 0, height / this.height, 0, 0);
    // Measure the flat grid. Bounding client rects would include card tilt.
    this.positions = Array.from(this.grid.querySelectorAll('.pack-pocket'), (button) => {
      const film = button.querySelector('.pocket-film');
      const x = button.offsetLeft + button.offsetWidth / 2;
      const band = x / this.width < 0.36 ? -1 : x / this.width > 0.64 ? 1 : 0;
      return {
        button,
        x,
        y: button.offsetTop + button.offsetHeight / 2,
        w: film.offsetWidth,
        h: film.offsetHeight,
        band,
      };
    });
    const first = this.positions[0];
    if (!first?.h) return;
    const aspect = first.w / first.h;
    const fieldKey = size + '/' + aspect.toFixed(2);
    if (fieldKey !== this.fieldKey) {
      this.fieldKey = fieldKey;
      this.normals = domeNormals(size, this.shape, aspect);
      this.tiles.clear();
    }
    const bands = new Set(this.positions.map((p) => p.band));
    for (const band of bands) {
      if (this.tiles.has(band)) continue;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext('2d');
      this.tiles.set(band, { canvas, ctx, image: ctx.createImageData(size, size) });
    }
    for (const band of this.tiles.keys()) if (!bands.has(band)) this.tiles.delete(band);
    this.lastShade = null;
    this.draw();
  }

  setMaterial(object) {
    const signature = [object.plastic, object.domeGloss, object.domeIridescence].join('/');
    if (this.signature === signature) return;
    this.signature = signature;
    this.object = object;
    this.lastShade = null;
    this.draw();
  }

  setQuality(value) {
    if (!quality[value] || value === this.quality) return;
    this.quality = value;
    if (this.ctx) this.measure();
  }

  setEnabled(on) {
    this.enabled = on;
    this.canvas.hidden = !on || !!this.gpuWrap;
    if (this.gpuWrap) this.gpuWrap.hidden = !on;
    if (on) this.draw();
  }

  setPose(x, y, force) {
    this.pose = { x, y };
    const last = this.lastShade;
    const changed = !last || last.x !== x || last.y !== y;
    if (
      force ||
      (changed &&
        (!last || Math.abs(last.x - x) >= 0.22 || Math.abs(last.y - y) >= 0.22 || (x === 0 && y === 0)))
    )
      this.draw();
  }

  draw() {
    if (!this.enabled || !this.ctx || !this.normals || !this.object || !this.width) return;
    const { x, y } = this.pose;
    if (this.gpuDraw?.()) {
      this.lastShade = { x, y };
      return;
    }
    const { plastic, domeGloss, domeIridescence } = this.object;
    this.ctx.clearRect(0, 0, this.width, this.height);
    if (!plastic || (!domeGloss && !domeIridescence)) return;
    if (this.lastShade?.x !== x || this.lastShade?.y !== y) {
      const view = viewVector(x, y);
      for (const [band, { ctx, image }] of this.tiles) {
        const vx = view[0] - band * 0.115;
        const length = Math.hypot(vx, view[1], view[2]);
        shadeDome(this.normals, [vx / length, view[1] / length, view[2] / length], this.object, image.data);
        ctx.putImageData(image, 0, 0);
      }
      this.lastShade = { x, y };
    }
    for (const { button, x, y, w, h, band } of this.positions) {
      const empty = button.classList.contains('empty');
      const scale = empty ? 0.93 : 0.988;
      this.ctx.globalAlpha = empty ? 0.18 : 1;
      this.ctx.drawImage(
        this.tiles.get(band).canvas,
        x - (w * scale) / 2,
        y - (h * scale) / 2,
        w * scale,
        h * scale,
      );
    }
    this.ctx.globalAlpha = 1;
  }

  destroy() {
    this.resize?.disconnect();
    this.canvas.remove();
    this.tiles.clear();
  }
}
