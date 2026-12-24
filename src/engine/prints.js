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
function ink(parent, id, hero, motion) {
  const plate = document.createElement('div');
  plate.className = hero ? 'hero-ink' : 'sky-ink';
  parent.append(plate);
  const img = new Image();
  img.alt = '';
  plate.append(img);
  const key = id + (hero ? '-front' : '-sky');
  plate.dataset.print = key;
  plate.enableCoats = () => {
    if (plate.querySelector('.ink-coat')) return;
    if (!plate.parentNode) return;
    const urls = [0, 1, 2].map((i) => 'url(./assets/masks/' + key + '-' + i + '.png)');
    if (hero) urls[0] = 'url(' + path(id + '-metal') + ')';
    for (const [i, name] of ['metal', 'prism', 'pearl'].entries()) {
      const coat = document.createElement('div');
      coat.className = 'ink-coat ' + name;
      coat.style.maskImage = urls[i];
      coat.style.webkitMaskImage = urls[i];
      const layer = document.createElement('i');
      const key = hero && name === 'metal' ? 'gold' : name;
      if (key === 'gold')
        Object.assign(layer.style, {
          inset: 'auto',
          left: '0',
          top: '0',
          width: '490%',
          height: '340%',
          backgroundSize: '100% 100%',
        });
      motion.layers.push({ key, style: layer.style });
      moveLayer(key, layer.style, motion);
      coat.append(layer);
      plate.append(coat);
    }
  };
  img.src = path(id + (hero ? '-front' : '-sky'));
  return plate;
}
export function fragments(p) {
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
// Rasterize each original vector with its original transform once. A single
// transparent layer replaces per-node style and SVG filter work during drags.
// Until decoding succeeds the accessible fallback is the original SVG.
function prepareSparks(s) {
  const pitch = 56,
    scale = Math.min(3, Math.max(2, Math.ceil(devicePixelRatio || 1))),
    cell = pitch * scale;
  const nodes = s.sparks,
    atlas = new Image(),
    points = [];
  const glyphs = nodes
    .map((g, i) => {
      const x = i % 4 < 2 ? 7 + ((i * 47) % 54) : 28 + ((i * 107) % 259),
        y = 18 + ((i * 79) % 417);
      const col = i % 7,
        row = Math.floor(i / 7);
      points.push([col * cell, row * cell, x - 28, y - 28]);
      const symbol = g.cloneNode(true);
      symbol.setAttribute(
        'transform',
        g
          .getAttribute('transform')
          .replace(/^translate[^)]+[)]/, 'translate(' + (col * pitch + 28) + ' ' + (row * pitch + 28) + ')'),
      );
      return symbol.outerHTML;
    })
    .join('');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    7 * cell +
    '" height="' +
    4 * cell +
    '" viewBox="0 0 392 224" color="' +
    s.p.color +
    '">' +
    glyphs +
    '</svg>';
  atlas.onload = () => {
    if (!s.particles.parentNode) return;
    const canvas = document.createElement('canvas'),
      ctx = canvas.getContext('2d');
    if (!ctx) return;
    const ratio = Math.min(3, Math.max(1.5, devicePixelRatio || 1));
    canvas.width = Math.round(320 * ratio);
    canvas.height = Math.round(450 * ratio);
    ctx.setTransform(canvas.width / 320, 0, 0, canvas.height / 450, 0, 0);
    canvas.className = 'sparks';
    canvas.style.transform = s.particles.style.transform;
    s.drawSparks = (u, v) => {
      ctx.clearRect(0, 0, 320, 450);
      for (let i = 0; i < points.length; i++) {
        const [sx, sy, x, y] = points[i];
        ctx.globalAlpha = sparkOpacity(u, v, i);
        ctx.drawImage(atlas, sx, sy, cell, cell, x, y, pitch, pitch);
      }
    };
    s.drawSparks((s.motion.y || 0) / 26, -(s.motion.x || 0) / 23);
    s.particles.replaceWith(canvas);
    s.particles = canvas;
    s.sparks = [];
  };
  atlas.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const phases = Array.from({ length: 28 }, (_, i) => [i * 6.37 + i * i * 0.053, 1 + (i % 4) * 0.3]);
function sparkOpacity(u, v, i) {
  const [phase, gain] = phases[i];
  const c = 0.5 + 0.5 * Math.cos(phase + (u * 4.2 - v * 3.7) * gain),
    t = c * c * c;
  return Math.round((0.13 + 0.87 * t * t) * 100) / 100;
}
const live = new WeakMap(),
  etchings = new WeakMap();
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
    const motion = { layers: [] };
    const sky = plane('depth-sky'),
      background = ink(sky, backdrop, false, motion);
    const mid = plane('depth-mid');
    // Only the alpha silhouette casts the shadow. Its blur never changes when
    // a coating moves, so it can be retained as a separate composited layer.
    const cast = document.createElement('div'),
      cut = document.createElement('div');
    cast.className = 'print-cast';
    cut.style.maskImage = cut.style.webkitMaskImage = 'url("' + path(p.id + '-front') + '")';
    cast.append(cut);
    mid.append(cast);
    const subject = ink(mid, p.id, true, motion);
    const near = plane('depth-near');
    near.innerHTML = fragments(p);
    const sparks = [...near.querySelectorAll('g')];
    state = {
      nodes,
      p,
      sky,
      mid,
      near,
      cast,
      sparks,
      backdrop,
      motion,
      background,
      subject,
      particles: near.querySelector('svg'),
    };
    live.set(card, state);
    prepareSparks(state);
  }
  const a = style.artLayers;
  card.style.setProperty('--ink-color', p.color);
  card.dataset.finish = String(a.finish);
  card.classList.toggle('full-art', !!p.scene);
  for (const key of ['metal', 'prism', 'pearl']) card.style.setProperty('--ink-' + key, a[key]);
  for (const key of ['sky', 'mid', 'near']) {
    const value = a[key === 'mid' ? 'subject' : key];
    state[key].style.opacity = style.artOpacity * value;
    if (state[key].hidden && value) state.motion.x = null;
    state[key].hidden = !value;
  }
}
// Update only the painted leaves. Inheriting pose variables through the
// SVG particle tree used to invalidate all descendants on every tilt.
const pct = (n) => n.toFixed(3) + '%';
const translate = (x, y) => 'translate(' + pct(x) + ',' + pct(y) + ')';
function moveLayer(key, style, motion) {
  if (!motion[key]) return;
  style.transform = motion[key];
}
// CSS background positions are percentages of the excess image size.
// Match the 245% x 170% optical sweep on a 490% x 340% non-repeating ramp.
export function goldPosition(u, v) {
  return [50 + ((u * 52 - v * 24) * 1.45) / 3.9, 50 + ((v * 47 + u * 19) * 0.7) / 2.4];
}
export function tiltPrint(card, x, y, depth, geometry) {
  const etch = etchings.get(card);
  if (etch) etch.style.backgroundPosition = 50 + y * 1.35 - x * 0.72 + '% 50%';
  const s = live.get(card);
  if (!s) return;
  const u = y / 26,
    v = -x / 23,
    m = s.motion;
  const d = depth * (card.classList.contains('coupon') ? 1 : 0.64);
  const px = (geometry?.y ?? y) / 26,
    py = -(geometry?.x ?? x) / 23;
  const moved = m.px !== px || m.py !== py || m.depth !== d || m.x === null;
  if (moved) {
    m.px = px;
    m.py = py;
    m.depth = d;
    s.background.style.transform = translate(-px * 3.4 * d, -py * 2.9 * d);
    s.subject.style.transform = translate(px * 4.1 * d, py * 3.4 * d);
    s.cast.style.transform =
      s.subject.style.transform +
      ' translate(' +
      (-px * 9 * d).toFixed(3) +
      'px,' +
      ((6 - py * 8) * d).toFixed(3) +
      'px)';
    if (!s.near.hidden) s.particles.style.transform = translate(px * 6 * d, py * 5 * d);
  }
  if (m.x === x && m.y === y && !moved) return;
  m.x = x;
  m.y = y;
  const fx = (u * 0.72 + v * 0.45) * 26,
    fy = (v * 0.83 - u * 0.34) * 23;
  m.metal = translate(fx, fy);
  m.pearl = translate(fy, fx);
  m.prism = translate(-fx * 0.7, fy * 0.7) + ' rotate(' + (u * 34 + v * 21).toFixed(3) + 'deg)';
  const [gx, gy] = goldPosition(u, v);
  m.gold = translate((-gx * 3.9) / 4.9, (-gy * 2.4) / 3.4);
  if (!s.background.classList.contains('gpu-print'))
    for (const layer of m.layers) moveLayer(layer.key, layer.style, m);
  if (s.near.hidden) return;
  if (s.drawSparks) {
    s.drawSparks(u, v);
    return;
  }
  s.sparks.forEach((g, i) => {
    const opacity = sparkOpacity(u, v, i);
    if (g.lastAlpha !== opacity) {
      g.style.opacity = opacity;
      g.lastAlpha = opacity;
    }
  });
}
export function engraving(card, s) {
  let el = card.querySelector('.etch');
  if (!s.engraving || s.field.disabled) {
    el?.remove();
    etchings.delete(card);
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
  etchings.set(card, el);
  el.style.setProperty('--engrave', 'url(./assets/packs/' + s.engraving + '.svg)');
  el.style.setProperty('--dark-ink', dark);
  el.style.setProperty('--shiny-ink', light);
  el.style.opacity = s.engravingOpacity;
}
