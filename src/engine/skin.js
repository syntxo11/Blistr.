import { BlisterScene } from './blister.js';
import { PRESETS, sanitizeStyle, visibleStyle } from './materials.js';
import { all } from './vault.js';

// Keep the previous frame visible until the incoming medicine is ready.
let scene, held;
function discard(view) {
  clearTimeout(view.timeout);
  view.destroyed = true;
  view.serial++;
  view.engine?.destroy();
  view.pocketOptics?.destroy();
  view.card.classList.remove('studio-pack', 'studio-rendered', 'has-pocket-optics');
  view.lift.classList.remove('pack-pending');
  view.lift.inert = false;
}
function releaseHeld() {
  if (!held) return;
  held.lift.remove();
  held.lift.classList.remove('pack-frozen');
  discard(held);
  held = null;
}
export function dress(pack, direction = 0, onSwap = () => {}) {
  const card = pack.card,
    med = pack.med,
    id = med?.skinId;
  if (scene && scene.card === card && scene.skinId === id) {
    scene.med = med;
    if (scene.engine?.unified && scene.engine.sync()) scene.engine.follow();
    return;
  }
  const switching = direction && card && all.includes(id);
  if (scene) {
    if (switching && !held && scene.lift !== pack.lift) {
      held = scene;
      held.engine?.setPaused(true);
      held.lift.inert = true;
      held.lift.classList.add('pack-frozen');
    } else discard(scene);
    scene = null;
  }
  // A rapid swipe back may remount the cached, still painted card.
  if (held && held.card === card) {
    scene = held;
    held = null;
    scene.lift.classList.remove('pack-frozen');
    scene.lift.inert = false;
    if (!scene.engine) scene.attachSkin();
    else scene.engine.setPaused(false);
    pose(pack, true);
    return;
  }
  if (!switching) releaseHeld();
  if (!card || !all.includes(id)) return;
  const view = Object.assign(Object.create(BlisterScene.prototype), {
    controller: pack,
    card,
    lift: pack.lift,
    med,
    skinId: id,
    serial: 0,
    exploded: false,
    quality: 'balanced',
    pose: pack.pose,
    style: visibleStyle(sanitizeStyle(PRESETS[id])),
    onReady() {},
    onPack() {},
    onInfo() {},
  });
  scene = view;
  if (!held) {
    view.attachSkin();
    if (direction) pack.slide(direction);
    return;
  }
  view.lift.inert = true;
  view.lift.classList.add('pack-pending');
  pack.stage.append(held.lift);
  const reveal = () => {
    if (scene !== view || !held || pack.lift !== view.lift) return;
    clearTimeout(view.timeout);
    if (view.engine) view.engine.onPresented = null;
    releaseHeld();
    view.lift.classList.remove('pack-pending');
    view.lift.inert = false;
    onSwap();
    pack.slide(direction);
  };
  // Never leave an old medicine over the new one on an asset or driver failure.
  view.timeout = setTimeout(reveal, 1200);
  view.attachSkin().then(() => {
    if (scene !== view || !held) return;
    if (view.baseline || !view.engine?.ready) {
      reveal();
      return;
    }
    view.engine.onPresented = reveal;
    view.engine.checkPresentation();
  }, reveal);
}
export function pose(pack, force) {
  if (!scene || scene.card !== pack.card) return;
  scene.syncOptics(force);
}
