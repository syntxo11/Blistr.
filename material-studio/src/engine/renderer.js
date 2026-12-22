import { packed, viewVector, clamp } from './materials.js';
import { VERT, FRAG } from './shaders.js';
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
  ).then(Object.fromEntries));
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
class GLSurface {
  constructor(canvas, imgs, pass, onLost) {
    this.canvas = canvas;
    this.pass = pass;
    this.mode = 'WebGL 2';
    this.memory = 0;
    this.gpuMs = null;
    this.draws = 0;
    this.pending = [];
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
    });
    if (!gl) throw Error('WebGL 2 unavailable');
    this.gl = gl;
    const v = compile(gl, gl.VERTEX_SHADER, VERT),
      f = compile(gl, gl.FRAGMENT_SHADER, FRAG),
      program = gl.createProgram();
    gl.attachShader(program, v);
    gl.attachShader(program, f);
    gl.linkProgram(program);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw Error(gl.getProgramInfoLog(program));
    }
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
    gl.uniform1f(this.u.uPass, pass);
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
        onLost('WebGL context lost');
      },
      { once: true },
    );
  }
  render(w, h, view, mat, rim, radius, styleKey, measure) {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      gl.viewport(0, 0, w, h);
      this.memory = this.textureMemory + w * h * 4;
    }
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    // Material uniforms update only when a material changes; view is per frame.
    if (this.lastStyle !== styleKey) {
      gl.uniform4fv(this.u['uRegion[0]'], packed(mat));
      gl.uniform4fv(this.u['uRim[0]'], packed(rim || mat));
      gl.uniform1f(this.u.uMask, mat.mask || 0);
      this.lastStyle = styleKey;
    }
    gl.uniform3fv(this.u.uView, view);
    if (this.u.uSize) gl.uniform2f(this.u.uSize, w, h);
    gl.uniform1f(this.u.uAspect, h / w);
    gl.uniform1f(this.u.uRadius, radius);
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
    this.draws++;
  }
  destroy() {
    const gl = this.gl;
    if (gl && !gl.isContextLost()) {
      for (const q of this.pending) gl.deleteQuery(q);
      for (const t of this.textures) gl.deleteTexture(t);
      gl.deleteVertexArray(this.vao);
      gl.deleteProgram(this.program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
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
    for (let i = 0; i < 3; i++) this.addSurface(i, this.forceSoftware);
    this.ready = true;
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
      if (software) throw Error('Software mode selected');
      s = new GLSurface(can, this.imgs, i, (msg) => {
        if (!this.disposed) this.fallback(i, msg);
      });
    } catch (error) {
      can.remove();
      const c = makeCanvas(slot, label);
      s = new SoftwareSurface(c, cpuAssets(this.imgs), i);
      s.reason = String(error.message);
    }
    this.surfaces[i] = s;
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
  setStyle(s) {
    this.style = s;
    this.revision++;
    this.dirty = true;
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
    const lag = this.style.optics.lag,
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
      s.render(w, h, v, mat, this.style.rim, size.radius / size.w, this.revision, this.measure);
      s.lastAt = performance.now();
      made++;
    }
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
  info() {
    return {
      mode: this.surfaces.map((x) => x?.mode),
      renderer: this.surfaces.find((s) => s?.gpuName)?.gpuName || 'No WebGL renderer',
      resolution: this.surfaces.map((s) => (s ? { w: s.canvas.width, h: s.canvas.height } : null)),
      textureAndBufferBytes: Math.round(this.surfaces.reduce((n, s) => n + (s?.memory || 0), 0)),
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
    this.stop();
    this.observer?.disconnect();
    this.intersection?.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    for (const s of this.surfaces) {
      s?.canvas.remove();
      s?.destroy();
    }
    this.surfaces = [];
  }
}
