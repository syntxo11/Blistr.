export const prints = [
  { id: 'waveform', name: 'Waveform', color: '#94ffff', motif: 'ice' },
  { id: 'porto', name: 'Porto', color: '#ffc36c', motif: 'tide' },
  { id: 'aphelion', name: 'Aphelion', color: '#b8a6ff', motif: 'ice' },
  { id: 'ginkgo', name: 'Ginkgo', color: '#ffd279', motif: 'leaf' },
  { id: 'surge', name: 'Surge', color: '#ffad58', motif: 'tide' },
  { id: 'aurora', name: 'Aurora · Полярне сяйво', color: '#83eeff', motif: 'ice' },
  { id: 'bloom', name: 'Bloom · Півонії', color: '#ffb091', motif: 'petal' },
  { id: 'hinode', name: 'Hinode', color: '#ffbd69', motif: 'ember' },
  { id: 'amalfi', name: 'Amalfi', color: '#ffd475', motif: 'tide' },
  { id: 'neon', name: 'Afterhours', color: '#68eaff', motif: 'ice' },
  { id: 'hana', name: 'Hanami', color: '#ffa4bd', motif: 'petal' },
  { id: 'eclipse', name: 'Umbra', color: '#ff9258', motif: 'ember' },
];
export const artDefaults = {
  sky: 1,
  subject: 1,
  near: 0.88,
  metal: 0.94,
  prism: 0.76,
  pearl: 0.62,
  caption: true,
  finish: 0,
};
const clamp = (x) => Math.min(1, Math.max(0, x));
const path = (id) => './assets/art/' + id + '.webp';
const maskCache = new Map();
// Separations are derived from the exact printed pixels, never the pose.
// Gold follows warm ink, pearl follows light neutral ink and diffraction
// follows chromatic pigments. Preserve dark outlines and transparent holes.
export function separate(r, g, b, a) {
  const hi = Math.max(r, g, b),
    lo = Math.min(r, g, b),
    c = hi - lo;
  const gold = clamp((r - b - 0.11) * 4) * clamp((g - b - 0.05) * 6) * clamp((g - 0.25) * 3);
  const pearl = clamp((lo - 0.41) * 2.1) * clamp(1 - c * 2.7);
  const pigment = clamp(c * 2.2) * clamp((hi - 0.22) * 2.1) * (1 - gold);
  return [a * gold, a * pigment, a * pearl];
}
function maps(img) {
  if (maskCache.has(img.src)) return maskCache.get(img.src);
  const c = document.createElement('canvas'),
    w = (c.width = 480),
    h = (c.height = Math.round((w * img.naturalHeight) / img.naturalWidth));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const src = ctx.getImageData(0, 0, w, h).data;
  const planes = [0, 1, 2].map(() => ctx.createImageData(w, h));
  for (let k = 0; k < src.length; k += 4) {
    const m = separate(src[k] / 255, src[k + 1] / 255, src[k + 2] / 255, src[k + 3]);
    for (let i = 0; i < 3; i++) planes[i].data[k + 3] = m[i];
  }
  const urls = planes.map((plane) => {
    ctx.putImageData(plane, 0, 0);
    return 'url(' + c.toDataURL() + ')';
  });
  if (maskCache.size >= 6) maskCache.delete(maskCache.keys().next().value);
  maskCache.set(img.src, urls);
  return urls;
}
function ink(parent, id, hero) {
  const plate = document.createElement('div');
  plate.className = hero ? 'hero-ink' : 'sky-ink';
  parent.append(plate);
  const img = new Image();
  img.alt = '';
  plate.append(img);
  img.onload = () => {
    if (!parent.isConnected) return;
    const urls = maps(img).slice();
    if (hero) urls[0] = 'url(' + path(id + '-metal') + ')';
    for (const [i, name] of ['metal', 'prism', 'pearl'].entries()) {
      const coat = document.createElement('div');
      coat.className = 'ink-coat ' + name;
      coat.style.maskImage = urls[i];
      coat.style.webkitMaskImage = urls[i];
      coat.append(document.createElement('i'));
      plate.append(coat);
    }
  };
  img.src = path(id + (hero ? '-front' : '-sky'));
  return plate;
}
function fragments(p) {
  const shape = {
    leaf: '<path fill="#e69f30" stroke="#ffe096" d="M0 10Q-16 -2 -12 -7Q-8 -14 -3 -12L-1 -5L0 -12Q10 -14 12 -6Q5 1 0 10Z"/>',
    ice: '<path d="M-5 0L1 -15L6 0L-1 13Z" fill="currentColor"/><path d="M1 -15L6 0L-1 13Z" fill="#466ecb"/><path d="M-5 0L1 -15L0 1Z" fill="white"/>',
    petal:
      '<path d="M0 10Q-16 0 -3 -12L1 -9L5 -12Q13 1 0 10" fill="#ffb3af" stroke="#ffe0bd"/><path d="M0 9L5 -10Q11 2 0 9" fill="#cf526a"/>',
    ember:
      '<path d="M0 10Q-12 5 4 -20Q1 -7 6 -4Q10 5 0 10" fill="#ff732a"/><path d="M0 9Q-6 2 3 -8Q3 -1 5 2Z" fill="#fff3a7"/>',
    tide: '<circle r="8" fill="#8feaff" fill-opacity=".29" stroke="#c1fff4"/><path d="M-5 0Q-5 -5 0 -5" fill="none" stroke="white" stroke-width="2"/>',
  }[p.motif];
  let html = '';
  for (let i = 0; i < 28; i++) {
    const x = i % 4 < 2 ? 7 + ((i * 47) % 54) : 28 + ((i * 107) % 259),
      y = 18 + ((i * 79) % 417);
    html +=
      '<g transform="translate(' +
      x +
      ' ' +
      y +
      ') rotate(' +
      (((i * 109) % 110) - 55) +
      ') scale(' +
      (0.21 + ((i * 13) % 12) / 14) +
      ')">' +
      (i % 3 === 0 ? shape : '<path fill="white" d="M0 -16L2 -2L11 0L2 2L0 16L-2 2L-11 0L-2 -2Z"/>') +
      '</g>';
  }
  return '<svg viewBox="0 0 320 450" preserveAspectRatio="none">' + html + '</svg>';
}
const live = new WeakMap();
export function setPrint(card, style) {
  engraving(card, style);
  const p = prints.find((x) => x.id === style.art);
  let state = live.get(card);
  card.classList.toggle('illustrated', !!p);
  const backdrop = style.backdrop || p?.id;
  if (state && (state.p !== p || state.backdrop !== backdrop)) {
    state.nodes.forEach((el) => el.remove());
    live.delete(card);
    state = null;
  }
  if (!p) {
    card.classList.remove('full-art');
    return;
  }
  if (!state) {
    const nodes = [];
    const plane = (name) => {
      const el = document.createElement('div');
      el.className = 'print-plane ' + name;
      el.setAttribute('aria-hidden', 'true');
      card.append(el);
      nodes.push(el);
      return el;
    };
    const sky = plane('depth-sky');
    ink(sky, backdrop, false);
    const mid = plane('depth-mid');
    ink(mid, p.id, true);
    const near = plane('depth-near');
    near.innerHTML = fragments(p);
    const sparks = [...near.querySelectorAll('g')];
    state = { nodes, p, sky, mid, near, sparks, backdrop };
    live.set(card, state);
  }
  const a = style.artLayers;
  card.style.setProperty('--ink-color', p.color);
  card.dataset.finish = String(a.finish);
  card.classList.toggle('full-art', !!p.scene);
  for (const key of ['metal', 'prism', 'pearl']) card.style.setProperty('--ink-' + key, a[key]);
  for (const key of ['sky', 'mid', 'near']) {
    const value = a[key === 'mid' ? 'subject' : key];
    state[key].style.opacity = style.artOpacity * value;
    state[key].hidden = !value;
  }
}
// CSS background positions are percentages of the excess image size.
// Match the 245% x 170% optical sweep on a 490% x 340% non-repeating ramp.
export function goldPosition(u, v) {
  return [50 + ((u * 52 - v * 24) * 1.45) / 3.9, 50 + ((v * 47 + u * 19) * 0.7) / 2.4];
}
export function tiltPrint(card, x, y, depth) {
  card.style.setProperty('--shine', 50 + y * 1.35 - x * 0.72 + '%');
  const s = live.get(card);
  if (!s) return;
  const u = y / 26,
    v = -x / 23;
  const d = depth * (card.classList.contains('coupon') ? 1 : 0.64);
  const style = card.style;
  const prop = (k, val, unit = '%') => style.setProperty('--' + k, val.toFixed(3) + unit);
  prop('far-x', -u * 3.4 * d);
  prop('far-y', -v * 2.9 * d);
  prop('hero-x', u * 4.1 * d);
  prop('hero-y', v * 3.4 * d);
  const [gx, gy] = goldPosition(u, v);
  prop('gold-x', gx);
  prop('gold-y', gy);
  s.sparks.forEach((g, i) => {
    const phase = i * 6.37 + i * i * 0.053 + (u * 4.2 - v * 3.7) * (1 + (i % 4) * 0.3);
    g.style.opacity = (0.13 + 0.87 * Math.pow(0.5 + 0.5 * Math.cos(phase), 6)).toFixed(2);
  });
  prop('near-x', u * 6 * d);
  prop('near-y', v * 5 * d);
  prop('foil-x', (u * 0.72 + v * 0.45) * 26);
  prop('foil-y', (v * 0.83 - u * 0.34) * 23);
  prop('ink-angle', u * 34 + v * 21, 'deg');
  prop('cast-x', -u * 9 * d, 'px');
  prop('cast-y', (6 - v * 8) * d, 'px');
}
export function engraving(card, s) {
  let el = card.querySelector('.etch');
  if (!s.engraving || s.field.disabled) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.className = 'etch';
    card.append(el);
  }
  const [dark, light] = [
    ['#606b74', '#bfd8bf'],
    ['#9bafa3', '#fff'],
    ['#c78231', '#fff1ac'],
    ['#17376e', '#548cd2'],
    ['#a0a9ef', '#fff'],
    ['#62cfc7', '#f2ffe1'],
  ][s.engraving - 1] ?? [s.rim.tint, '#fff'];
  el.style.setProperty('--engrave', 'url(./assets/packs/' + s.engraving + '.svg)');
  el.style.setProperty('--dark-ink', dark);
  el.style.setProperty('--shiny-ink', light);
  el.style.opacity = s.engravingOpacity;
}
