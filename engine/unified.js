import { loadAssets } from './renderer.js';
import { packed, viewVector, rgb } from './materials.js';
import { fragments, prints } from './prints.js';
import * as kernels from './unified-shaders.js';
import { beginMotion, updateMotion } from './pocket-motion.js';

const nextFrame = () => new Promise(requestAnimationFrame);
const names = ['phase', 'micro', 'spectrum', 'thin', 'ilettRamp', 'ilettMask', 'dust', 'gold', 'opal'];
const samplers = [
  'phaseTex',
  'microTex',
  'spectrumTex',
  'thinFilmTex',
  'ilettRamp',
  'ilettMask',
  'dust',
  'gold',
  'opal',
];
const opts = {
  powerPreference: 'low-power',
  alpha: true,
  antialias: false,
  premultipliedAlpha: true,
  depth: false,
  stencil: false,
  preserveDrawingBuffer: false,
};
const canvas = () => document.createElement('canvas');
const asset = (p) => new URL('../assets/' + p, import.meta.url);
async function image(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}
const dataImage = (svg) => image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
const powers = { round: 2, oblong: 2.48, capsule: 2.85, softgel: 2.24 };
const Pack = window.BlistrPack;

// Read the original vector definitions from an isolated dummy pack. Names,
// identifiers and dose records never enter a data URL or a texture cache.
function cutsSheet(scene) {
  const count = Pack.tearCount;
  if (count !== 8) throw Error('Unsupported foil set');
  const med = {
    id: 'foil',
    name: '',
    packNumber: 1,
    shape: 'round',
    color: 'ivory',
    layout: 4,
    count,
    taken: Array(count).fill(true),
    foilTears: Array.from({ length: count }, (_, i) => i),
  };
  const holder = document.createElement('div');
  holder.innerHTML = Pack.packHTML(med);
  scene.applyObject.call({ med, card: holder }, scene.style.object);
  const defs = holder.querySelector('defs').outerHTML;
  const shapes = [...holder.querySelectorAll('.foil-tear')]
    .map(
      (svg, i) =>
        '<g transform="translate(' +
        (i % 4) * 100 +
        ' ' +
        Math.floor(i / 4) * 100 +
        ')">' +
        svg.innerHTML +
        '</g>',
    )
    .join('');
  return dataImage(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="512" viewBox="0 0 400 200">' +
      defs +
      shapes +
      '</svg>',
  );
}
async function engraving(id) {
  const res = await fetch(asset('packs/' + id + '.svg'));
  if (!res.ok) throw Error('Engraving unavailable');
  const svg = (await res.text()).replace(
    /<svg\b([^>]*)>/,
    (_, a) => '<svg width="960" height="1350"' + a.replace(/\s(?:width|height)="[^"]*"/g, '') + '>',
  );
  return dataImage(svg);
}
function sparkSheet(art) {
  const p = prints.find((p) => p.id === art);
  const div = document.createElement('div');
  div.innerHTML = fragments(p);
  const groups = [...div.querySelectorAll('svg g')];
  if (groups.length !== 28) throw Error('Unsupported fragment layout');
  const glyphs = groups
    .map((node, i) => {
      const g = node.cloneNode(true);
      g.removeAttribute('style');
      g.setAttribute(
        'transform',
        g
          .getAttribute('transform')
          .replace(
            /^translate[^)]+[)]/,
            'translate(' + ((i % 7) * 56 + 28) + ' ' + (Math.floor(i / 7) * 56 + 28) + ')',
          ),
      );
      return g.outerHTML;
    })
    .join('');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1176" height="672" viewBox="0 0 392 224" color="' +
    p.color +
    '">' +
    glyphs +
    '</svg>';
  return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}

async function linkAll(gl, keys, style, shape) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  const programs = keys.map((name) => {
    const p = gl.createProgram();
    const sources = name.startsWith('layer')
      ? kernels.coating(style, Number(name.slice(-1)))
      : kernels[name === 'domes' && shape !== 'round' ? 'shapedDomes' : name];
    const shaders = sources.map((src, i) => {
      const sh = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      gl.attachShader(p, sh);
      return sh;
    });
    gl.linkProgram(p);
    return { name, p, shaders };
  });
  while (
    ext &&
    !gl.isContextLost() &&
    programs.some(({ p }) => !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))
  )
    await nextFrame();
  if (gl.isContextLost()) throw Error('WebGL context lost');
  for (const { name, p, shaders } of programs) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw Error(
        name + ' ' + shaders.map((s) => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(p),
      );
    for (const sh of shaders) gl.deleteShader(sh);
  }
  return Object.fromEntries(
    programs.map(({ name, p }) => {
      const u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const k = gl.getActiveUniform(p, i).name;
        u[k.replace('[0]', '')] = gl.getUniformLocation(p, k);
      }
      return [name, { p, u }];
    }),
  );
}

function target(gl, w, h) {
  const tex = gl.createTexture(),
    fb = gl.createFramebuffer();
  gl.activeTexture(gl.TEXTURE0 + 12);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Incomplete framebuffer');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return {
    tex,
    fb,
    w,
    h,
    destroy() {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fb);
    },
  };
}
function pixels(w, h, budget, scale = 2.1) {
  const s = Math.min(devicePixelRatio, scale, Math.sqrt(budget / (w * h)));
  return [Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))];
}

// Production version of path C. All optical planes and pocket pieces share one
// WebGL2 canvas. The live controller still owns hit testing and confirmations.
export class UnifiedRenderer {
  constructor(scene, onLost) {
    const { card, controller: ctrl, style, med } = scene;
    Object.assign(this, { card, ctrl, style, scene, frames: 0, unified: true, ready: false });
    this.shape = Pack.shapeId(med.shape);
    this.slots = ['.foil-frame', '.foil-depth', '.foil-glaze'].map((q) => card.querySelector(q));
    this.grid = card.querySelector('.blister-grid');
    this.pockets = ctrl.pockets;
    this.count = this.pockets.length;
    if (!this.count || this.count > 20) throw Error('Unsupported pack');
    this.materials = [style.field, style.rear, style.front].map(packed);
    this.rim = packed(style.rim);
    this.cells = new Float32Array(this.count * 4);
    this.folds = new Float32Array(this.count * 4);
    this.poses = new Float32Array(this.count * 12);
    this.bands = new Float32Array([1 / 6, 0.5, 1 / 3, 1, 0.5, 0.5, 1 / 3, 1, 5 / 6, 0.5, 1 / 3, 1]);
    this.pressed = new Float32Array(this.count);
    this.transient = new Map();
    this.src = canvas();
    this.src.className = 'unified-output';
    this.src.setAttribute('aria-hidden', 'true');
    this.gl = this.src.getContext('webgl2', opts);
    if (!this.gl) throw Error('WebGL 2 unavailable');
    this.src.addEventListener('webglcontextlost', () => {
      if (!this.dead) onLost(this);
    });
    this.onLost = onLost;
  }
  bind(i, tex) {
    const g = this.gl;
    g.activeTexture(g.TEXTURE0 + i);
    g.bindTexture(g.TEXTURE_2D, tex);
  }
  upload(img, unit, mip = false, wrap, pre = false) {
    const g = this.gl,
      t = g.createTexture();
    this.bind(unit, t);
    if (pre) g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    if (img.data)
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, img.width, img.height, 0, g.RGBA, g.UNSIGNED_BYTE, img.data);
    else g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    if (pre) g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, wrap ?? g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, wrap ?? g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, mip ? g.LINEAR_MIPMAP_LINEAR : g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    if (mip) g.generateMipmap(g.TEXTURE_2D);
    return t;
  }
  use(k) {
    const { p, u } = this.programs[k];
    this.gl.useProgram(p);
    return u;
  }
  async init() {
    const { gl: g, style: s, ctrl, scene, shape } = this;
    const keys = ['layer0', 'layer1', 'layer2', 'domes', 'pockets', 'overlay', 'prepare', 'movingPockets'];
    const size = ctrl.size ?? Pack.fitSize(scene.med, 390, 490);
    this.wide = shape !== 'round' && size.horizontal;
    const extras = {
      sheet: image(asset('optics/' + shape + (this.wide ? '-wide' : '') + '.webp')),
      cuts: cutsSheet(scene),
    };
    if (s.art) {
      keys.push('ink', 'sparks');
      extras.ramp = image(asset('masks/coatings.png'));
      for (const [i, name] of [(s.backdrop || s.art) + '-sky', s.art + '-front'].entries()) {
        extras['art' + i] = image(asset('art/' + name + '.webp'));
        extras['mask' + i] = image(asset('masks/' + name + '.png'));
      }
      extras.shadow = image(asset('optics/' + s.art + '-cast.webp'));
      extras.stars = sparkSheet(s.art);
    }
    if (s.engraving) extras.etch = engraving(s.engraving);
    const [prog, maps, imgs] = await Promise.all([
      linkAll(g, keys, s, shape),
      loadAssets(),
      Promise.all(Object.values(extras)),
    ]);
    if (this.dead) return;
    this.programs = prog;
    names.forEach((name, i) => {
      this.upload(
        maps[name],
        i,
        i === 0 || i === 1 || i === 6,
        i === 0 ? g.MIRRORED_REPEAT : i === 1 ? g.REPEAT : undefined,
      );
    });
    for (let layer = 0; layer < 3; layer++) {
      const u = this.use('layer' + layer);
      samplers.forEach((key, i) => {
        if (u[key]) g.uniform1i(u[key], i);
      });
      if (u.uRim) g.uniform4fv(u.uRim, this.rim);
      if (u.uRegion) g.uniform4fv(u.uRegion, this.materials[layer]);
    }
    this.tex = Object.fromEntries(
      Object.keys(extras).map((k, i) => [
        k,
        this.upload(
          imgs[i],
          k === 'ramp' ? 11 : 12,
          k !== 'ramp' && k !== 'sheet',
          undefined,
          k === 'sheet' || k === 'cuts' || k === 'stars',
        ),
      ]),
    );
    if (s.art) {
      const u = this.use('ink'),
        a = s.artLayers;
      g.uniform1i(u.artwork, 9);
      g.uniform1i(u.separation, 10);
      g.uniform1i(u.ramps, 11);
      g.uniform1i(u.dustTex, 6);
      g.uniform4f(u.strength, a.metal, a.prism, a.pearl, a.finish);
    }
    for (const key of ['pockets', 'movingPockets', 'sparks', 'overlay']) {
      if (prog[key]) {
        const u = this.use(key);
        g.uniform1i(key === 'overlay' ? u.source : u.atlas, 12);
      }
    }
    g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);

    if (s.engraving) {
      const u = this.use('overlay');
      const [dark, light] = [
        ['#606b74', '#bfd8bf'],
        ['#9bafa3', '#ffffff'],
        ['#c78231', '#fff1ac'],
        ['#17376e', '#548cd2'],
        ['#a0a9ef', '#ffffff'],
        ['#62cfc7', '#f2ffe1'],
      ][s.engraving - 1] ?? [s.rim.tint, '#ffffff'];
      g.uniform3fv(u.inkDark, rgb(dark));
      g.uniform3fv(u.inkLight, rgb(light));
      g.uniform1f(u.engravingOpacity, s.engravingOpacity);
    }
    this.preparePockets();
    this.sync();
    this.ready = true;
    this.card.onBlistrPocket = (i, pressed, motion) => this.setPressed(i, pressed, motion);
    this.paint(true);
    if (g.getError() !== g.NO_ERROR) throw Error('Unified render failed');
  }
  preparePockets() {
    const { gl: g, style: s, card } = this;
    const result = (this.tiles = target(g, 768, 512));
    g.bindFramebuffer(g.FRAMEBUFFER, result.fb);
    g.viewport(0, 0, result.w, result.h);
    g.disable(g.BLEND);
    const u = this.use('prepare');
    g.uniform3fv(u.pillTint, rgb(card.style.getPropertyValue('--studio-pill').trim() || s.object.tint));
    g.uniform3fv(u.wellTint, rgb(s.object.wellTint));
    g.uniform1f(u.plastic, s.object.plastic);
    g.uniform1i(u.templateTex, 12);
    this.bind(12, this.tex.sheet);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.deleteTexture(this.tex.sheet);
    this.bind(12, result.tex);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.generateMipmap(g.TEXTURE_2D);
    this.bind(13, this.tex.cuts);
    for (const name of ['pockets', 'movingPockets']) {
      const p = this.use(name);
      g.uniform1i(p.cuts, 13);
      if (p.plastic) g.uniform1f(p.plastic, s.object.plastic);
    }
  }
  updateFold(i, med) {
    const angle =
      (parseFloat(this.pockets[i].button.style.getPropertyValue('--fold-angle')) * Math.PI) / 180 || 0;
    const variant = Pack.tearVariant(med, i);
    this.folds.set([Math.cos(angle), Math.sin(angle), variant % 4, Math.floor(variant / 4)], i * 4);
    this.foldDirty = true;
  }
  sync() {
    const med = this.ctrl.card === this.card ? this.ctrl.med : this.scene.med;
    let changed = this.foldDirty || this.layout !== this.ctrl.size;
    for (let i = 0; i < this.count; i++) {
      const pressed = !!med.taken?.[i];
      const state = this.transient.get(i);
      if (state?.pressed === pressed) continue;
      if (this.ready && !state && this.pressed[i] === Number(pressed)) {
        // A restored record can replace the tear without changing the dose count.
        if (!pressed || this.folds[4 * i + 2] + 4 * this.folds[4 * i + 3] === Pack.tearVariant(med, i)) continue;
      }
      changed = true;
      if (state || !this.ready) this.finishPocket(i, pressed);
      this.pressed[i] = Number(pressed);
      this.updateFold(i, med);
    }
    return changed;
  }
  resize() {
    const { ctrl, gl: g, grid, slots, src } = this;
    const w = slots[0].clientWidth,
      h = slots[0].clientHeight;
    // The holo fallback hides the rear plane before our first presentation.
    const iw = slots[2].clientWidth,
      ih = slots[2].clientHeight;
    const gw = grid.clientWidth,
      gh = grid.clientHeight;
    if (!ctrl.size || Math.min(w, h, gw, gh, iw, ih) <= 0) return false;
    this.layout = ctrl.size;
    if ((this.shape !== 'round' && ctrl.size.horizontal) !== this.wide) throw Error('Geometry changed');
    Object.assign(this, { w, h, iw, ih });
    this.radii = slots.map((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 14);
    const ratio = devicePixelRatio,
      field = pixels(w, h, 580000),
      film = pixels(iw, ih, 220000);
    this.dims = [field, film, film];
    const scale = Math.min(800 / w, 1120 / h, ratio);
    src.width = Math.round(w * scale);
    src.height = Math.round(h * scale);
    this.film?.destroy();
    this.film = target(g, ...film);
    this.fieldBuffer?.destroy();
    this.fieldBuffer = src.width * src.height > field[0] * field[1] * 1.02 ? target(g, ...field) : null;
    const lens = this.pockets[0].button.querySelector('.pocket-film');
    const lw = lens.offsetWidth,
      lh = lens.offsetHeight;
    const span = ((this.shape === 'round' ? ctrl.size.unit : ctrl.size.long) * 108) / 94;
    this.span = [span / w, span / h];
    this.lens = [lw / w, lh / h];
    this.aspect = lw / lh;
    this.dome?.destroy();
    const res = (n) => Math.max(64, Math.min(256, Math.round(n * scale)));
    this.dome = target(g, res(lw) * 3, res(lh));
    this.centers = this.pockets.map(({ button: b }, i) => {
      const x = (b.offsetLeft + b.offsetWidth * 0.5) / gw;
      const y = (b.offsetTop + b.offsetHeight * 0.5) / gh;
      this.cells[4 * i + 3] = x < 0.36 ? 0 : x > 0.64 ? 2 : 1;
      return [0.067 + x * 0.866, 0.066 + y * 0.844];
    });
    this.scale = parseFloat(ctrl.card.style.transform.match(/scale\(([\d.]+)/)?.[1]) || 1;
    for (const name of ['pockets', 'movingPockets']) {
      const p = this.use(name);
      g.uniform2f(p.cutSpan, (lw * 0.88) / span, (lh * 0.88) / span);
    }
    this.size = [src.width, src.height];
    return true;
  }
  // Project a plane at z back to the local card. Perspective and roll stay
  // identical to the native CSS transform on the shell and real buttons.
  camera() {
    const { x, y } = this.ctrl.pose,
      m = window.BlistrPack.tiltMatrix(x, y);
    const dy = -0.03 * this.layout.sh;
    this.eye = [m[1] * dy + m[2] * 850, m[5] * dy + m[6] * 850, m[9] * dy + m[10] * 850];
  }
  project(z) {
    const [x, y, t] = this.eye,
      k = t / (t - z);
    return [k, 0.5 + ((1 - k) * x) / (this.w * this.scale), 0.5 + ((1 - k) * y) / (this.h * this.scale)];
  }
  plane(z) {
    const [k, x, y] = this.project(z);
    this.full();
    this.placement = [2 * x - 1, 1 - 2 * y, 0.942 * k, 0.954 * k];
  }
  full() {
    this.gl.viewport(0, 0, this.src.width, this.src.height);
  }
  drawField(i, view) {
    const { gl: g, style: s } = this;
    const [w, h] = this.dims[i];
    g.disable(g.BLEND);
    g.bindFramebuffer(g.FRAMEBUFFER, i ? this.film.fb : (this.fieldBuffer?.fb ?? null));
    if (i || this.fieldBuffer) g.viewport(0, 0, w, h);
    else this.full();
    const u = this.use('layer' + i);
    if (u.covered)
      g.uniform1i(
        u.covered,
        Number(i === 0 && s.art === 'hinode' && s.artOpacity === 1 && s.artLayers.sky === 1 && !s.backdrop),
      );
    g.uniform3fv(u.uView, view);
    if (u.uSize) g.uniform2f(u.uSize, w, h);
    g.uniform1f(u.uAspect, h / w);
    g.uniform1f(u.uRadius, this.radii[i] / (i ? this.iw : this.w));
    g.drawArrays(g.TRIANGLES, 0, 3);
    if (i) {
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.plane(i === 1 ? s.object.rearZ : s.object.frontZ);
      this.overlay(this.film.tex, 0);
    } else if (this.fieldBuffer) {
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.full();
      this.placement = [0, 0, 1, 1];
      this.overlay(this.fieldBuffer.tex, 0, 0, 0, true);
    }
  }
  overlay(tex, effect, dx = 0, dy = 0, replace = false) {
    const g = this.gl,
      u = this.use('overlay');
    this.bind(12, tex);
    if (replace) g.disable(g.BLEND);
    else g.enable(g.BLEND);
    g.uniform4fv(u.place, this.placement);
    g.uniform1i(u.effect, effect);
    g.uniform3f(u.clipBox, this.iw, this.ih, 13);
    g.uniform4f(u.crop, 0.5 - 0.5 / 1.1 - dx, 0.5 - 0.5 / 1.1 - dy, 1 / 1.1, 1 / 1.1);
    if (effect === 2) g.uniform1f(u.position, 0.5 + this.y * 0.0135 - this.x * 0.0072);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
  }
  drawArt(i) {
    const { gl: g, style: s } = this;
    const a = s.artLayers,
      d = s.artDepth * 0.64;
    this.plane(i ? 4 : 1.3);
    g.enable(g.BLEND);
    const dx = this.px * (i ? 0.041 : -0.034) * d;
    const dy = this.py * (i ? 0.034 : -0.029) * d;
    if (i)
      this.overlay(
        this.tex.shadow,
        1,
        dx - (this.px * 9 * d) / (1.1 * this.iw),
        dy + ((6 - this.py * 8) * d) / (1.1 * this.ih),
      );
    const u = this.use('ink');
    g.uniform4fv(u.place, this.placement);
    g.uniform3f(u.clipBox, this.iw, this.ih, 13);
    g.uniform1f(u.hero, i);
    g.uniform2f(u.tilt, this.y / 26, -this.x / 23);
    g.uniform1f(u.aspect, this.ih / this.iw);
    g.uniform4f(u.crop, 0.5 - 0.5 / 1.1 - dx, 0.5 - 0.5 / 1.1 - dy, 1 / 1.1, 1 / 1.1);

    g.uniform1f(u.alphaScale, s.artOpacity * (i ? a.subject : a.sky));
    this.bind(9, this.tex['art' + i]);
    this.bind(10, this.tex['mask' + i]);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    if (i) {
      this.plane(5);
      const p = this.use('sparks');
      this.bind(12, this.tex.stars);
      g.uniform4fv(p.place, this.placement);
      g.uniform3f(p.clipBox, this.iw, this.ih, 13);
      g.uniform1f(p.opacity, s.artOpacity * a.near);
      g.uniform4f(p.motion, this.y / 26, -this.x / 23, this.px * 0.06 * d, this.py * 0.05 * d);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, 28);
    }
  }
  drawPockets() {
    const {
      gl: g,
      cells,
      dome,
      style: { object: o },
    } = this;
    // Share three view bands across the entire pocket grid.
    g.bindFramebuffer(g.FRAMEBUFFER, dome.fb);
    g.viewport(0, 0, dome.w, dome.h);
    g.disable(g.BLEND);
    g.clear(g.COLOR_BUFFER_BIT);
    const u = this.use('domes');
    g.uniform4fv(u.rects, this.bands);
    g.uniform3fv(u.view, viewVector(this.x, this.y));
    g.uniform4f(
      u.profile,
      powers[this.shape],
      this.aspect,
      o.plastic * o.domeGloss,
      o.plastic * o.domeIridescence,
    );
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, 3);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    this.full();
    if (this.foldDirty) {
      for (const key of ['pockets', 'movingPockets']) g.uniform4fv(this.use(key).folds, this.folds);
      this.foldDirty = false;
    }
    const [k, cx, cy] = this.project(6);
    for (let i = 0; i < this.count; i++) {
      const [x, y] = this.centers[i];
      cells[4 * i] = cx + (x - 0.5) * k;
      cells[4 * i + 1] = cy + (y - 0.5) * k;
      cells[4 * i + 2] = this.pressed[i];
    }
    if (this.transient.size) {
      // Move only active static sprites off screen. Restore their centres
      // before shading the optical domes above the animated pieces.
      let j = 0;
      for (const [i, t] of this.transient) {
        const v = t.current;
        this.poses[j] = cells[i * 4];
        this.poses[j + 1] = cells[i * 4 + 1];
        this.poses[j + 2] = i;
        this.poses[j + 4] = v.pill;
        this.poses[j + 5] = v.opacity;
        this.poses[j + 6] = v.tear;
        this.poses[j + 7] = v.foil;
        this.poses[j + 8] = v.film;
        this.poses[j + 9] = v.plastic * o.plastic;
        cells[i * 4] = -2;
        j += 12;
      }
    }
    const p = this.use('pockets');
    g.uniform4fv(p.cells, cells);
    g.enable(g.BLEND);
    g.uniform1i(p.highlights, 0);
    this.bind(12, this.tiles.tex);
    g.uniform2f(p.span, this.span[0] * k, this.span[1] * k);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.count);
    if (this.transient.size) {
      const m = this.use('movingPockets');
      g.uniform4fv(m.poses, this.poses);
      g.uniform2f(m.span, this.span[0] * k, this.span[1] * k);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.transient.size * 4);
      this.use('pockets');
      let j = 0;
      for (const i of this.transient.keys()) {
        cells[4 * i] = this.poses[j];
        j += 12;
      }
      g.uniform4fv(p.cells, cells);
    }
    g.uniform1i(p.highlights, 1);
    this.bind(12, dome.tex);
    g.uniform2f(p.span, this.lens[0] * k, this.lens[1] * k);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, this.count);
  }

  finishPocket(i, pressed) {
    this.transient.delete(i);
    this.pressed[i] = +pressed;
    const pocket = this.pockets[i];
    pocket.button.classList.remove('just-pressed', 'just-restored');
    if (!pressed) this.ctrl.clearTear(pocket.pressed);
  }
  setPressed(i, yes, motion) {
    if (this.dead || this.card !== this.ctrl.card) return;
    if (yes) this.updateFold(i, this.ctrl.med);
    else if (this.ctrl.syncing) this.foldDirty = true;
    if (!motion || !this.ready || this.paused) {
      this.finishPocket(i, yes);
      if (!this.ctrl.syncing) this.paint();
      return;
    }
    this.transient.set(i, beginMotion(yes, this.transient.get(i)));
    this.animate();
  }
  animate() {
    if (this.animation || this.dead || this.paused || !this.transient.size) return;
    this.animation = requestAnimationFrame((stamp) => {
      this.animation = 0;
      const reduce = this.ctrl.reduceMotion();
      for (const [i, t] of this.transient) {
        t.start ??= stamp;
        const age = stamp - t.start;
        if (age >= t.duration || reduce) this.finishPocket(i, t.pressed);
        else this.pressed[i] = updateMotion(t, age).dome;
      }
      this.paint();
      this.animate();
    });
  }
  follow() {
    if (!this.animation) this.paint();
  }
  setPaused(yes) {
    this.paused = yes;
    if (yes) {
      cancelAnimationFrame(this.animation);
      this.animation = 0;
    } else {
      if (this.gl.isContextLost()) return this.onLost(this);
      this.sync();
      this.paint();
      this.animate();
    }
  }
  checkPresentation() {
    if (this.frames && this.onPresented) {
      const notify = this.onPresented;
      this.onPresented = null;
      notify();
    }
  }
  paint(initial = false) {
    if (!this.ready || this.dead || this.paused || this.ctrl.card !== this.card || document.hidden) return;
    try {
      if (this.layout !== this.ctrl.size || !this.size) {
        if (!this.resize()) return;
      }
      const { x, y } = this.ctrl.opticalPose;
      this.x = x;
      this.y = y;
      this.px = this.ctrl.pose.y / 26;
      this.py = -this.ctrl.pose.x / 23;
      this.camera();
      const v = viewVector(x, y, this.style.optics.viewClamp);
      this.drawField(0, v);
      if (this.style.engraving) {
        this.plane(1.15);
        this.overlay(this.tex.etch, 2);
      }
      if (this.style.art) this.drawArt(0);
      this.drawField(1, v);
      if (this.style.art) this.drawArt(1);
      this.drawPockets();
      this.drawField(2, v);
      if (!this.frames) {
        this.card.append(this.src);
        this.card.classList.add('unified-skin', 'studio-rendered', 'has-pocket-optics');
      }
      this.frames++;
      this.checkPresentation();
    } catch (error) {
      if (initial) throw error;
      this.onLost(this);
    }
  }
  destroy() {
    if (this.dead) return;
    this.dead = true;
    this.ready = false;
    cancelAnimationFrame(this.animation);
    this.onPresented = null;
    for (const [i, t] of this.transient) this.finishPocket(i, t.pressed);
    this.card.onBlistrPocket = null;
    this.card.classList.remove('unified-skin', 'has-pocket-optics', 'studio-rendered');
    this.src.remove();
    this.tiles?.destroy();
    this.film?.destroy();
    this.dome?.destroy();
    this.fieldBuffer?.destroy();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.src.width = this.src.height = 1;
  }
}
