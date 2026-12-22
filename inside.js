import { BlisterScene } from './engine/blister.js';
import { PRESETS, sanitizeStyle, visibleStyle } from './engine/materials.js';

const byId = (id) => document.getElementById(id);
const switches = Object.fromEntries([...document.querySelectorAll('#layers input')].map((e) => [e.value, e]));
const samples = [...document.querySelectorAll('#swatches button')];
const angle = byId('angle');
let id = 43;
const scene = new BlisterScene(byId('stage'), {
  onPose: (_, y) => {
    angle.value = Math.round(y);
    byId('degrees').value = angle.value + '°';
  },
  onInfo: (info) => {
    byId('mode').textContent = [info.mode].flat().join(' ').includes('WebGL')
      ? 'WebGL 2'
      : 'Software preview';
  },
  onReady: apply,
});
scene.controller.canSwipe = () => false;
scene.pin(true);
function apply() {
  const material = sanitizeStyle(PRESETS[id]);
  const artwork = switches.art.checked;
  switches.metal.disabled = !artwork;
  if (!artwork) material.hidden.push('art');
  if (!switches.metal.checked) material.artLayers.metal = 0;
  if (!switches.film.checked) material.hidden.push('rear', 'front');
  scene.setStyle(visibleStyle(material));
  scene.pocketOptics?.setEnabled(switches.dome.checked);
  scene.card.classList.toggle('no-dome', !switches.dome.checked);
}
function choose(button) {
  id = Number(button.dataset.id);
  for (const sample of samples) sample.setAttribute('aria-pressed', String(sample === button));
  apply();
}
for (const button of samples) button.onclick = () => choose(button);
for (const control of Object.values(switches)) control.onchange = apply;
angle.oninput = () => scene.setPose(scene.controller.pose.x, Number(angle.value), true);
function reset() {
  for (const control of Object.values(switches)) control.checked = true;
  choose(samples[0]);
  scene.clear();
  scene.setPose(7, -12, true);
}
byId('reset').onclick = reset;
apply();
await scene.init();
scene.setPose(7, -12, true);
