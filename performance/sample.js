import { BlisterScene } from '../engine/blister.js';
import { PRESETS, visibleStyle, sanitizeStyle } from '../engine/materials.js';
import { GPU } from './gpu.js?v=return1';

export const waitFrame = () => new Promise(requestAnimationFrame);
export const skins = [23, 20, 43];
export const title = (id) => PRESETS[id].name;
export function specimen() {
  return {
    id: 'perf',
    name: 'Blistr',
    count: 12,
    layout: 3,
    packNumber: 1,
    shape: 'round',
    color: 'ivory',
    foil: 'holo',
    demo: true,
    taken: {},
    foilTears: {},
  };
}

export class Sample {
  constructor(stage, mode, skin, med, onLost) {
    const scene = (this.scene = new BlisterScene(stage, {
      specimen: med,
      onInfo: () => {},
      onFrame: () => {},
    }));
    scene.testingBlocked = true;
    this.mode = mode;
    this.skin = skin;
    this.onLost = onLost;
    const ctrl = (this.ctrl = scene.controller);
    ctrl.canSwipe = () => false;
    scene.swipe = () => {};
    ctrl.onToggle = ({ index: i }) => {
      const med = ctrl.med;
      const empty = !med.taken[i];
      if (empty) {
        med.foilTears[i] = i % 8;
        med.taken[i] = true;
      } else delete med.taken[i];
      // In C, refreshing the tear mask may synchronously request a paint.
      // Let the first animation frame show the new mask and pocket together.
      this.updatingPocket = !!this.gpu?.unified;
      try {
        ctrl.update(i, empty, true);
      } finally {
        this.updatingPocket = false;
      }
      if (!this.gpu?.unified) scene.applyObject(scene.style.object);
      scene.pocketOptics?.draw();
      this.gpu?.setPressed(i, empty);
      this.label(i);
    };
    ctrl.pockets.forEach((p, i) => this.label(i));
  }
  label(i) {
    this.ctrl.pockets[i].button.setAttribute(
      'aria-label',
      (this.scene.med.taken[i] ? 'Повернути таблетку ' : 'Натиснути на таблетку ') + (i + 1),
    );
  }
  async init() {
    const { scene, mode, skin, ctrl } = this;
    const style = visibleStyle(sanitizeStyle(PRESETS[skin]));
    const started = performance.now();
    if (mode === 'A') {
      scene.setStyle(style);
      await scene.init();
      const e = scene.engine;
      if (scene.baseline || !e.ready) throw Error('Original renderer unavailable');
      const isReady = () =>
        e.surfaces.every((s) => s.draws || s.canvas.hidden) &&
        (!style.art ||
          !e.device ||
          e.inkError ||
          (e.plates?.length === 2 && e.plates.every((p) => p.presented)));
      while (!isReady()) {
        if (this.disposed || performance.now() - started > 30000) throw Error('Original renderer timeout');
        await waitFrame();
      }
      this.gl = e.device?.gl;
      this.outputs = 3 + (e.plates?.length || 0) + 1;
      this.size = e.device
        ? [e.device.w, e.device.h]
        : [e.surfaces[0].canvas.width, e.surfaces[0].canvas.height];
      this.partial = !!(style.art && this.gl && !e.plates);
    } else {
      scene.card.classList.add('studio-pack', 'studio-rendered', 'has-pocket-optics');
      scene.setStyle(style);
      this.gpu = new GPU(scene, skin, mode === 'C', this.onLost);
      ctrl.onStudioPose = () => {
        // A scheduled motion frame reads the latest pose, including tilt.
        if (!this.updatingPocket && !this.gpu.animation) this.gpu.paint();
      };
      await this.gpu.init();
      const { gl, outputs, size } = this.gpu;
      Object.assign(this, { gl, outputs, size });
    }
    const gl = this.gl,
      ext = gl?.getExtension('WEBGL_debug_renderer_info');
    this.software = !gl;
    this.backend = gl ? 'WebGL 2' : 'CPU + CSS';
    if (ext && /software|swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)))
      this.backend = 'WebGL 2 (програмний)';
    if (this.partial) this.backend += ' + CSS';
    if (mode === 'A' && gl) {
      this.lostHandler = () => {
        if (!this.disposed) this.onLost();
      };
      gl.canvas.addEventListener('webglcontextlost', this.lostHandler);
    }
    this.scene.stage.setAttribute('aria-busy', 'false');
    await waitFrame();
    this.startMs = performance.now() - started;
  }
  pose(x, y) {
    this.ctrl.pose = { x, y };
    this.ctrl.target = { x, y };
    this.ctrl.paint(false);
  }
  get frames() {
    return this.gpu?.frames ?? this.scene.engine?.submissions ?? 0;
  }
  destroy() {
    this.disposed = true;
    if (this.lostHandler) this.gl.canvas.removeEventListener('webglcontextlost', this.lostHandler);
    this.gpu?.destroy();
    this.scene.destroy();
  }
}
