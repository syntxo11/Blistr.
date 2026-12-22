/* Software fallback: stable geometry/masks, cached angle-independent lookup tables
 * and a scalar inner loop. No objects/arrays allocated per fragment.
 * It keeps the three surfaces; less resolution and simplified normal reflection.
 */
import { rgb, clamp } from './materials.js';
const TAU = Math.PI * 2,
  N = 4096,
  INV = 1 / 255;
const sat = (x) => clamp(x, 0, 1),
  fract = (x) => x - Math.floor(x),
  mix = (a, b, t) => a + (b - a) * t;
const cosLut = new Float32Array(N),
  expLut = new Float32Array(N);
for (let i = 0; i < N; i++) {
  cosLut[i] = 0.5 + 0.5 * Math.cos((i / N) * TAU);
  expLut[i] = Math.exp(-Math.pow((i / (N - 1)) * 4.5, 2));
}
const expBand = (v, w) => expLut[Math.min(N - 1, ((Math.abs(v / w) * (N - 1)) / 4.5) | 0)];
const wave = (p, lut) => lut[Math.floor(p * N) & (N - 1)];
const cosine = (p) => cosLut[Math.floor(p * N) & (N - 1)] * 2 - 1;
const sine = (p) => cosine(p - 0.25);
const makeLobe = (s) => Float32Array.from(cosLut, (x) => Math.pow(x, s));
const lobeCache = new Map();
function lobeSet(r) {
  const key = r.toFixed(3);
  if (lobeCache.has(key)) return lobeCache.get(key);
  const sh = mix(26, 4.8, r),
    o = {
      main: makeLobe(Math.max(4, sh * 0.68)),
      skirt: makeLobe(Math.max(1.4, sh * 0.16)),
      core: makeLobe(Math.max(16, sh * 1.65)),
      cross: makeLobe(sh + 7),
      cell: makeLobe(sh),
      shell: makeLobe(3),
    };
  if (lobeCache.size > 40) lobeCache.clear();
  lobeCache.set(key, o);
  return o;
}
const sparkLobe = makeLobe(14);
function sdf(x, y, bx, by, r) {
  const a = Math.abs(x) - bx + r,
    b = Math.abs(y) - by + r;
  return Math.sqrt(Math.max(a, 0) ** 2 + Math.max(b, 0) ** 2) + Math.min(Math.max(a, b), 0) - r;
}
export function createCPUTexture(image) {
  if (image.data) return { w: image.width, h: image.height, data: image.data };
  const c = document.createElement('canvas');
  c.width = image.width;
  c.height = image.height;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
}
const lookup = (tex, t, y = 0.5) =>
  (Math.min(tex.h - 1, Math.max(0, (y * (tex.h - 1)) | 0)) * tex.w +
    Math.min(tex.w - 1, Math.max(0, (t * (tex.w - 1)) | 0))) *
  4;
function spectralIndex(tex, t) {
  return (
    (Math.floor(tex.h * 0.5) * tex.w + Math.min(tex.w - 1, Math.max(0, Math.floor(fract(t) * tex.w)))) << 2
  );
}
const seed = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453);
// Equivalent to the WebGL repeat / mirrored-repeat samplers. Resolve
// indices per axis, not per pixel. Keep unwrapped UVs for the light lobes.
function makeAxis(n) {
  return { uv: new Float32Array(n), phase: new Int32Array(n), micro: new Int32Array(n) };
}
function mapAxis(axis, shift, scale, phaseN, microN, phaseStride, microStride) {
  const { uv, phase, micro } = axis;
  for (let i = 0; i < uv.length; i++) {
    uv[i] = (i + 0.5) / uv.length + shift;
    const t = (uv[i] - 0.5) * scale + 0.5,
      tile = Math.floor(t),
      f = t - tile;
    const j = Math.floor(f * phaseN);
    phase[i] = (tile & 1 ? phaseN - 1 - j : j) * phaseStride;
    micro[i] = Math.floor(f * microN) * microStride;
  }
}
// Printed die cuts live in pack coordinates. Keep the shape and its
// edge light together, recomputing only after a material or size change.
// Cell coverage (mask 2) is sampled from the moving phase map instead.
function printMask(c, w, h, m) {
  if (m.mask !== 1 && m.mask !== 3) {
    c.mask = null;
    return null;
  }
  if (c.mask?.kind === m.mask && c.mask.opacity === m.opacity) return c.mask;
  const cover = new Float64Array(w * h),
    highlight = new Float64Array(w * h);
  for (let j = 0, k = 0; j < h; j++) {
    const yy = (j + 0.5) / h,
      w1 = 0.075 + 0.042 * sine(yy * 0.5),
      w2 = 0.065 + 0.072 * sine((yy * 0.9 + 0.05) * 0.5);
    for (let i = 0; i < w; i++, k++) {
      const xx = (i + 0.5) / w;
      if (m.mask === 1) {
        const p1 = xx + yy * 0.66 - 0.53 - 0.06 * sine(yy * 0.97 + 0.11),
          p2 = xx + yy * 0.55 - 1.02 + 0.043 * sine(yy * 1.06 + 0.24);
        cover[k] = Math.max(
          1 - sat((Math.abs(p1) - w1 + 0.018) / 0.026),
          1 - sat((Math.abs(p2) - w2 + 0.014) / 0.021),
        );
        highlight[k] =
          Math.max(expBand(Math.abs(p1) - w1, 0.0028), expBand(Math.abs(p2) - w2, 0.0028)) * 0.11 * m.opacity;
      } else cover[k] = 1 - sat((Math.min(xx, yy, 1 - xx, 1 - yy) - 0.05) / 0.12);
      if (cover[k] === 0 && highlight[k] < 0.001 && c.edge[k] < 0.003) cover[k] = -1;
    }
  }
  return (c.mask = { cover, highlight, kind: m.mask, opacity: m.opacity });
}
export class SoftwareSurface {
  constructor(canvas, tx, pass) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: true });
    if (!this.ctx) throw Error('Canvas2D unavailable');
    this.textures = tx;
    this.pass = pass;
    this.mode = 'Canvas2D · fallback';
    this.memory = 0;
    this.gpuMs = null;
    this.textureMemory = Object.values(tx).reduce((s, t) => s + t.data.byteLength, 0) / 3;
    this.draws = 0;
    this.sparkTable = Array.from({ length: 13 * 19 }, (_, id) => {
      let x = id % 13,
        y = Math.floor(id / 13);
      return [
        seed(x + pass * 18, y + pass * 18),
        seed(x + 4, y + 4) * 0.5 - 0.25,
        seed(x + 9, y + 9) * 0.5 - 0.25,
      ];
    });
  }
  geometry(w, h, radius) {
    const a = h / w,
      N = w * h;
    this.image = this.ctx.createImageData(w, h);
    this.coords = { alpha: new Float32Array(N), edge: new Float32Array(N), rim: new Uint8Array(N) };
    const c = this.coords;
    c.axes = Array.from({ length: this.pass ? 1 : 2 }, () => [makeAxis(w), makeAxis(h)]);
    for (let j = 0, k = 0; j < h; j++)
      for (let i = 0; i < w; i++, k++) {
        const x = (i + 0.5) / w,
          y = (j + 0.5) / h,
          sd = sdf(x - 0.5, (y - 0.5) * a, 0.5, a * 0.5, radius),
          inner = sdf(x - 0.5, (y - 0.5) * a, 0.471, a * 0.477, Math.max(0.016, radius - 0.013));
        c.alpha[k] = sat((0.002 - sd) / 0.0035);
        c.rim[k] = inner > 0 ? 1 : 0;
        c.edge[k] = Math.min(
          1,
          expBand(sd + 0.006, 0.0028) * 0.64 + (this.pass ? 0 : expBand(inner - 0.002, 0.002) * 0.35),
        );
      }
  }
  render(w, h, view, mat, rim, radius) {
    const can = this.canvas,
      tx = this.textures,
      pass = this.pass,
      a = h / w;
    if (can.width !== w || can.height !== h || this.radius !== radius || !this.image) {
      can.width = w;
      can.height = h;
      this.radius = radius;
      this.geometry(w, h, radius);
    }
    const out = this.image.data,
      c = this.coords,
      phase = tx.phase.data,
      micro = tx.micro.data,
      lut = tx.spectrum,
      thin = tx.thin,
      il = tx.ilettRamp,
      maskTex = tx.ilettMask;
    const vx = view[0] / Math.max(0.58, view[2]),
      vy = view[1] / Math.max(0.58, view[2]),
      turn = sat(Math.sqrt(view[0] ** 2 + view[1] ** 2) / 0.49);
    const prepare = (m, isRim) => {
      const [r, g, b] = rgb(m.tint),
        d = (m.direction * Math.PI) / 180,
        dx = Math.cos(d),
        dy = Math.sin(d),
        drift = vx * dx + vy * dy,
        side = -vx * dy + vy * dx,
        ang = mix(1, 0.28 + 0.72 * turn, m.oblique);
      const [x, y] = c.axes[isRim ? 1 : 0],
        depth = pass ? -m.depth : m.depth;
      mapAxis(x, vx * depth, m.scale, tx.phase.w, tx.micro.w, 4, 4);
      mapAxis(y, vy * depth, m.scale, tx.phase.h, tx.micro.h, 4 * tx.phase.w, 4 * tx.micro.w);
      const channel =
        m.pattern === 0 ? 0 : m.pattern === 1 ? 1 : m.pattern === 2 ? 2 : m.pattern === 4 ? 3 : 1;
      return {
        m,
        r,
        g,
        b,
        dx,
        dy,
        drift,
        side,
        ang,
        U: x.uv,
        V: y.uv,
        ix: x.phase,
        iy: y.phase,
        mx: x.micro,
        my: y.micro,
        channel,
        isRim,
        L: lobeSet(m.roughness),
        facetIndex: fract(
          0.5 +
            turn * (Math.atan2(vy, vx + 0.00001) / TAU) * 0.68 +
            Math.sqrt(vx * vx + vy * vy) * 0.63 +
            m.hue,
        ),
      };
    };
    const A = prepare(mat, false),
      B = pass ? A : prepare(rim || mat, true);
    const specRGB = lut.data,
      ileRGB = il.data,
      staticMask = pass ? printMask(c, w, h, mat) : null;
    for (let j = 0, k = 0, p = 0; j < h; j++)
      for (let i = 0; i < w; i++, k++, p += 4) {
        if (c.alpha[k] === 0) {
          out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0;
          continue;
        }
        const S = pass === 0 && c.rim[k] ? B : A,
          { m, r, g, b, dx, dy, drift, side, ang, U, V, ix, iy, mx, my, channel, L } = S;
        if (m.disabled) {
          out[p] = 41;
          out[p + 1] = 46;
          out[p + 2] = 51;
          out[p + 3] = pass ? 0 : 255;
          continue;
        }
        let coverage = 1,
          maskEdge = 0;
        if (pass) {
          if (m.opacity === 0) {
            out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0;
            continue;
          }
          if (staticMask) {
            coverage = staticMask.cover[k];
            if (coverage < 0) {
              out[p] = out[p + 1] = out[p + 2] = out[p + 3] = 0;
              continue;
            }
            maskEdge = staticMask.highlight[k];
          }
        }
        const u = U[i],
          v = V[j],
          pos = ix[i] + iy[j],
          grainPos = mx[i] + my[j],
          field = m.pattern === 3 ? micro[grainPos] * INV : phase[pos + channel] * INV,
          cell = phase[pos + 3] * INV,
          gNoise = mix(0.5, micro[grainPos] * INV, m.grain);
        const ox = u - 0.5,
          oy = v - 0.5,
          orient = ox * dx + oy * dy,
          ax = orient + drift * 0.96;
        const shade = pass
          ? 0
          : 0.58 +
            0.39 * expBand(ax + 0.18, 0.16 + m.roughness * 0.38) +
            0.19 * expBand(ox * dy - oy * dx - drift * 0.35, 0.14 + m.roughness * 0.22);
        const ml = mix(0.85, shade, m.metallic),
          n = (gNoise - 0.5) * 0.1;
        let br = Math.max(0, (r * ml - 0.5) * m.contrast + 0.5 + n),
          bg = Math.max(0, (g * ml - 0.5) * m.contrast + 0.5 + n),
          bb = Math.max(0, (b * ml - 0.5) * m.contrast + 0.5 + n);
        const shine =
          m.kind === 0 || m.kind === 2 || m.kind === 4
            ? expBand(ax - 0.05, 0.017 + m.roughness * 0.06) * 0.63
            : 0;
        const ur = br,
          ug = bg,
          ub = bb;
        let sr = 0,
          sg = 0,
          sb = 0,
          energy = 0;
        if (m.kind === 0) {
          const broad = expBand(ax + 0.1, 0.15 + m.roughness * 0.22) * 0.22;
          energy = (shine + broad) * m.intensity;
          sr = 0.87 * energy;
          sg = 0.95 * energy;
          sb = energy;
          br += sr * 0.46;
          bg += sg * 0.46;
          bb += sb * 0.46;
        } else if (m.kind === 1 || m.kind === 6) {
          const x = (i + 0.5) / w - 0.5,
            y = (j + 0.5) / h - 0.5;
          const fx = fract(x * m.scale + 0.5),
            fy = fract(y * m.scale + 0.5);
          const fleck = tx.dust.data[lookup(tx.dust, fx, fy)] * INV;
          const relief = m.kind === 6 ? cell : field;
          const aa = x * dx + y * a * dy - drift * (1.12 + m.depth) + 0.14 + (relief - 0.5) * 0.24;
          const bb1 = -x * dy + y * a * dx - side * 1.1 - 0.12;
          const area = expBand(aa, 0.115 + 0.34 * m.roughness) * expBand(bb1, 0.58 + m.roughness);
          const gate =
            expBand(aa + (fleck - 0.28) * 0.27, 0.05 + 0.18 * m.roughness) * expBand(bb1, 0.48 + m.roughness);
          const facet = m.kind === 6 ? sat((relief - 0.22) / 0.52) : 0.45 + 0.55 * relief;
          energy = (area * (0.24 + 0.4 * facet) + gate * (0.16 + 1.6 * fleck) * facet) * m.intensity * ang;
          const phase1 =
            0.48 +
            aa * m.density * 0.32 +
            bb1 * 0.25 +
            m.hue +
            side * 0.68 +
            drift * 0.43 +
            0.12 * (relief - 0.5);
          const ramp = m.kind === 6 ? tx.gold : tx.opal,
            z = spectralIndex(ramp, m.kind === 6 ? 0.5 - 0.48 * cosine(phase1) : phase1);
          const rr = ramp.data[z] * INV,
            gg = ramp.data[z + 1] * INV,
            bbb = ramp.data[z + 2] * INV,
            l = 0.2126 * rr + 0.7152 * gg + 0.0722 * bbb;
          sr = mix(mix(l, rr, m.saturation), 1, 0.14 * gate) * energy;
          sg = mix(mix(l, gg, m.saturation), 1, 0.14 * gate) * energy;
          sb = mix(mix(l, bbb, m.saturation), 1, 0.14 * gate) * energy;
          const loss = 1 - 0.33 * Math.min(energy, 1);
          br = br * loss + sr * 0.74;
          bg = bg * loss + sg * 0.74;
          bb = bb * loss + sb * 0.74;
        } else if (m.kind === 2) {
          const tv = sat((m.thickness - 60) / 770 + ((m.pattern === 3 ? cell : field) - 0.5) * 0.27),
            co = sat(view[2] - 0.05 * field);
          const z = lookup(thin, tv, co),
            ir = thin.data[z] * INV,
            ig = thin.data[z + 1] * INV,
            ib = thin.data[z + 2] * INV,
            ilum = 0.2126 * ir + 0.7152 * ig + 0.0722 * ib;
          const r1 = mix(ilum, ir, m.saturation),
            g1 = mix(ilum, ig, m.saturation),
            b1 = mix(ilum, ib, m.saturation);
          const weight = (0.24 + 0.76 * expBand(ax + 0.05, 0.24 + m.roughness * 0.36)) * m.intensity * ang;
          energy = weight * 0.52 + shine * 0.14;
          sr = r1 * weight + shine * 0.2;
          sg = g1 * weight + shine * 0.2;
          sb = b1 * weight + shine * 0.2;
          const w1 = Math.min(0.83, weight * 0.68),
            w2 = 0.62 + 0.34 * m.metallic;
          br = mix(br, r1 * w2 + br * 0.24, w1) + shine * 0.22;
          bg = mix(bg, g1 * w2 + bg * 0.24, w1) + shine * 0.22;
          bb = mix(bb, b1 * w2 + bb * 0.24, w1) + shine * 0.22;
        } else if (m.kind === 3) {
          const q = micro[grainPos + 1] * INV,
            disc = micro[grainPos + 2] * INV,
            cl = Math.abs(fract(q - S.facetIndex + 0.5) - 0.5);
          const hit = (1 - sat((cl - 0.018 - m.roughness * 0.04) / (0.022 + m.roughness * 0.08))) * disc;
          energy = hit * m.intensity * ang;
          const z = spectralIndex(lut, q + m.hue + S.facetIndex * 0.35);
          const ir = specRGB[z] * INV,
            ig = specRGB[z + 1] * INV,
            ib = specRGB[z + 2] * INV,
            ilum = 0.2126 * ir + 0.7152 * ig + 0.0722 * ib;
          sr = (mix(ilum, ir, m.saturation) * 0.6 + 0.27) * energy;
          sg = (mix(ilum, ig, m.saturation) * 0.6 + 0.27) * energy;
          sb = (mix(ilum, ib, m.saturation) * 0.6 + 0.27) * energy;
          br = br * 0.79 + sr;
          bg = bg * 0.79 + sg;
          bb = bb * 0.79 + sb;
        } else if (m.kind === 4) {
          const band = sat(sine(((drift - orient * 0.42 + m.hue) * m.density + drift * m.scroll) / TAU));
          const mask =
            m.pattern === 5
              ? maskTex.data[lookup(maskTex, fract(u * m.scale), fract(v * m.scale))] * INV
              : mix(0.34, 1, field);
          energy = band * mask * ang;
          const z = spectralIndex(il, micro[grainPos + 3] * INV + band + m.hue),
            rr = ileRGB[z] * INV * m.intensity,
            gg = ileRGB[z + 1] * INV * m.intensity,
            bb0 = ileRGB[z + 2] * INV * m.intensity,
            ilum = 0.2126 * rr + 0.7152 * gg + 0.0722 * bb0,
            ir = mix(ilum, rr, m.saturation),
            ig = mix(ilum, gg, m.saturation),
            ib = mix(ilum, bb0, m.saturation);
          sr = ir * energy;
          sg = ig * energy;
          sb = ib * energy;
          const l = Math.min(0.9, energy * 0.8);
          br = mix(br, ir, l) + shine * 0.22 * m.intensity;
          bg = mix(bg, ig, l) + shine * 0.22 * m.intensity;
          bb = mix(bb, ib, l) + shine * 0.22 * m.intensity;
        } else if (m.kind === 5) {
          const p1 = (u * dx + v * dy) * m.density + field * 0.66 + drift * 1.55,
            p2 = (-u * dy + v * dx) * m.density * 1.23 + phase[pos + 2] * INV * 0.51 + side * 1.1;
          const a1 = wave(p1, L.cross),
            a2 = wave(p2, L.cross),
            z = spectralIndex(lut, p1 * 0.29 + m.hue),
            z2 = spectralIndex(lut, p2 * 0.33 + m.hue + 0.3),
            energyWeight = m.intensity * ang;
          energy = (a1 + a2) * 0.54 * energyWeight;
          const cross = a1 * a2 * 0.32 * m.intensity,
            w = 0.46 * energyWeight;
          sr = (specRGB[z] * INV * a1 + specRGB[z2] * INV * a2) * w + cross;
          sg = (specRGB[z + 1] * INV * a1 + specRGB[z2 + 1] * INV * a2) * w + cross;
          sb = (specRGB[z + 2] * INV * a1 + specRGB[z2 + 2] * INV * a2) * w + cross;
          br = br * 0.88 + sr;
          bg = bg * 0.88 + sg;
          bb = bb * 0.88 + sb;
        }
        if (m.pattern === 5 && m.kind !== 4) {
          const dots = maskTex.data[lookup(maskTex, fract(u * m.scale), fract(v * m.scale))] * INV;
          br = mix(ur, br, dots);
          bg = mix(ug, bg, dots);
          bb = mix(ub, bb, dots);
          sr *= dots;
          sg *= dots;
          sb *= dots;
          energy *= dots;
        }
        if (m.sparkles > 0.05) {
          const xx = u * 13,
            yy = v * 19,
            ix0 = Math.floor(xx),
            iy0 = Math.floor(yy);
          // Tilt can move the outer spark cells just outside the unit square.
          const sv = this.sparkTable[((ix0 + 13) % 13) + ((iy0 + 19) % 19) * 13],
            rand = sv[0];
          if (rand > 0.79) {
            const fx = fract(xx) - 0.5 - sv[1],
              fy = fract(yy) - 0.5 - sv[2];
            const sq = fx * fx + fy * fy,
              pt = sq < 0.008 ? Math.max(0, 1 - Math.sqrt(sq) / 0.087) : 0;
            const line =
              (expBand(fx, 0.025) * expBand(fy, 0.12) + expBand(fy, 0.025) * expBand(fx, 0.12)) *
              0.4 *
              Math.max(0, 1 - Math.sqrt(sq) / 0.24);
            const sp =
              (pt * 1.35 + line) *
              wave(rand + drift * 2.6 + m.hue, sparkLobe) *
              m.sparkles *
              ang *
              (S.isRim ? 0.24 : 1);
            sr += sp * 0.82;
            sg += sp * 0.94;
            sb += sp;
            br += sp * 0.66;
            bg += sp * 0.7;
            bb += sp * 0.77;
            energy += sp * 0.65;
          }
        }
        let aout = c.alpha[k];
        if (pass) {
          const inv = 1 / Math.max(0.075, energy);
          br = mix(r * 0.72, sr * inv, 0.84);
          bg = mix(g * 0.72, sg * inv, 0.84);
          bb = mix(b * 0.72, sb * inv, 0.84);
          if (m.mask === 2) coverage = sat((cell - 0.26) / 0.17);
          aout *= Math.min(
            0.72,
            energy * m.opacity * 0.74 * coverage + c.edge[k] * 0.11 * m.opacity + maskEdge,
          );
        } else {
          const edge = c.edge[k];
          br = mix(br, 0.94, edge);
          bg = mix(bg, 0.99, edge);
          bb = mix(bb, 1, edge);
        }
        // Uint8ClampedArray handles saturation directly.
        const peak = Math.max(0.68, br, bg, bb),
          hi = peak - 0.68,
          mul = (255 * (0.68 + (0.29 * hi) / (0.29 + hi))) / peak;
        out[p] = br * mul;
        out[p + 1] = bg * mul;
        out[p + 2] = bb * mul;
        out[p + 3] = aout * 255;
      }
    this.ctx.putImageData(this.image, 0, 0);
    this.memory =
      this.textureMemory + w * h * 4 + (staticMask ? 25 : 9) * w * h + 12 * (w + h) * c.axes.length;
    this.draws++;
  }
  destroy() {
    this.image = null;
    this.coords = null;
  }
}
