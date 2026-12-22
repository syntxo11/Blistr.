import { PRESETS, sanitizeStyle } from './materials.js';
export function shuffleStyle(previous, random = Math.random) {
  const pick = (items) => items[Math.floor(random() * items.length)];
  const range = (low, high) => +(low + random() * (high - low)).toFixed(2);
  const plates = PRESETS.filter((x) => x.art && x.art !== previous);
  const p = sanitizeStyle(pick(plates));
  const frame = sanitizeStyle(pick(PRESETS.slice(23, 34)));
  p.name = p.name.split(' · ')[0] + ' × ' + frame.name;
  p.rim = { ...frame.rim };
  p.rim.tint = pick([frame.rim.tint, p.object.wellTint, '#dfad62', p.field.tint]);
  p.object.wellTint = p.rim.tint;
  p.object.domeIridescence = range(0.25, 0.96);
  p.artDepth = range(0.76, 1);
  p.artOpacity = range(0.92, 1);
  p.front.opacity = range(0.1, 0.24);
  p.rear.opacity = range(0.12, 0.32);
  p.front.direction = range(-70, 70);
  Object.assign(p.artLayers, {
    finish: pick([0, 1, 2, 3]),
    metal: range(0.7, 1),
    pearl: range(0.4, 0.96),
    prism: range(0.33, 0.86),
    near: range(0.5, 0.95),
  });
  p.description = 'Мікс із рамкою ' + frame.name + '. Можна змінити шари або зберегти стиль.';
  return sanitizeStyle(p);
}
