import { loadAssets } from '../engine/renderer.js';
import { packed, viewVector } from '../engine/materials.js';
import { tiltPrint } from '../engine/prints.js';
import * as kernels from './kernels.js?v=return1';
import { beginMotion, updateMotion } from './motion.js';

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
async function engraving() {
  const res = await fetch(asset('packs/1.svg'));
  if (!res.ok) throw Error('Carbon mask');
  const svg = (await res.text()).replace('<svg ', '<svg width="960" height="1350" ');
  return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}
function sparkSheet(card) {
  const groups = [...card.querySelectorAll('.depth-near svg g')];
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
    card.style.getPropertyValue('--ink-color') +
    '">' +
    glyphs +
    '</svg>';
  return image('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
}

async function linkAll(gl, keys, style) {
  const ext = gl.getExtension('KHR_parallel_shader_compile');
  const programs = keys.map((name) => {
    const p = gl.createProgram();
    const sources = name.startsWith('layer')
      ? kernels.coating(style, Number(name.slice(-1)))
      : kernels[name];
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
function output(parent, src, slot, domes = false) {
  const el = canvas();
  el.setAttribute('aria-hidden', 'true');
  if (slot) {
    el.className = 'optical-surface';
    parent.prepend(el);
  } else {
    const wrap = document.createElement('div');
    wrap.className = (domes ? 'pocket-optics ' : '') + 'print-output';
    wrap.append(el);
    parent.append(wrap);
    if (!domes) parent.classList.add('gpu-print');
  }
  const bitmap = src.transferToImageBitmap && el.getContext('bitmaprenderer');
  const ctx = bitmap || el.getContext('2d');
  if (!ctx) throw Error('Canvas output unavailable');
  return {
    resize(w, h) {
      el.width = bitmap ? src.width : w;
      el.height = bitmap ? src.height : h;
      el.style.width = (100 * el.width) / w + '%';
      el.style.height = (100 * el.height) / h + '%';
      el.style.borderRadius = '0';
    },
    present() {
      if (bitmap) ctx.transferFromImageBitmap(src.transferToImageBitmap());
      else {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(src, 0, 0);
      }
    },
  };
}
function pixels(w, h, budget, scale = 2.1) {
  const s = Math.min(devicePixelRatio, scale, Math.sqrt(budget / (w * h)));
  return [Math.max(2, Math.round(w * s)), Math.max(2, Math.round(h * s))];
}

// B and C share the exact same optical kernels. Only C projects the depth
// planes into a single canvas. The original controller owns all hit testing.
export class GPU {
  constructor(scene, skin, unified, onLost) {
    const { card, controller, style } = scene;
    Object.assign(this, { card, ctrl: controller, style, skin, unified, frames: 0, passes: 0, onLost });
    const slots = ['.foil-frame', '.foil-depth', '.foil-glaze'].map((q) => card.querySelector(q));
    this.slots = slots;
    this.grid = card.querySelector('.blister-grid');
    this.plates = [...card.querySelectorAll('[data-print]')];
    this.materials = [style.field, style.rear, style.front].map(packed);
    this.rim = packed(style.rim);
    this.cells = new Float32Array(48);
    this.bands = new Float32Array([1 / 6, 0.5, 1 / 3, 1, 0.5, 0.5, 1 / 3, 1, 5 / 6, 0.5, 1 / 3, 1]);
    this.pressed = new Float32Array(12);
    this.transient = new Map();
    if (unified) this.poses = new Float32Array(12 * 12);
    for (let i = 0; i < 12; i++) this.pressed[i] = scene.med.taken[i] ? 1 : 0;
    let src, gl;
    if (!unified && typeof OffscreenCanvas !== 'undefined') {
      try {
        src = new OffscreenCanvas(1, 1);
        gl = src.getContext('webgl2', opts);
      } catch {}
    }
    if (!gl) {
      src = canvas();
      gl = src.getContext('webgl2', opts);
    }
    if (!gl) throw Error('WebGL 2 unavailable');
    this.gl = gl;
    this.src = src;
    src.addEventListener('webglcontextlost', () => {
      if (!this.dead) this.onLost();
    });
    if (unified) {
      card.classList.add('single');
      src.className = 'single-output';
      src.setAttribute('aria-hidden', 'true');
      card.append(src);
    } else {
      this.surfaces = [
        ...slots.map((el) => output(el, src, true)),
        ...this.plates.map((el) => output(el, src, false)),
        output(this.grid, src, false, true),
      ];
    }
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
    const { gl: g, style: s, unified: one, card } = this;
    const keys = ['layer0', 'layer1', 'layer2', 'domes', 'pockets'];
    if (s.art) keys.push('ink');
    if (one) keys.push('overlay', 'movingPockets', ...(s.art ? ['sparks'] : []));
    const extras = {};
    if (s.art) {
      extras.ramp = image(asset('masks/coatings.png'));
      for (const [i, el] of this.plates.entries()) {
        extras['art' + i] = image(el.querySelector('img').src);
        extras['mask' + i] = image(asset('masks/' + el.dataset.print + '.png'));
      }
      if (one) {
        extras.shadow = image(new URL('./plates/' + s.art + '-cast.webp', import.meta.url));
        extras.stars = sparkSheet(card);
      }
    } else if (one) extras.etch = engraving();
    if (one) {
      extras.parts = image(new URL('./plates/parts-' + this.skin + '.webp', import.meta.url));
      extras.pills = image(new URL('./plates/' + this.skin + '.webp', import.meta.url));
      card.querySelectorAll('.print-plane,.etch').forEach((n) => n.remove());
    }
    const [prog, maps, imgs] = await Promise.all([
      linkAll(g, keys, s),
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
          k !== 'ramp',
          undefined,
          k === 'pills' || k === 'parts' || k === 'stars',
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
    this.resize();
    this.ready = true;
    this.paint();
    if (g.getError() !== g.NO_ERROR) throw Error('WebGL draw failed');
  }
  resize() {
    const { ctrl, gl: g, unified: one, grid, slots, src } = this;
    this.layout = ctrl.size;
    const w = (this.w = slots[0].clientWidth),
      h = (this.h = slots[0].clientHeight);
    const iw = (this.iw = slots[1].clientWidth),
      ih = (this.ih = slots[1].clientHeight);
    const gw = grid.clientWidth,
      gh = grid.clientHeight;
    this.radii = slots.map((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius) || 14);
    const ratio = devicePixelRatio;
    const field = pixels(w, h, 580000),
      film = pixels(iw, ih, 220000);
    const plate = [
      Math.min(800, Math.round(iw * 1.1 * ratio)),
      Math.min(1120, Math.round(ih * 1.1 * ratio)),
    ];
    this.dims = [field, film, film, ...this.plates.map(() => plate), pixels(gw, gh, 165000, 1.35)];
    if (one) {
      const s = Math.min(800 / w, 1120 / h, ratio);
      src.width = Math.round(w * s);
      src.height = Math.round(h * s);
      this.film?.destroy();
      this.film = target(g, ...film);
      // Match the native field budget even on 3x devices. Keep the final
      // composite and the pill/ink passes at their full output resolution.
      this.fieldBuffer?.destroy();
      this.fieldBuffer = src.width * src.height > field[0] * field[1] * 1.02 ? target(g, ...field) : null;
    } else {
      src.width = Math.max(...this.dims.map((d) => d[0]));
      src.height = Math.max(...this.dims.map((d) => d[1]));
      this.surfaces.forEach((p, i) => p.resize(...this.dims[i]));
    }
    const buttons = [...grid.querySelectorAll('.pack-pocket')];
    const unit = ctrl.size.unit;
    const lens = buttons[0].querySelector('.pocket-film').offsetWidth;
    this.span = [(unit * 108) / 94 / w, (unit * 108) / 94 / h];
    this.lens = [lens / (one ? w : gw), lens / (one ? h : gh)];
    this.dome?.destroy();
    const r = Math.max(
      72,
      Math.min(192, Math.round(lens * (one ? src.width / w : this.dims.at(-1)[0] / gw))),
    );
    this.dome = target(g, r * 3, r);
    this.centers = buttons.map((b) => {
      const x = (b.offsetLeft + b.offsetWidth * 0.5) / gw,
        y = (b.offsetTop + b.offsetHeight * 0.5) / gh;
      return one ? [0.067 + x * 0.866, 0.066 + y * 0.844] : [x, y];
    });
    this.scale = parseFloat(ctrl.card.style.transform.match(/scale\(([\d.]+)/)?.[1]) || 1;
    this.size = [src.width, src.height];
    this.outputs = one ? 1 : this.surfaces.length;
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
  begin(i) {
    const g = this.gl,
      [w, h] = this.dims[i];
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, this.src.height - h, w, h);
    g.disable(g.BLEND);
  }
  show(i) {
    this.surfaces[i].present();
  }
  full() {
    this.gl.viewport(0, 0, this.src.width, this.src.height);
  }
  drawField(i, view) {
    const { gl: g, style: s, unified: one } = this;
    const [w, h] = this.dims[i];
    if (!one) this.begin(i);
    else {
      g.disable(g.BLEND);
      g.bindFramebuffer(g.FRAMEBUFFER, i ? this.film.fb : (this.fieldBuffer?.fb ?? null));
      if (i || this.fieldBuffer) g.viewport(0, 0, w, h);
      else this.full();
    }
    const u = this.use('layer' + i);
    if (u.covered)
      g.uniform1i(
        u.covered,
        Number(i === 0 && this.skin === 20 && s.artOpacity === 1 && s.artLayers.sky === 1),
      );
    g.uniform3fv(u.uView, view);
    if (u.uSize) g.uniform2f(u.uSize, w, h);
    g.uniform1f(u.uAspect, h / w);
    g.uniform1f(u.uRadius, this.radii[i] / (i ? this.iw : this.w));
    g.drawArrays(g.TRIANGLES, 0, 3);
    if (!one) this.show(i);
    else if (i) {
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
    const { gl: g, unified: one, style: s } = this;
    const a = s.artLayers,
      d = s.artDepth * 0.64;
    let dx = 0,
      dy = 0;
    if (one) {
      this.plane(i ? 4 : 1.3);
      g.enable(g.BLEND);
      dx = this.px * (i ? 0.041 : -0.034) * d;
      dy = this.py * (i ? 0.034 : -0.029) * d;
      if (i)
        this.overlay(
          this.tex.shadow,
          1,
          dx - (this.px * 9 * d) / (1.1 * this.iw),
          dy + ((6 - this.py * 8) * d) / (1.1 * this.ih),
        );
    } else this.begin(i + 3);
    const u = this.use('ink');
    if (one) g.uniform4fv(u.place, this.placement);
    else g.uniform4f(u.place, 0, 0, 1, 1);
    g.uniform3f(u.clipBox, this.iw, this.ih, one ? 13 : 0);
    g.uniform1f(u.hero, i);
    g.uniform2f(u.tilt, this.y / 26, -this.x / 23);
    g.uniform1f(u.aspect, this.ih / this.iw);
    if (one) g.uniform4f(u.crop, 0.5 - 0.5 / 1.1 - dx, 0.5 - 0.5 / 1.1 - dy, 1 / 1.1, 1 / 1.1);
    else g.uniform4f(u.crop, 0, 0, 1, 1);
    g.uniform1f(u.alphaScale, one ? s.artOpacity * (i ? a.subject : a.sky) : 1);
    this.bind(9, this.tex['art' + i]);
    this.bind(10, this.tex['mask' + i]);
    g.drawArrays(g.TRIANGLE_STRIP, 0, 4);
    if (!one) this.show(i + 3);
    else if (i) {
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
      unified: one,
      cells,
      dome,
      style: { object: o },
    } = this;
    // Three view bands instead of evaluating the reflection twelve times.
    g.bindFramebuffer(g.FRAMEBUFFER, dome.fb);
    g.viewport(0, 0, dome.w, dome.h);
    g.disable(g.BLEND);
    g.clear(g.COLOR_BUFFER_BIT);
    const u = this.use('domes');
    g.uniform4fv(u.rects, this.bands);
    g.uniform3fv(u.view, viewVector(this.x, this.y));
    g.uniform4f(u.profile, 2, 1, o.plastic * o.domeGloss, o.plastic * o.domeIridescence);
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, 3);
    const index = this.dims.length - 1;
    if (one) {
      g.bindFramebuffer(g.FRAMEBUFFER, null);
      this.full();
    } else {
      this.begin(index);
      g.clear(g.COLOR_BUFFER_BIT);
    }
    const [k, cx, cy] = one ? this.project(6) : [1, 0.5, 0.5];
    for (let i = 0; i < 12; i++) {
      const [x, y] = this.centers[i];
      cells[4 * i] = cx + (x - 0.5) * k;
      cells[4 * i + 1] = cy + (y - 0.5) * k;
      cells[4 * i + 2] = this.pressed[i];
      cells[4 * i + 3] = i % 3;
    }
    if (this.transient.size) {
      // Move only active static sprites off screen. Restore their centres
      // before shading the optical domes above the animated pieces.
      let j = 0;
      for (const [i, t] of this.transient) {
        const v = t.current;
        this.poses[j] = cells[i * 4];
        this.poses[j + 1] = cells[i * 4 + 1];
        this.poses[j + 2] = i + 1;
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
    if (one) {
      g.enable(g.BLEND);
      g.uniform1i(p.highlights, 0);
      this.bind(12, this.tex.pills);
      g.uniform2f(p.span, this.span[0] * k, this.span[1] * k);
      g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, 12);
    }
    if (this.transient.size) {
      const m = this.use('movingPockets');
      g.uniform4fv(m.poses, this.poses);
      g.uniform2f(m.span, this.span[0] * k, this.span[1] * k);
      this.bind(12, this.tex.parts);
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
    g.drawArraysInstanced(g.TRIANGLE_STRIP, 0, 4, 12);
    if (!one) this.show(index);
  }
  finishPocket(i, pressed) {
    this.transient.delete(i);
    this.pressed[i] = +pressed;
    const pocket = this.ctrl.pockets[i];
    pocket.button.classList.remove('just-pressed', 'just-restored');
    if (!pressed) this.ctrl.clearTear(pocket.pressed);
  }
  setPressed(i, yes) {
    if (!this.unified) {
      this.pressed[i] = +yes;
      this.paint();
      return;
    }
    if (this.ctrl.reduceMotion()) {
      this.finishPocket(i, yes);
      this.paint();
      return;
    }
    this.transient.set(i, beginMotion(yes, this.transient.get(i)));
    this.animate();
  }
  animate() {
    if (this.animation || this.dead || !this.transient.size) return;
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
  paint() {
    if (!this.ready || this.dead || document.hidden) return;
    if (this.layout !== this.ctrl.size) this.resize();
    const { x, y } = this.ctrl.opticalPose;
    this.x = x;
    this.y = y;
    this.px = this.ctrl.pose.y / 26;
    this.py = -this.ctrl.pose.x / 23;
    if (!this.unified) tiltPrint(this.card, x, y, this.style.artDepth, this.ctrl.pose);
    else this.camera();
    const v = viewVector(x, y, this.style.optics.viewClamp);
    this.drawField(0, v);
    if (this.style.art) this.drawArt(0);
    else if (this.unified) {
      this.plane(1.15);
      this.overlay(this.tex.etch, 2);
    }
    this.drawField(1, v);
    if (this.style.art) this.drawArt(1);
    this.drawPockets();
    this.drawField(2, v);
    this.frames++;
  }
  destroy() {
    this.dead = true;
    this.ready = false;
    cancelAnimationFrame(this.animation);
    this.transient.clear();
    this.film?.destroy();
    this.dome?.destroy();
    this.fieldBuffer?.destroy();
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    this.src.width = this.src.height = 1;
  }
}
