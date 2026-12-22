import { packed, viewVector, clamp } from './materials.js';
import { VERT, FRAG, INK, INK_VERT, DOME_VERT, DOME } from './shaders.js';
import { SoftwareSurface, createCPUTexture } from './software.js';
const assetURL = (name) => new URL('../assets/' + name, import.meta.url).href;
const files = {
  phase: 'phase-map.png',
  micro: 'micro-map.png',
  spectrum: 'spectrum.png',
  thin: 'thin-film-lut.png',
  ilettRamp: 'ilett-ramp.png',
  ilettMask: 'ilett-mask.png',
  dust: 'goellner/glitter.png',
  gold: 'Gradient-2.png',
  opal: 'Gradient-3.png',
};
let assetPromise = null,
  cpu = null;
export function loadAssets() {
  return (assetPromise ??= Promise.all(
    Object.entries(files).map(async ([k, name]) => {
      if (k === 'phase' || k === 'micro') {
        const raw = await fetch(assetURL(name.replace('.png', '.rgba')));
        if (!raw.ok) throw Error('Missing ' + name);
        const data = new Uint8Array(await raw.arrayBuffer());
        if (data.length !== 512 * 768 * 4) throw Error('Invalid map length');
        return [k, { width: 512, height: 768, data }];
      }
      return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve([k, img]);
        img.onerror = () => reject(Error('Не завантажено ' + name));
        img.src = assetURL(name);
      });
    }),
  )
    .then(Object.fromEntries)
    .catch((err) => {
      assetPromise = null;
      throw err;
    }));
}
function cpuAssets(imgs) {
  return (cpu ??= Object.fromEntries(Object.entries(imgs).map(([k, img]) => [k, createCPUTexture(img)])));
}
const uniformNames = [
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
function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw Error(log);
  }
  return s;
}
function link(gl, fragment, vertex = VERT) {
  const v = compile(gl, gl.VERTEX_SHADER, vertex),
    f = compile(gl, gl.FRAGMENT_SHADER, fragment),
    program = gl.createProgram();
  gl.attachShader(program, v);
  gl.attachShader(program, f);
  gl.linkProgram(program);
  gl.deleteShader(v);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw Error(gl.getProgramInfoLog(program));
  }
  return program;
}
// One GPU device for the live pack and the preview. Outputs keep their CSS Z
// positions, so the grid can still occlude the rear film but not the glaze.
let shared;
class Device {
  constructor(imgs) {
    this.users = new Set();
    this.memory = 0;
    this.w = 0;
    this.h = 0;
    let canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : null;
    const opts = {
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    };
    let gl = canvas?.getContext('webgl2', opts);
    if (!gl) {
      canvas = document.createElement('canvas');
      gl = canvas.getContext('webgl2', opts);
    }
    if (!gl) throw Error('WebGL 2 unavailable');
    this.gl = gl;
    this.canvas = canvas;
    const program = link(gl, FRAG);
    this.program = program;
    gl.useProgram(program);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    this.u = Object.fromEntries(
      [
        'uRegion[0]',
        'uRim[0]',
        'uView',
        'uSize',
        'uAspect',
        'uRadius',
        'uPass',
        'uOpacity',
        'uMask',
        ...uniformNames,
      ].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    this.textures = [];
    for (const [i, key] of Object.keys(files).entries()) {
      const im = imgs[key],
        t = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      if (im.data)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, im.width, im.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, im.data);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        i < 2 || i === 6 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      // The brushed grain and disc grid tile. The nonperiodic phase maps
      // need reflected edges. Keep color tables and masks clamped.
      const wrap = key === 'micro' ? gl.REPEAT : key === 'phase' ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      if (i < 2 || i === 6) gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(this.u[uniformNames[i]], i);
      this.textures.push(t);
      this.memory += im.width * im.height * 4 * (i < 2 || i === 6 ? 4 / 3 : 1);
    }
    this.textureMemory = this.memory;
    gl.uniform1f(this.u.uOpacity, 1);
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.debug = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpuName = this.debug
      ? String(gl.getParameter(this.debug.UNMASKED_RENDERER_WEBGL))
      : 'Unreported by browser';
    canvas.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        if (shared === this) shared = null;
        for (const engine of [...this.users]) engine.loseDevice('WebGL context lost');
      },
      { once: true },
    );
  }
  begin(w, h) {
    // Never resize between layers. Render a top-left viewport and clip its
    // unused extent in the destination plane, preserving each pixel budget.
    if (w > this.w) this.canvas.width = this.w = w;
    if (h > this.h) this.canvas.height = this.h = h;
    const gl = this.gl;
    gl.viewport(0, this.h - h, w, h);
  }
  output(canvas) {
    const bitmap = this.canvas.transferToImageBitmap && canvas.getContext('bitmaprenderer');
    const ctx = bitmap || canvas.getContext('2d');
    if (!ctx) throw Error('No presentation context');
    let last = '';
    return (w, h) => {
      const key = [w, h, this.w, this.h].join('/');
      if (last !== key) {
        const W = bitmap ? this.w : w,
          H = bitmap ? this.h : h;
        canvas.width = W;
        canvas.height = H;
        canvas.style.width = (100 * W) / w + '%';
        canvas.style.height = (100 * H) / h + '%';
        canvas.style.borderRadius = '0';
        last = key;
      }
      if (bitmap) ctx.transferFromImageBitmap(this.canvas.transferToImageBitmap());
      else {
        ctx.globalCompositeOperation = 'copy';
        ctx.drawImage(this.canvas, 0, 0, w, h, 0, 0, w, h);
      }
    };
  }
  initInk() {
    if (this.ink) return;
    const gl = this.gl,
      p = link(gl, INK, INK_VERT);
    gl.useProgram(p);
    this.inkU = Object.fromEntries(
      ['artwork', 'separation', 'ramps', 'dustTex', 'strength', 'tilt', 'aspect', 'hero'].map((k) => [
        k,
        gl.getUniformLocation(p, k),
      ]),
    );
    for (const [k, i] of Object.entries({ artwork: 9, separation: 10, ramps: 11, dustTex: 6 }))
      gl.uniform1i(this.inkU[k], i);
    this.ink = p;
  }
  upload(image, unit) {
    const gl = this.gl,
      t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit === 11 ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
    if (unit !== 11) gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  release(engine) {
    this.users.delete(engine);
    if (this.users.size) return;
    // Reuse compiled shaders when the next blister mounts in the same turn.
    clearTimeout(this.releaseTimer);
    this.releaseTimer = setTimeout(() => this.dispose(), 350);
  }
  dispose() {
    if (this.users.size) return;
    if (shared === this) shared = null;
    const gl = this.gl;
    if (!gl.isContextLost()) {
      if (this.dome) gl.deleteProgram(this.dome);
      if (this.ink) gl.deleteProgram(this.ink);
      for (const t of this.textures) gl.deleteTexture(t);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  }
}
class GLSurface {
  constructor(canvas, device, pass) {
    this.canvas = canvas;
    this.pass = pass;
    this.device = device;
    this.gl = device.gl;
    this.mode = 'WebGL 2 · shared';
    this.gpuName = device.gpuName;
    this.ext = device.ext;
    this.memory = 0;
    this.draws = 0;
    this.pending = [];
    this.present = device.output(canvas);
  }
  render(w, h, view, mat, rim, radius, styleKey, measure) {
    const d = this.device,
      gl = d.gl,
      u = d.u;
    if (gl.isContextLost()) return;
    d.begin(w, h);
    gl.useProgram(d.program);
    if (this.lastStyle !== styleKey) {
      this.region = packed(mat);
      this.rim = packed(rim || mat);
      this.lastStyle = styleKey;
    }
    gl.uniform4fv(u['uRegion[0]'], this.region);
    gl.uniform4fv(u['uRim[0]'], this.rim);
    gl.uniform1f(u.uPass, this.pass);
    gl.uniform1f(u.uMask, mat.mask || 0);
    gl.uniform3fv(u.uView, view);
    if (u.uSize) gl.uniform2f(u.uSize, w, h);
    gl.uniform1f(u.uAspect, h / w);
    gl.uniform1f(u.uRadius, radius);
    // Asynchronous GPU timer (never gl.finish/readPixels in the animation loop).
    if (this.ext && measure) {
      const ext = this.ext;
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      if (disjoint) {
        for (const q of this.pending) gl.deleteQuery(q);
        this.pending = [];
        this.gpuMs = null;
      } else
        while (this.pending.length && gl.getQueryParameter(this.pending[0], gl.QUERY_RESULT_AVAILABLE)) {
          const q = this.pending.shift();
          this.gpuMs = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
          gl.deleteQuery(q);
        }
      if (!disjoint && this.pending.length < 3 && this.draws % 4 === 0) {
        const q = gl.createQuery();
        gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        this.pending.push(q);
      } else gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.present(w, h);
    this.draws++;
    this.memory = this.canvas.width * this.canvas.height * 4;
  }
  destroy() {
    for (const q of this.pending) this.gl.deleteQuery(q);
  }
}
function makeCanvas(slot, label) {
  const can = document.createElement('canvas');
  can.className = 'optical-surface';
  can.setAttribute('aria-hidden', 'true');
  can.dataset.surface = label;
  slot.prepend(can);
  return can;
}
const budgets = {
  quality: [820000, 320000, 320000],
  balanced: [580000, 220000, 220000],
  eco: [340000, 130000, 130000],
  software: [88000, 35000, 35000],
  softwareEco: [60000, 23000, 23000],
  softwareHigh: [110000, 44000, 44000],
};
/**
 * One active object: three small layer surfaces, each independently clipped and
 * at its original CSS Z plane. No draw per pill or per sparkle. The 3D pose
 * and the slower bounded tangent-space optical camera are independent.
 */
export class MaterialEngine {
  constructor({ slots, onInfo = () => {}, onFrame = () => {}, forceSoftware = false }) {
    Object.assign(this, {
      slots,
      onInfo,
      onFrame,
      forceSoftware,
      style: null,
      revision: 0,
      pose: { x: 0, y: 0 },
      optical: { x: 0, y: 0 },
      sizes: [],
      surfaces: [],
      quality: 'balanced',
      visible: true,
      frame: 0,
      lastTime: 0,
      lastKeys: [],
      draws: 0,
      submissions: 0,
      lastCPU: 0,
      cpuSamples: [],
      measure: false,
      ready: false,
      disposed: false,
      dirty: true,
    });
    this.onVisibility = () => {
      if (document.hidden) {
        this.stop();
      } else {
        this.dirty = true;
        this.request();
      }
    };
    document.addEventListener('visibilitychange', this.onVisibility);
  }
  async init() {
    this.imgs = await loadAssets();
    if (this.disposed) return this;
    if (!this.forceSoftware)
      try {
        this.device = shared ??= new Device(this.imgs);
        clearTimeout(this.device.releaseTimer);
        this.device.users.add(this);
      } catch (e) {
        this.reason = e.message;
      }
    for (let i = 0; i < 3; i++) this.addSurface(i, !this.device);
    this.ready = true;
    if (this.style) this.prepareInk();
    this.observer = new ResizeObserver(() => {
      this.measureSize();
      this.request(true);
    });
    for (const s of this.slots) this.observer.observe(s);
    this.intersection = new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting;
        if (this.visible) {
          this.measureSize();
          this.request(true);
        } else this.stop();
      },
      { threshold: 0.02 },
    );
    this.intersection.observe(this.slots[0].closest('.stage') || this.slots[0]);
    this.measureSize();
    this.report();
    this.request(true);
    return this;
  }
  addSurface(i, software = false) {
    const slot = this.slots[i],
      label = ['face', 'rear-film', 'front-film'][i],
      can = makeCanvas(slot, label);
    let s;
    try {
      if (software) throw Error(this.reason || 'Software mode selected');
      s = new GLSurface(can, this.device, i);
    } catch (error) {
      can.remove();
      const c = makeCanvas(slot, label);
      s = new SoftwareSurface(c, cpuAssets(this.imgs), i);
      s.reason = String(error.message);
    }
    this.surfaces[i] = s;
    if (s instanceof SoftwareSurface && !this.worker && !this.noWorker && typeof Worker !== 'undefined') {
      try {
        const worker = (this.worker = new Worker(new URL('./foil-worker.js', import.meta.url), {
          type: 'module',
        }));
        worker.onerror = () => this.workerFailed();
        worker.onmessage = ({ data }) => {
          if (this.disposed || this.worker !== worker) return;
          this.pendingFoil = false;
          if (data.revision === this.revision) {
            for (const { i, w, h, pixels, memory } of data.frames) {
              const surface = this.surfaces[i],
                c = surface.canvas;
              if (c.width !== w) c.width = w;
              if (c.height !== h) c.height = h;
              surface.ctx.putImageData(new ImageData(pixels, w, h), 0, 0);
              surface.memory = memory;
              surface.draws++;
            }
            this.presented = (this.presented || 0) + 1;
            this.checkPresentation();
          }
          this.foilBuffers ??= [];
          for (const f of data.frames) this.foilBuffers[f.i] = f.pixels;
          if (this.latestFoil) this.sendFoil(this.latestFoil);
        };
        worker.postMessage({ textures: cpuAssets(this.imgs) });
      } catch {
        this.workerFailed();
      }
    }
  }
  workerFailed() {
    this.worker?.terminate();
    this.worker = null;
    this.noWorker = true;
    this.latestFoil = null;
    this.lastKeys = [];
    this.request(true);
  }
  sendFoil(batch) {
    // Never accumulate a queue of obsolete angles behind a slow CPU frame.
    if (this.pendingFoil) {
      this.latestFoil = batch;
      return;
    }
    this.latestFoil = null;
    this.pendingFoil = true;
    try {
      const recycle = this.foilBuffers;
      if (!recycle) {
        this.worker.postMessage(batch);
        return;
      }
      this.foilBuffers = null;
      this.worker.postMessage(
        { ...batch, recycle },
        recycle.filter(Boolean).map((p) => p.buffer),
      );
    } catch {
      this.workerFailed();
    }
  }
  fallback(i, reason) {
    const prev = this.surfaces[i];
    if (!prev || prev.mode.includes('fallback') || this.disposed) return;
    prev.canvas.remove();
    this.addSurface(i, true);
    this.surfaces[i].reason = reason;
    this.lastKeys[i] = '';
    this.report();
    this.request(true);
  }
  report() {
    this.onInfo(this.info());
  }
  measureSize() {
    this.sizes = this.slots.map((s) => ({
      w: Math.max(1, s.clientWidth),
      h: Math.max(1, s.clientHeight),
      radius: parseFloat(getComputedStyle(s).borderTopLeftRadius) || 14,
    }));
  }
  attachDomes(grid) {
    if (!this.device || !grid?.ctx) return;
    const d = this.device,
      gl = d.gl;
    try {
      if (!d.dome) {
        d.dome = link(gl, DOME, DOME_VERT);
        d.domeU = ['rects[0]', 'view', 'profile'].map((k) => gl.getUniformLocation(d.dome, k));
      }
      const wrap = document.createElement('div'),
        c = document.createElement('canvas');
      const present = d.output(c);
      wrap.className = 'pocket-optics print-output';
      wrap.setAttribute('aria-hidden', 'true');
      wrap.append(c);
      grid.grid.append(wrap);
      this.domes = { grid, wrap, present, rects: new Float32Array(200) };
      grid.gpuWrap = wrap;
      grid.gpuDraw = () => this.drawDomes();
      grid.draw();
    } catch (e) {
      this.detachDomes();
      this.domeError = String(e);
    }
  }
  detachDomes() {
    if (!this.domes) return;
    const { grid, wrap } = this.domes;
    wrap.remove();
    this.domes = null;
    grid.gpuWrap = null;
    grid.gpuDraw = null;
    grid.canvas.hidden = !grid.enabled;
    grid.lastShade = null;
    if (!this.disposed) grid.draw();
  }
  drawDomes() {
    const { grid: g, present, rects, wrap } = this.domes;
    const d = this.device,
      gl = d.gl,
      n = g.positions.length;
    if (!n || n > 50 || !g.height || gl.isContextLost()) return false;
    try {
      const first = g.positions[0],
        { plastic, domeGloss, domeIridescence } = g.object;
      if (!first.h || !first.w) return false;
      for (let i = 0; i < n; i++) {
        const p = g.positions[i],
          empty = p.button.classList.contains('empty'),
          s = empty ? 0.93 : 0.988;
        rects[i * 4] = p.x / g.width;
        rects[i * 4 + 1] = p.y / g.height;
        rects[i * 4 + 2] = ((p.w * s) / g.width) * (empty ? -1 : 1);
        rects[i * 4 + 3] = (p.h * s) / g.height;
      }
      const w = g.canvas.width,
        h = g.canvas.height;
      d.begin(w, h);
      gl.useProgram(d.dome);
      gl.clear(gl.COLOR_BUFFER_BIT);
      const [r, v, o] = d.domeU;
      gl.uniform4fv(r, rects);
      gl.uniform3fv(v, viewVector(g.pose.x, g.pose.y));
      gl.uniform4f(o, g.power, first.w / first.h, plastic * domeGloss, plastic * domeIridescence);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      present(w, h);
      g.canvas.hidden = true;
      wrap.hidden = false;
      this.draws++;
      return true;
    } catch (e) {
      this.domeError = String(e);
      this.detachDomes();
      return false;
    }
  }
  loseDevice(reason) {
    if (this.disposed) return;
    this.detachDomes();
    this.clearInk();
    this.device?.release(this);
    this.device = null;
    for (let i = 0; i < 3; i++) this.fallback(i, reason);
    this.useCssInk();
  }
  clearInk() {
    this.inkToken = null;
    this.inkBytes = 0;
    for (const p of this.plates || []) {
      p.el.classList.remove('gpu-print');
      p.wrap.remove();
      for (const t of p.textures) this.device?.gl.deleteTexture(t);
    }
    this.plates = null;
  }
  useCssInk() {
    for (const plate of this.slots[0].closest('.blister-card')?.querySelectorAll('[data-print]') || [])
      plate.enableCoats?.();
  }
  async prepareInk() {
    const d = this.device;
    if (!this.style?.art || !d) {
      this.useCssInk();
      return;
    }
    const els = [...this.slots[0].closest('.blister-card').querySelectorAll('[data-print]')];
    if (els.length !== 2) return this.useCssInk();
    const token = (this.inkToken = {});
    try {
      const load = async (path) => {
        const img = new Image();
        img.src = assetURL(path);
        await img.decode();
        return img;
      };
      const [ramp, ...maps] = await Promise.all([
        load('masks/coatings.png'),
        ...els.map(async (el) => {
          const img = el.querySelector('img');
          const [mask] = await Promise.all([load('masks/' + el.dataset.print + '.png'), img.decode()]);
          return [img, mask];
        }),
      ]);
      if (this.disposed || this.inkToken !== token) return;
      d.initInk();
      this.plates = [];
      if (!d.ramp) {
        d.ramp = d.upload(ramp, 11);
        d.textures.push(d.ramp);
      }
      for (const [i, el] of els.entries()) {
        const wrap = document.createElement('div'),
          c = document.createElement('canvas');
        wrap.className = 'print-output';
        wrap.append(c);
        el.append(wrap);
        const plate = { el, wrap, textures: [], hero: i };
        this.plates.push(plate);
        plate.present = d.output(c);
        for (const [j, img] of maps[i].entries()) {
          plate.textures.push(d.upload(img, 9 + j));
          this.inkBytes += (img.width * img.height * 4 * 4) / 3;
        }
      }
      this.request(true);
    } catch (err) {
      if (this.inkToken === token) {
        this.clearInk();
        this.useCssInk();
        this.inkError = String(err);
        this.request(true);
      }
    }
  }
  drawInk(force) {
    if (!this.plates) return;
    const d = this.device,
      gl = d.gl,
      u = d.inkU,
      size = this.sizes[1];
    if (gl.isContextLost() || !size || size.w < 2) return;
    const { x, y } = this.optical,
      a = this.style.artLayers;
    const w = Math.min(800, Math.round(size.w * 1.1 * (devicePixelRatio || 1))),
      h = Math.min(1120, Math.round(size.h * 1.1 * (devicePixelRatio || 1)));
    const key = [w, h, x.toFixed(2), y.toFixed(2), this.revision].join('/');
    if (!force && key === this.lastInk) return;
    this.lastInk = key;
    gl.useProgram(d.ink);
    gl.uniform4f(u.strength, a.metal, a.prism, a.pearl, a.finish);
    gl.uniform2f(u.tilt, y / 26, -x / 23);
    gl.uniform1f(u.aspect, size.h / size.w);
    for (const plate of this.plates) {
      if (plate.el.parentNode.hidden) continue;
      d.begin(w, h);
      gl.uniform1f(u.hero, plate.hero);
      for (const [i, t] of plate.textures.entries()) {
        gl.activeTexture(gl.TEXTURE0 + 9 + i);
        gl.bindTexture(gl.TEXTURE_2D, t);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      plate.present(w, h);
      if (!plate.presented) {
        plate.el.classList.add('gpu-print');
        plate.presented = true;
      }
      this.draws++;
    }
  }
  setStyle(s) {
    const changed = this.style?.art !== s.art || this.style?.backdrop !== s.backdrop;
    this.style = s;
    this.revision++;
    this.dirty = true;
    if (changed) this.clearInk();
    if (this.ready && !this.inkToken) this.prepareInk();
    this.request(true);
  }
  setQuality(q) {
    if (budgets[q] && q !== 'software') {
      this.quality = q;
      this.lastKeys = [];
      this.request(true);
    }
  }
  setPaused(yes) {
    this.suspended = !!yes;
    if (yes) this.stop();
    else this.request(true);
  }
  // The controller already filtered this pose. Submit GPU layers during
  // the same frame. Keep the CPU fallback on its own throttled schedule.
  follow(x, y, force = false) {
    if (!this.ready || (!this.worker && this.surfaces.some((s) => s.mode.includes('fallback')))) {
      this.setPose(x, y, force);
      return;
    }
    this.pose = { x, y };
    this.optical = { x, y };
    if (this.frame) this.stop();
    if (!this.visible || this.suspended || document.hidden) {
      this.dirty = true;
      return;
    }
    this.draw(this.dirty || force);
    this.dirty = false;
  }
  setPose(x, y, immediate = false) {
    this.pose = { x, y };
    if (immediate) {
      this.optical = { x, y };
      this.request(true);
    } else this.request();
  }
  request(force = false) {
    if (force) this.dirty = true;
    if (
      !this.frame &&
      this.ready &&
      this.style &&
      !this.disposed &&
      !this.suspended &&
      this.visible &&
      !document.hidden
    )
      this.frame = requestAnimationFrame((t) => this.tick(t));
  }
  stop() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastTime = 0;
  }
  tick(t) {
    this.frame = 0;
    if (this.disposed || this.suspended || !this.ready || !this.style || !this.visible || document.hidden)
      return;
    const dt = this.lastTime ? clamp(t - this.lastTime, 1, 75) : 16.7;
    this.lastTime = t;
    const lag = Math.min(24, this.style.optics.lag * 0.3),
      reduce = matchMedia('(prefers-reduced-motion: reduce)').matches,
      alpha = reduce ? 1 : 1 - Math.exp(-dt / lag);
    for (const axis of ['x', 'y']) {
      this.optical[axis] += (this.pose[axis] - this.optical[axis]) * alpha;
      if (Math.abs(this.pose[axis] - this.optical[axis]) < 0.13) this.optical[axis] = this.pose[axis];
    }
    this.draw(this.dirty);
    this.dirty = false;
    if (this.optical.x !== this.pose.x || this.optical.y !== this.pose.y) this.request();
    else this.lastTime = 0;
  }
  // Synchronous submission to the current GPU command queues; measurement
  // here is CPU submission cost, not GPU completion.
  draw(force = false) {
    if (!this.style || !this.ready || this.suspended || !this.visible || document.hidden) return;
    const start = performance.now(),
      v = viewVector(this.optical.x, this.optical.y, this.style.optics.viewClamp);
    let made = 0;
    const jobs = [];
    for (let i = 0; i < 3; i++) {
      const s = this.surfaces[i],
        size = this.sizes[i];
      if (!s || !size || size.w < 2 || size.h < 2) continue;
      if (s.exposure !== this.style.optics.exposure) {
        s.exposure = this.style.optics.exposure;
        s.canvas.style.filter = s.exposure === 1 ? 'none' : 'brightness(' + s.exposure + ')';
      }
      const muted = i > 0 && this.style[i === 1 ? 'rear' : 'front'].disabled === true;
      if (s.canvas.hidden !== muted) s.canvas.hidden = muted;
      if (muted) continue;
      const sw = s.mode.includes('fallback');
      if (
        sw &&
        !force &&
        !this.measure &&
        s.lastAt &&
        start - s.lastAt < 22 &&
        (this.optical.x !== this.pose.x || this.optical.y !== this.pose.y)
      ) {
        continue;
      }
      const cap = (
        sw
          ? this.quality === 'eco'
            ? budgets.softwareEco
            : this.quality === 'quality'
              ? budgets.softwareHigh
              : budgets.software
          : budgets[this.quality]
      )[i];
      const factor = Math.min(
        sw ? 0.86 : Math.min(devicePixelRatio || 1, 2.1),
        Math.sqrt(cap / (size.w * size.h)),
      );
      const w = Math.max(2, Math.round(size.w * factor)),
        h = Math.max(2, Math.round(size.h * factor));
      const key = [w, h, this.revision, this.optical.x.toFixed(1), this.optical.y.toFixed(1)].join(':');
      if (!force && this.lastKeys[i] === key) continue;
      this.lastKeys[i] = key;
      const mat = this.style[['field', 'rear', 'front'][i]];
      if (sw && this.worker) jobs.push({ i, args: [w, h, v, mat, this.style.rim, size.radius / size.w] });
      else
        try {
          s.render(w, h, v, mat, this.style.rim, size.radius / size.w, this.revision, this.measure);
        } catch (error) {
          if (sw) throw error;
          this.loseDevice(error.message);
          return;
        }
      s.lastAt = performance.now();
      made++;
    }
    if (this.plates)
      try {
        this.drawInk(force);
      } catch (e) {
        this.clearInk();
        this.useCssInk();
        this.inkError = String(e);
      }
    if (jobs.length) this.sendFoil({ jobs, revision: this.revision });
    else this.checkPresentation();
    if (made) {
      this.draws += made;
      this.submissions++;
      this.lastCPU = performance.now() - start;
      if (this.measure) this.cpuSamples.push(this.lastCPU);
      if (!this.lastInfo || performance.now() - this.lastInfo > 200) {
        this.lastInfo = performance.now();
        this.onFrame(this.info());
      }
    }
  }
  // Worker submission and WebGL initialization both precede the first
  // displayable image. Wait for all enabled planes and decoded artwork.
  checkPresentation() {
    if (!this.onPresented || this.disposed || this.surfaces.length !== 3) return;
    if (this.surfaces.some((s) => !s.canvas.hidden && !s.draws)) return;
    if (this.inkToken && (!this.plates || this.plates.some((p) => !p.el.parentNode.hidden && !p.presented)))
      return;
    const show = this.onPresented;
    this.onPresented = null;
    if (!this.plates && this.style?.art) {
      const images = this.slots[0].closest('.blister-card').querySelectorAll('[data-print] img');
      Promise.allSettled([...images].map((img) => img.decode())).then(show);
    } else show();
  }
  info() {
    return {
      mode: this.surfaces.map((x) => x?.mode),
      renderer: this.surfaces.find((s) => s?.gpuName)?.gpuName || 'No WebGL renderer',
      resolution: this.surfaces.map((s) => (s ? { w: s.canvas.width, h: s.canvas.height } : null)),
      textureAndBufferBytes: Math.round(
        (this.device?.textureMemory || 0) +
          (this.inkBytes || 0) +
          this.surfaces.reduce((n, s) => n + (s?.memory || 0), 0),
      ),
      draws: this.draws,
      submissions: this.submissions,
      cpuMs: this.lastCPU,
      gpuMs: this.surfaces.map((s) => s?.gpuMs ?? null),
      reasons: this.surfaces.map((s) => s?.reason || null),
      quality: this.quality,
    };
  }
  destroy() {
    this.disposed = true;
    this.onPresented = null;
    this.foilBuffers = null;
    this.worker?.terminate();
    this.latestFoil = null;
    this.stop();
    this.observer?.disconnect();
    this.intersection?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const s of this.surfaces) {
      s?.canvas.remove();
      s?.destroy();
    }
    this.surfaces = [];
    this.detachDomes();
    this.clearInk();
    this.device?.release(this);
    this.device = null;
  }
}
