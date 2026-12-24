import { setPrint, tiltPrint } from './prints.js';
import { MaterialEngine } from './renderer.js';
import { rgb } from './materials.js';
import { PocketOptics } from './pocket-optics.js';
const Pack = window.BlistrPack;
if (!Pack) throw Error('Current Focus geometry is missing');
const mix = (hex, to, t) => {
  const a = rgb(hex),
    b = rgb(to);
  return (
    '#' +
    a
      .map((x, i) =>
        Math.round((x + (b[i] - x) * t) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
};
function newPacks() {
  return [
    {
      id: 'study-1',
      name: 'Specimen 01',
      packNumber: 1,
      count: 12,
      layout: 3,
      shape: 'round',
      color: 'ivory',
      foil: 'holo',
      taken: {},
      foilTears: {},
    },
    {
      id: 'study-2',
      name: 'Specimen 02',
      packNumber: 1,
      count: 10,
      layout: 2,
      shape: 'oblong',
      color: 'ivory',
      foil: 'holo',
      taken: {},
      foilTears: {},
    },
    {
      id: 'study-3',
      name: 'Specimen 03',
      packNumber: 1,
      count: 8,
      layout: 2,
      shape: 'capsule',
      color: 'ivory',
      foil: 'holo',
      taken: {},
      foilTears: {},
    },
    {
      id: 'study-4',
      name: 'Specimen 04',
      packNumber: 1,
      count: 10,
      layout: 2,
      shape: 'softgel',
      color: 'ivory',
      foil: 'holo',
      taken: {},
      foilTears: {},
    },
  ];
}
class StudioPack extends Pack.PackController {
  paint(force = false) {
    super.paint(force);
    this.onStudioPose?.(this.pose.x, this.pose.y, force);
  }
}
/** Uses the actual Focus V5 packHTML, spec, fitSize, gesture state machine,
 * tear variants and pocket CSS. Only optical presentation is exchanged.
 * No real medication data nor business logic is imported. */
export class BlisterScene {
  constructor(stage, { specimen, onPose, onInfo, onFrame, onPack = () => {}, onReady = () => {} }) {
    Object.assign(this, {
      stage,
      onPose,
      onInfo,
      onFrame,
      onPack,
      onReady,
      serial: 0,
      style: null,
      engine: null,
      packs: newPacks(),
      index: 0,
      baseline: false,
      exploded: false,
      pinned: false,
      destroyed: false,
      pose: { x: 0, y: 0 },
      quality: 'balanced',
    });
    stage.dataset.scene = 'blister';
    this.inner = document.createElement('div');
    this.inner.className = 'pack-stage-modern studio-pack-stage';
    stage.replaceChildren(this.inner);
    this.resizeStage = () => {
      const cs = getComputedStyle(this.stage),
        h = this.stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom),
        w = this.stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      this.inner.style.height = Math.max(160, Math.floor(h)) + 'px';
      this.inner.style.width = Math.max(160, Math.floor(w)) + 'px';
      this.controller?.resize();
    };
    this.resizeStage();
    this.stageRO = new ResizeObserver(this.resizeStage);
    this.stageRO.observe(stage);
    this.controller = new StudioPack(this.inner, {
      onToggle: (x) => this.toggle(x.index),
      canSwipe: () => true,
      onSwipe: (dir) => this.swipe(dir),
      reduceMotion: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
      canInteract: () => !this.testingBlocked,
    });
    this.controller.onStudioPose = (x, y, force) => {
      this.syncOptics(force);
      this.onPose?.(x, y);
    };
    this.med = specimen || this.packs[0];
    this.controller.mount(this.med);
    this.card = this.controller.card;
  }
  async init(skin) {
    if (skin) {
      this.style = skin;
      await this.attachSkin();
    } else await this.attachEngine();
    return this;
  }
  syncOptics(force) {
    const {
      pose,
      card,
      opticalPose: { x, y },
    } = this.controller;
    this.pose = pose;
    this.engine?.follow(x, y, force);
    if (this.engine?.unified) return;
    this.pocketOptics?.setPose(x, y, force);
    if (this.style?.art || this.style?.engraving) tiltPrint(card, x, y, this.style.artDepth, pose);
  }
  // The controller remains the sole owner of dose changes. Only the live
  // tracker and its collection preview opt in to the single-canvas path.
  async attachSkin() {
    const serial = ++this.serial;
    const valid = () => !this.destroyed && serial === this.serial && this.card === this.controller.card;
    const fallback = () => {
      if (!valid()) return;
      this.card.dataset.renderer = 'layers';
      return this.attachEngine();
    };
    this.card.classList.add('studio-pack');
    this.card.querySelector('.pack-shell')?.style.setProperty('--edge-tint', this.style.rim.tint);
    this.applyObject(this.style.object);
    try {
      const { UnifiedRenderer } = await import('./unified.js');
      if (!valid()) return;
      const engine = new UnifiedRenderer(this, (failed) => {
        if (failed === this.engine) fallback();
      });
      this.engine = engine;
      await engine.init();
      if (!valid() || this.engine !== engine) return;
      this.card.dataset.renderer = 'C';
      this.onReady(this);
      this.onPack(this);
    } catch (error) {
      if (!valid()) return;
      this.onInfo?.({ reasons: [String(error.message)] });
      await fallback();
    }
  }
  async attachEngine() {
    const serial = ++this.serial;
    this.engine?.destroy();
    this.engine = null;
    this.pocketOptics?.destroy();
    this.card = this.controller.card;
    this.card.classList.add('studio-pack');
    this.card.classList.toggle('studio-rendered', !this.baseline);
    this.explode(this.exploded);
    this.pocketOptics = new PocketOptics(this.card, this.med.shape);
    this.card.classList.toggle('has-pocket-optics', !!this.pocketOptics.ctx);
    this.pocketOptics.setQuality(this.quality);
    this.pocketOptics.setEnabled(!this.baseline);
    const light = this.controller.opticalPose;
    this.pocketOptics.setPose(light.x, light.y, true);
    const slots = ['.foil-frame', '.foil-depth', '.foil-glaze'].map((q) => this.card.querySelector(q));
    const newEngine = new MaterialEngine({ slots, onInfo: this.onInfo, onFrame: this.onFrame });
    this.engine = newEngine;
    if (this.style) this.setStyle(this.style);
    newEngine.setQuality(this.quality);
    newEngine.setPaused(this.baseline);
    try {
      await newEngine.init();
      if (this.destroyed || serial !== this.serial) {
        newEngine.destroy();
        return;
      }
      newEngine.setQuality(this.quality);
      newEngine.setPaused(this.baseline);
      if (this.style) newEngine.setStyle(this.style);
      newEngine.attachDomes(this.pocketOptics);
      const current = this.controller.opticalPose;
      newEngine.setPose(current.x, current.y, true);
      this.onReady(this);
    } catch (e) {
      if (serial === this.serial && !this.destroyed) {
        this.baseline = true;
        this.card.classList.remove('studio-rendered');
        this.pocketOptics?.setEnabled(false);
        this.onInfo({
          mode: ['Baseline fallback'],
          renderer: String(e.message),
          resolution: [],
          textureAndBufferBytes: 0,
          draws: 0,
          reasons: [e.message],
        });
      }
    }
    this.onPack(this);
  }
  async remount(animate = false) {
    this.engine?.destroy();
    this.engine = null;
    this.pocketOptics?.destroy();
    this.pocketOptics = null;
    this.controller.mount(this.med, animate);
    this.card = this.controller.card;
    this.controller.studioPin = this.pinned;
    await this.attachEngine();
    this.onPack(this);
  }
  async swipe(direction) {
    if (this.testingBlocked) return;
    this.index = (this.index + direction + this.packs.length) % this.packs.length;
    this.med = this.packs[this.index];
    await this.remount(true);
    this.controller.slide(direction);
  }
  setPackGeometry(changes) {
    if (this.testingBlocked) return;
    Object.assign(this.med, changes);
    const { count, cols } = Pack.spec(this.med);
    this.med.count = count;
    this.med.layout = cols;
    for (const k of Object.keys(this.med.taken))
      if (Number(k) >= count) {
        delete this.med.taken[k];
        delete this.med.foilTears[k];
      }
    return this.remount();
  }
  toggle(index) {
    if (this.testingBlocked || index < 0 || index >= this.med.count) return;
    if (this.med.taken[index]) {
      delete this.med.taken[index];
    } else {
      this.med.foilTears[index] = Pack.chooseTearVariant(this.med, index);
      this.med.taken[index] = new Date().toISOString();
    }
    this.controller.update(index, !!this.med.taken[index], true);
    this.applyObject(this.style?.object);
    this.pocketOptics?.draw();
    this.onPack(this);
  }
  clear() {
    this.med.taken = {};
    this.med.foilTears = {};
    this.controller.sync();
    this.pocketOptics?.draw();
    this.onPack(this);
  }
  applyObject(o) {
    if (!o || !this.card) return;
    // Unmodified samples use Studio pigment. Respect saved medication colors.
    const med = this.med;
    if (med?.shape === 'softgel' || med?.customTint || (!med?.demo && med?.color && med.color !== 'ivory')) {
      const pigment = Pack.colors.find((c) => c.id === Pack.colorId(med.color));
      if (pigment) o = { ...o, tint: pigment.hex };
    }
    const e = this.card.style;
    e.setProperty('--studio-well', o.wellTint);
    e.setProperty('--studio-plastic', o.plastic);
    e.setProperty('--studio-roughness', o.roughness);
    e.setProperty('--studio-relief', o.relief);
    e.setProperty('--studio-pill', o.tint);
    e.setProperty('--studio-pill-light', mix(o.tint, '#ffffff', 0.58));
    e.setProperty('--studio-pill-mid', mix(o.tint, '#ffffff', 0.22));
    e.setProperty('--studio-pill-shadow', mix(o.tint, '#34443d', 0.3));
    e.setProperty('--studio-pill-dark', mix(o.tint, '#34443d', 0.48));
    e.setProperty('--studio-tear', o.tear);
    e.setProperty('--studio-tear-shine', o.tearShine);
    e.setProperty('--studio-print', o.print);
    e.setProperty('--studio-rear-z', o.rearZ + 'px');
    e.setProperty('--studio-front-z', o.frontZ + 'px');
    this.pocketOptics?.setMaterial(o);
    // Preserve eight original asymmetric tear geometries. Retint their four
    // facet materials independently; the Focus moving tear reflection remains.
    const defs = this.card.querySelector('.foil-material-defs');
    if (defs)
      for (const [i, stop] of Array.from(defs.querySelectorAll('linearGradient stop')).entries()) {
        if (!stop.dataset.original) stop.dataset.original = stop.getAttribute('stop-color');
        stop.setAttribute(
          'stop-color',
          this.baseline
            ? stop.dataset.original
            : mix(stop.dataset.original, o.tear, i % 4 === 1 ? 0.29 : 0.54),
        );
      }
  }
  setStyle(s) {
    this.style = s;
    this.card.querySelector('.pack-shell')?.style.setProperty('--edge-tint', s.rim.tint);
    setPrint(this.card, s);
    const { x, y } = this.controller.opticalPose;
    tiltPrint(this.card, x, y, s.artDepth, this.controller.pose);
    this.applyObject(s.object);
    this.engine?.setStyle(s);
  }
  setQuality(q) {
    this.quality = q;
    this.engine?.setQuality(q);
    this.pocketOptics?.setQuality(q);
  }
  setPose(x, y, instant = false) {
    if (instant) {
      if (this.controller.frame) cancelAnimationFrame(this.controller.frame);
      this.controller.frame = this.controller.lastTime = 0;
      this.controller.pose = { x, y };
      this.controller.target = { x, y };
      this.controller.paint(true);
    } else this.controller.targetPose(x, y);
  }
  applyPose(x, y, immediate = false) {
    this.setPose(x, y, immediate);
  }
  pin(on) {
    this.pinned = on;
    this.controller.studioPin = on;
  }
  explode(on) {
    this.exploded = on;
    this.card?.classList.toggle('exploded-pack', on);
  }
  setBaseline(on) {
    this.baseline = on;
    this.card?.classList.toggle('studio-rendered', !on);
    this.engine?.setPaused(on);
    this.pocketOptics?.setEnabled(!on);
    this.applyObject(this.style?.object);
    this.controller.paint(true);
    this.onPack(this);
  }
  setOriginalFoil(foil) {
    if (!['silver', 'pearl', 'holo'].includes(foil)) return;
    this.med.foil = foil;
    return this.remount();
  }
  destroy() {
    this.destroyed = true;
    this.serial++;
    this.engine?.destroy();
    this.pocketOptics?.destroy();
    this.controller.destroy();
    this.stageRO?.disconnect();
    this.inner.remove();
  }
}
