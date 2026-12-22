import { all as activeSkins } from './collection/vault.js';
import { createLab } from './engine/pill-lab.js';
import { shuffleStyle } from './engine/shuffle.js';
import { prints } from './engine/prints.js';
import { PRESETS } from './collection/materials.js';
import {
  LAYERS,
  tiers,
  firstTier,
  firstCharacter,
  firstSkin,
  designs,
  stack,
  visibleStyle,
  MODE_NAMES,
  PATTERNS,
  sanitizeStyle,
  clone,
  VERSION,
  numericLimits,
} from './engine/materials.js';
import { ReferenceScene } from './engine/reference.js';
import { BlisterScene } from './engine/blister.js';
import { testGestures } from './engine/gesture-qa.js';
const $ = (id) => document.getElementById(id),
  qs = (q, el = document) => el.querySelector(q);
const qsa = (q, el = document) => Array.from(el.querySelectorAll(q));
const STORAGE = 'blistr-material-studio.styles.v1';
const regions = LAYERS.map((x) => x.id);
let scene = null,
  sceneMode = 'reference',
  style = sanitizeStyle(PRESETS[0]),
  presetIndex = 0,
  selectedLayer = 'field',
  custom = false,
  ready = false;
let sceneSerial = 0,
  bench = null,
  lastBenchmark = null,
  backgroundDark = false,
  poseState = { x: 0, y: 0 },
  pinned = false,
  exploded = false,
  motion = false,
  motionOrigin = null;
let undoList = [];
function page(id) {
  qsa('.page').forEach((el) => (el.hidden = el.id !== id));
  qsa('[data-tab]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tab === id)));
  qs('.inspector').scrollTop = 0;
}
qsa('[data-tab]').forEach((b) => (b.onclick = () => page(b.dataset.tab)));
$('edit').onclick = () => page('layers');
const moveAngles = () => {
  (matchMedia('(max-width:760px)').matches ? qs('.pose-tools') : $('quick-angles')).prepend(qs('.angle-row'));
};
moveAngles();
matchMedia('(max-width:760px)').addEventListener('change', moveAngles);
function clearSelection() {
  undoList = [];
  selectedLayer = 'field';
  $('isolate').value = 'all';
}
function newOption(label, value) {
  const o = document.createElement('option');
  o.textContent = label;
  o.value = value;
  return o;
}
function setText(id, t) {
  $(id).textContent = String(t);
}
$('art-edit').onclick = () => {
  page('layers');
  if (style.removed.includes('art')) restoreLayer('art');
  qs(
    '#layer-tabs .layer-row:nth-child(' +
      (stack.filter((id) => !style.removed.includes(id)).indexOf('art') + 1) +
      ') .layer-tab',
  )?.click();
};
function choosePreset(i) {
  if (!PRESETS[i]) return;
  clearSelection();
  style = sanitizeStyle(PRESETS[i]);
  presetIndex = i;
  custom = false;
  renderPreset();
  renderControls();
  applyStyle();
}
function renderPreset() {
  $('art-edit').hidden = !style.art;
  $('preset').value = String(custom ? -1 : presetIndex);
  qsa('.swatch').forEach((el, i) =>
    el.setAttribute('aria-pressed', String(!custom && +el.dataset.index === presetIndex)),
  );
  $('style-name').value = style.name;
  setText('material-title', style.name);
  setText('material-description', style.description || 'Власна комбінація матеріалів');
}
function initPreset() {
  $('preset').replaceChildren(
    ...activeSkins.map((i) => newOption(PRESETS[i].name, String(i))),
    newOption('Custom / змінений', '-1'),
  );
  $('preset').addEventListener('change', () => {
    const n = Number($('preset').value);
    if (n >= 0) choosePreset(n);
  });
  const short = [
    'Spectral',
    'Direction',
    'Satin',
    'Pearl',
    'Facets',
    'Crossed',
    'Cellular',
    'Graphite',
    'Neutral',
    'Border',
    'Interior',
    'Foreground',
    'Surge',
    'Aurora',
    'Bloom',
    ...tiers,
    'Hinode',
    'Amalfi',
    'Afterhours',
    ...designs.map((d) => d[0]),
    'Hanami',
    'Umbra',
    ...PRESETS.slice(36).map((s) => s.name),
  ];
  const groups = [
    ['Blistr Originals', firstSkin, firstSkin + designs.length],
    ['Арт колекції', 40, 44],
    ['Бонусні скіни', 36, 40],
    ['Сад і космос', 34, 36],
    ['Міста й пейзажі', firstCharacter, firstSkin],
    ['Рідкість', firstTier, firstCharacter],
    ['Ілюстрації', 12, 15],
    ['Матеріали', 0, 9],
    ['Daniel Ilett · адаптації', 9, 12],
  ];
  for (const [name, start, end] of groups) {
    if (!activeSkins.some((i) => i >= start && i < end)) continue;
    const fold = document.createElement('details');
    fold.open = start >= 12;
    fold.className = 'subdetails';
    const summary = document.createElement('summary');
    summary.textContent = name;
    const grid = document.createElement('div');
    grid.className = 'presets-grid';
    fold.append(summary, grid);
    $('preset-grid').append(fold);
    for (let i = start; i < end; i++) {
      if (!activeSkins.includes(i)) continue;
      const p = PRESETS[i],
        b = document.createElement('button');
      b.className = i >= firstCharacter && i < firstSkin ? 'swatch hero-sample' : 'swatch';
      b.dataset.index = i;
      b.title = p.name;
      b.setAttribute('aria-label', p.name);
      const img = new Image();
      img.alt = '';
      img.src =
        './assets/' + (p.art ? 'art/' + p.art : 'samples/' + ([23, 20, 27, 25][i - 36] ?? i)) + '.webp';
      const label = document.createElement('span');
      label.textContent = short[i];
      b.append(img, label);
      b.onclick = () => choosePreset(i);
      grid.append(b);
    }
  }
  renderPreset();
}
const labels = { ...Object.fromEntries(LAYERS.map((l) => [l.id, l.name])), art: 'Ілюстрація' };
const icons = {
  eye: '<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  off: '<path d="M3 3L21 21M2 12Q12 -3 22 12Q12 27 2 12Z"/>',
  trash: '<path d="M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17"/>',
};
function tool(icon, title, fn) {
  const b = document.createElement('button');
  b.className = 'tool';
  b.title = title;
  b.setAttribute('aria-label', title);
  b.onclick = fn;
  b.innerHTML =
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' +
    icons[icon] +
    '</svg>';
  return b;
}
function toggleLayer(id) {
  style.hidden = style.hidden.includes(id) ? style.hidden.filter((x) => x !== id) : [...style.hidden, id];
  $('isolate').value = 'all';
  markChanged();
  renderControls();
}
function removeLayer(id) {
  undoList.push({ id, hidden: style.hidden.includes(id) });
  style.removed.push(id);
  style.hidden = style.hidden.filter((x) => x !== id);
  $('isolate').value = 'all';
  markChanged();
  renderControls();
}
function restoreLayer(id, hidden = false) {
  undoList = undoList.filter((u) => u.id !== id);
  style.removed = style.removed.filter((x) => x !== id);
  if (hidden) style.hidden.push(id);
  selectedLayer = id;
  $('isolate').value = 'all';
  markChanged();
  renderControls();
}
$('undo').onclick = () => {
  const last = undoList.at(-1);
  if (last) restoreLayer(last.id, last.hidden);
};
function updateTabs() {
  const el = $('layer-tabs'),
    available = stack.filter((id) => !style.removed.includes(id));
  if (!available.includes(selectedLayer)) selectedLayer = available[0];
  const solo = $('isolate').value;
  $('isolate').replaceChildren(
    newOption('Усі видимі шари', 'all'),
    ...available
      .filter((id) => !style.hidden.includes(id))
      .map((id) => newOption('Лише · ' + labels[id], id)),
  );
  if (available.includes(solo) && !style.hidden.includes(solo)) $('isolate').value = solo;
  el.replaceChildren();
  for (const id of available) {
    const row = document.createElement('div'),
      b = document.createElement('button'),
      hidden = style.hidden.includes(id);
    row.className = 'layer-row';
    b.className = 'layer-tab';
    b.setAttribute('aria-pressed', String(id === selectedLayer));
    const d = document.createElement('i');
    d.className = 'dot';
    d.style.setProperty('--tile', id === 'art' ? '#998576' : style[id].tint);
    if (id === 'art' && style.art)
      d.style.background = 'center / cover url(./assets/art/' + style.art + '.webp)';
    b.append(d, document.createTextNode(labels[id]));
    b.onclick = () => {
      selectedLayer = id;
      if ($('isolate').value !== 'all') {
        $('isolate').value = hidden ? 'all' : id;
        applyStyle();
      }
      renderControls();
      if (id === 'art' || matchMedia('(max-width:760px)').matches) {
        const pane = qs('.inspector');
        pane.scrollTop +=
          $('layer-description').getBoundingClientRect().top - pane.getBoundingClientRect().top - 54;
      }
    };
    row.append(
      b,
      tool(hidden ? 'off' : 'eye', (hidden ? 'Показати ' : 'Приховати ') + labels[id], () => toggleLayer(id)),
      tool('trash', 'Видалити ' + labels[id], () => removeLayer(id)),
    );
    row.classList.toggle('muted-row', hidden);
    el.append(row);
  }
  $('undo').disabled = !undoList.length;
  $('restore').replaceChildren(
    ...style.removed.map((id) => {
      const b = document.createElement('button');
      b.className = 'subtle';
      b.textContent = '+ ' + labels[id];
      b.onclick = () => restoreLayer(id);
      return b;
    }),
  );
  setText(
    'layer-description',
    selectedLayer
      ? labels[selectedLayer] + (style.hidden.includes(selectedLayer) ? ' · приховано' : '')
      : 'Додай шар кнопкою «+»',
  );
}
const format = (v, type) =>
  type === 'percent'
    ? Math.round(v * 100) + '%'
    : type === 'deg'
      ? Math.round(v) + '°'
      : type === 'nm'
        ? Math.round(v) + ' nm'
        : type === 'ms'
          ? Math.round(v) + ' ms'
          : type === 'px'
            ? v.toFixed(1) + ' px'
            : type === 'depth'
              ? Math.round(v * 100) + '% W'
              : v.toFixed(2);
function markChanged() {
  if (!custom) {
    custom = true;
    $('preset').value = '-1';
    qsa('.swatch').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  }
  applyStyle();
}
function selectControl(name, values, current, change) {
  const l = document.createElement('label');
  l.className = 'stacked';
  const sp = document.createElement('span');
  sp.textContent = name;
  const s = document.createElement('select');
  s.setAttribute('aria-label', name);
  s.replaceChildren(...values.map((v, i) => newOption(v, i)));
  s.value = String(current);
  s.onchange = () => change(Number(s.value));
  l.append(sp, s);
  return l;
}
function colorControl(name, cur, change) {
  const l = document.createElement('label');
  l.className = 'color-line';
  const a = document.createElement('span');
  a.textContent = name;
  const right = document.createElement('span'),
    code = document.createElement('code');
  code.textContent = cur.toUpperCase();
  const inp = document.createElement('input');
  inp.type = 'color';
  inp.value = cur;
  inp.setAttribute('aria-label', name);
  inp.oninput = () => {
    code.textContent = inp.value.toUpperCase();
    change(inp.value);
  };
  right.append(code, inp);
  l.append(a, right);
  return l;
}
function rangeControl(name, key, cur, [min, max], step, type, change) {
  const l = document.createElement('label');
  l.className = 'property';
  l.dataset.prop = key;
  const a = document.createElement('span');
  a.className = 'range-label';
  const t = document.createElement('span');
  t.textContent = name;
  const out = document.createElement('output');
  out.textContent = format(cur, type);
  a.append(t, out);
  const input = document.createElement('input');
  input.type = 'range';
  input.min = min;
  input.max = max;
  input.step = step;
  input.value = cur;
  input.setAttribute('aria-label', name);
  input.oninput = () => {
    const v = Number(input.value);
    out.textContent = format(v, type);
    change(v);
  };
  l.append(a, input);
  return l;
}
function group(title, ...controls) {
  const el = document.createElement('div');
  el.className = 'property-group';
  if (title) {
    const h = document.createElement('div');
    h.className = 'property-title';
    h.textContent = title;
    el.append(h);
  }
  el.append(...controls);
  return el;
}
const rangeMeta = [
  ['Інтенсивність', 'intensity', 0.01, 'percent'],
  ['Шорсткість', 'roughness', 0.01, 'percent'],
  ['Металевість', 'metallic', 0.01, 'percent'],
  ['Контраст', 'contrast', 0.01, 'number'],
  ['Частота візерунка', 'density', 0.05, 'number'],
  ['Напрямок', 'direction', 1, 'deg'],
  ['Віртуальна глибина', 'depth', 0.005, 'depth'],
  ['Масштаб текстури', 'scale', 0.05, 'number'],
  ['Зсув спектра', 'hue', 0.01, 'percent'],
  ['Насиченість спектра', 'saturation', 0.01, 'percent'],
  ['Рух спектра', 'scroll', 0.1, 'number'],
  ['Товщина плівки', 'thickness', 5, 'nm'],
  ['Мікрорельєф', 'grain', 0.01, 'percent'],
  ['Вибіркові іскри', 'sparkles', 0.01, 'percent'],
  ['Маска при фронті', 'oblique', 0.01, 'percent'],
  ['Прозорість', 'opacity', 0.01, 'percent'],
];
function renderPrint() {
  const choice = selectControl(
    'Малюнок',
    ['Без ілюстрації', ...prints.map((p) => p.name)],
    prints.findIndex((p) => p.id === style.art) + 1,
    (i) => {
      style.art = prints[i - 1]?.id ?? '';
      $('art-edit').hidden = !style.art;
      markChanged();
      renderControls();
    },
  );
  const sliders = style.art
    ? [
        ['Видимість малюнка', 'artOpacity'],
        ['Паралакс', 'artDepth'],
      ].map(([label, key]) =>
        rangeControl(label, key, style[key], [0, 1], 0.01, 'percent', (v) => {
          style[key] = v;
          markChanged();
        }),
      )
    : [];
  const box = $('print-controls');
  box.replaceChildren(group('', choice, ...sliders));
  if (!style.art) return;
  const a = style.artLayers;
  const change = (key) => (value) => {
    a[key] = value;
    markChanged();
  };
  const slider = ([name, key]) => rangeControl(name, key, a[key], [0, 1], 0.01, 'percent', change(key));
  const planes = [
    ['Фон', 'sky'],
    ['Передній план', 'subject'],
    ['Частинки', 'near'],
  ].map(slider);
  planes.unshift(
    selectControl(
      'Фон ілюстрації',
      ['Оригінальний', ...prints.map((p) => p.name)],
      prints.findIndex((p) => p.id === style.backdrop) + 1,
      (i) => {
        style.backdrop = prints[i - 1]?.id || '';
        markChanged();
      },
    ),
  );
  box.append(
    group('Плани ілюстрації', ...planes),
    group(
      'Локальні покриття',
      selectControl(
        'Перелив кольорових ділянок',
        ['Спектр', 'Бурштин', 'Лід', 'Блискітки'],
        a.finish,
        change('finish'),
      ),
      ...[
        ['Золоте тиснення', 'metal'],
        ['Кольоровий перелив', 'prism'],
        ['Перламутр', 'pearl'],
      ].map(slider),
    ),
  );
}
function renderControls() {
  updateTabs();
  renderPrint();
  renderObjectControls();
  renderOpticControls();
  $('print-controls').hidden = selectedLayer !== 'art';
  $('region-controls').hidden = !regions.includes(selectedLayer);
  if ($('region-controls').hidden) return;
  const r = style[selectedLayer];
  const target = $('region-controls');
  const get = (key) => (v) => {
    style[selectedLayer][key] = v;
    markChanged();
  };
  const m = selectControl('Оптична модель', MODE_NAMES, r.kind, (v) => {
    get('kind')(v);
    updateRangeVisibility();
  });
  const pattern = selectControl('Фазова карта / маска', PATTERNS, r.pattern, get('pattern'));
  const tint = colorControl('Базовий тон', r.tint, (v) => {
    get('tint')(v);
    qs('.layer-tab[aria-pressed=true] .dot').style.setProperty('--tile', v);
  });
  const ranges = rangeMeta.map(([name, key, step, type]) =>
    rangeControl(name, key, r[key], numericLimits[key], step, type, get(key)),
  );
  const filmMask =
    selectedLayer === 'rear' || selectedLayer === 'front'
      ? selectControl(
          'Форма оптичної плівки',
          ['Повна площина', 'Дві вигнуті плівки', 'Осередки', 'Периметр'],
          r.mask ?? 0,
          get('mask'),
        )
      : null;
  const extra = document.createElement('details');
  extra.className = 'subdetails';
  extra.innerHTML = '<summary>Спектр і мікрорельєф</summary>';
  extra.append(group('', ...ranges.slice(6, -1)));
  const lines =
    selectedLayer === 'field'
      ? [
          selectControl(
            'Гравіювання',
            ['Вимкнено', ...designs.map((d) => d[0]), 'Hanami', 'Umbra'],
            style.engraving,
            (v) => {
              style.engraving = v;
              markChanged();
              renderControls();
            },
          ),
          ...(style.engraving
            ? [
                rangeControl(
                  'Видимість гравіювання',
                  'engravingOpacity',
                  style.engravingOpacity,
                  [0, 1],
                  0.01,
                  'percent',
                  (v) => {
                    style.engravingOpacity = v;
                    markChanged();
                  },
                ),
              ]
            : []),
        ]
      : [];
  target.replaceChildren(
    group('', m, tint, ...lines, ranges[0], ranges.at(-1), pattern, ...(filmMask ? [filmMask] : [])),
    group('Відбиття', ...ranges.slice(1, 6)),
    extra,
  );
  updateRangeVisibility();
}
function updateRangeVisibility() {
  const kind = style[selectedLayer].kind;
  const show = {
    scroll: kind === 4,
    density: kind !== 0 && kind !== 2,
    hue: kind !== 0,
    saturation: kind !== 0,
    thickness: kind === 2,
    sparkles: kind !== 0,
    opacity: selectedLayer === 'rear' || selectedLayer === 'front',
    oblique: kind !== 0,
    depth: true,
    scale: true,
    metallic: true,
    grain: true,
    contrast: true,
    direction: true,
    roughness: true,
    intensity: true,
  };
  qsa('.property', $('region-controls')).forEach((l) => (l.hidden = show[l.dataset.prop] === false));
}
function renderObjectControls() {
  const o = style.object,
    change = (key) => (v) => {
      style.object[key] = v;
      markChanged();
    };
  const ref = sceneMode === 'reference';
  const cardArt = ref && !!style.art;
  qs('#object-details summary').textContent = ref
    ? cardArt
      ? 'Глибина оптичних плівок'
      : 'Об’єкт і глибина'
    : 'Куполи, таблетки й друк';
  const keys = cardArt ? [] : ref ? ['tint', 'print'] : ['tint', 'wellTint', 'tear', 'print'];
  const names = {
    tint: ref ? 'Тон переднього предмета' : 'Колір таблетки',
    wellTint: 'Тон прозорого гнізда',
    tear: 'Тон розірваної фольги',
    print: 'Друк / маркування',
  };
  const ctrls = keys.map((key) => colorControl(names[key], o[key], change(key)));
  const metas = [
    ['Прозорий пластик', 'plastic', [0, 1], 0.01, 'percent'],
    ['Відблиск на куполах', 'domeGloss', [0, 1], 0.01, 'percent'],
    ['Переливання країв куполів', 'domeIridescence', [0, 1], 0.01, 'percent'],
    ['Шорсткість предмета', 'roughness', [0, 1], 0.01, 'percent'],
    ['Рельєф предмета', 'relief', [0.65, 1.2], 0.01, 'number'],
    ['Блиск розриву', 'tearShine', [0, 1], 0.01, 'percent'],
    ['Глибинна площина Z', 'rearZ', [1.5, 5], 0.1, 'px'],
    ['Верхня площина Z', 'frontZ', [8, 16], 0.1, 'px'],
  ];
  const ranges = metas
    .filter((x) =>
      cardArt
        ? ['rearZ', 'frontZ'].includes(x[1])
        : !ref || ['roughness', 'relief', 'rearZ', 'frontZ'].includes(x[1]),
    )
    .map(([n, k, l, s, f]) => rangeControl(n, k, o[k], l, s, f, change(k)));
  $('object-controls').replaceChildren(...ctrls, ...ranges);
}
function renderOpticControls() {
  const o = style.optics,
    change = (key) => (v) => {
      style.optics[key] = v;
      markChanged();
    };
  $('exposure').replaceChildren(
    rangeControl(
      'Яскравість фольги й плівок',
      'exposure',
      o.exposure,
      [0.45, 1.1],
      0.01,
      'percent',
      change('exposure'),
    ),
  );
  $('optic-controls').replaceChildren(
    rangeControl('Обмеження кута оптики', 'viewClamp', o.viewClamp, [12, 34], 1, 'deg', change('viewClamp')),
    rangeControl('Інерція світлових шарів', 'lag', o.lag, [20, 190], 5, 'ms', change('lag')),
  );
}
function effectiveStyle() {
  return visibleStyle(style, $('isolate').value);
}
function applyStyle() {
  const s = effectiveStyle();
  scene?.setStyle(s);
  if (scene?.card) {
    scene.card.classList.toggle('solo-optic', $('isolate').value !== 'all');
  }
  setText('material-title', style.name);
}
let lastInfoAt = 0;
function updateInfo(info, force = false) {
  const now = performance.now();
  if (!force && now - lastInfoAt < 250) return;
  lastInfoAt = now;
  const software = info.mode.some((m) => m?.includes('fallback'));
  if (sceneMode === 'blister' && scene?.baseline) {
    setText('render-label', 'Focus v5 · CSS');
    return;
  }
  setText('render-label', software ? 'Software fallback' : 'WebGL 2 · 3 surfaces');
  setText('renderer-stat', software ? info.mode.join(' / ') : info.renderer);
  setText('surfaces-stat', info.resolution.map((r) => (r ? r.w + '×' + r.h : '—')).join(' / '));
  setText('memory-stat', (info.textureAndBufferBytes / 1048576).toFixed(2) + ' MiB');
  setText('draw-stat', info.draws);
  const w = scene?.card?.clientWidth || 0,
    h = scene?.card?.clientHeight || 0;
  if (w && h) setText('measure-size', Math.round(w) + ' × ' + Math.round(h) + ' CSS px');
  const reasons = info.reasons.filter(Boolean);
  $('fallback-reason').hidden = !reasons.length;
  setText('fallback-reason', reasons.length ? 'Fallback активний: ' + reasons.join(' / ').slice(0, 360) : '');
}
const study = createLab(() => scene);
let poseReadAt = 0;
function onPose(x, y) {
  study.pose(x, y);
  poseState = { x, y };
  const now = performance.now();
  if (bench && now - poseReadAt < 42) return;
  poseReadAt = now;
  setText('pose-readout', 'X ' + x.toFixed(1) + '° · Y ' + y.toFixed(1) + '°');
  setText('xout', x.toFixed(0) + '°');
  setText('yout', y.toFixed(0) + '°');
  $('pose-x').value = Math.round(x);
  $('pose-y').value = Math.round(y);
  qsa('[data-pose]').forEach((b) => {
    const [a, c] = b.dataset.pose.split(',').map(Number);
    b.classList.toggle('is-selected', Math.abs(x - a) < 0.5 && Math.abs(y - c) < 0.5);
  });
}
function setPose(x, y, instant = false) {
  scene?.setPose(x, y, instant);
}
function pin(yes) {
  pinned = !!yes;
  $('pin-pose').checked = pinned;
  scene?.pin(pinned);
}
function updatePack(instance) {
  if (scene !== instance) return;
  study.sync(instance);
  const m = instance.med,
    spec = window.BlistrPack.spec(m),
    n = Object.keys(m.taken).filter((k) => m.taken[k]).length;
  setText('pack-name', m.name + ' · ' + (instance.index + 1) + ' / ' + instance.packs.length);
  setText(
    'pack-description',
    spec.count + ' кишень · ' + spec.cols + '×' + spec.rows + ' · Focus v5 geometry',
  );
  $('pack-count').value = String(spec.count);
  $('pack-layout').value = String(spec.cols);
  $('pack-shape').value = m.shape;
  $('original-foil').value = m.foil;
  $('original-foil-row').hidden = !instance.baseline;
  $('baseline').setAttribute('aria-pressed', String(instance.baseline));
  setText('pack-confirmed', n + ' / ' + spec.count + ' · тестові натискання');
  $('benchmark').disabled = instance.baseline;
  $('cpu-test').disabled = instance.baseline;
  if (instance.baseline) {
    setText('render-label', 'Focus v5 · CSS');
    setText('renderer-stat', 'Оригінальний CSS рендерер');
    setText('surfaces-stat', 'Оригінальні шари');
  }
}
async function mount(mode) {
  if (bench) cancelBench('Змінено сцену');
  const serial = ++sceneSerial;
  ready = false;
  scene?.destroy();
  scene = null;
  $('stage').innerHTML = '';
  sceneMode = mode;
  $('mode-reference').classList.toggle('active', mode === 'reference');
  $('mode-blister').classList.toggle('active', mode === 'blister');
  $('mode-reference').setAttribute('aria-pressed', String(mode === 'reference'));
  $('mode-blister').setAttribute('aria-pressed', String(mode === 'blister'));
  $('pack-controls').hidden = mode !== 'blister';
  setText('render-label', 'Завантаження рушія');
  setText('scene-title', mode === 'reference' ? 'Зразок' : 'Блістер');
  setText(
    'scene-description',
    mode === 'reference'
      ? 'Оригінальний оптичний зразок: незалежна оптика рамки, поля і фізично рознесених плівок.'
      : 'Геометрія, кишені, жести й розриви з актуального Focus v5. Матеріали замінюються лише в цій студії.',
  );
  setText(
    'stage-hint',
    mode === 'reference'
      ? 'Проведи пальцем по поверхні, щоб нахилити її'
      : 'Перетягни для нахилу · Торкнись таблетки для розриву',
  );
  setText('benchmark-result', 'Ще не запускали в цій сцені.');
  $('benchmark').disabled = false;
  $('cpu-test').disabled = false;
  renderObjectControls();
  try {
    const args = { onPose, onInfo: (i) => updateInfo(i, true), onFrame: updateInfo, onPack: updatePack };
    const instance =
      mode === 'reference' ? new ReferenceScene($('stage'), args) : new BlisterScene($('stage'), args);
    scene = instance;
    scene.setStyle(effectiveStyle());
    scene.pin(pinned);
    scene.explode(exploded);
    await instance.init();
    if (serial !== sceneSerial) return;
    instance.setQuality?.($('quality').value);
    instance.engine.setQuality($('quality').value);
    ready = true;
    applyStyle();
    onPose(0, 0);
    updateInfo(instance.engine.info(), true);
    if (mode === 'blister') updatePack(instance);
  } catch (err) {
    if (serial === sceneSerial) {
      setText('render-label', 'Помилка');
      $('stage').replaceChildren();
      const a = document.createElement('p');
      a.className = 'error-box';
      a.textContent = 'Не вдалося запустити рушій. ' + String(err.message);
      $('stage').append(a);
      console.error(err);
    }
  }
}
function setupPack() {
  $('pack-count').replaceChildren(...Array.from({ length: 50 }, (_, i) => newOption(String(i + 1), i + 1)));
  const active = () => sceneMode === 'blister' && scene;
  $('pack-prev').onclick = () => {
    if (active() && !bench) scene.swipe(-1);
  };
  $('pack-next').onclick = () => {
    if (active() && !bench) scene.swipe(1);
  };
  $('pack-shape').onchange = () => {
    if (active() && !bench) scene.setPackGeometry({ shape: $('pack-shape').value });
  };
  $('pack-count').onchange = () => {
    if (active() && !bench) scene.setPackGeometry({ count: +$('pack-count').value });
  };
  $('pack-layout').onchange = () => {
    if (active() && !bench) scene.setPackGeometry({ layout: +$('pack-layout').value });
  };
  $('original-foil').onchange = () => {
    if (active() && !bench) scene.setOriginalFoil($('original-foil').value);
  };
  $('baseline').onclick = () => {
    if (active() && !bench) {
      scene.setBaseline(!scene.baseline);
      if (!scene.baseline) updateInfo(scene.engine.info(), true);
    }
  };
  $('reset-pills').onclick = () => {
    if (active() && !bench) scene.clear();
  };
  $('gesture-test').onclick = () => {
    if (active() && !bench) {
      try {
        const results = testGestures(scene),
          pass = results.filter((x) => x.pass).length;
        setText(
          'pack-test-status',
          pass +
            ' / ' +
            results.length +
            ' synthetic touch checks passed. ' +
            results.map((x) => (x.pass ? '✓ ' : '✗ ') + x.name).join(' · '),
        );
      } catch (e) {
        setText('pack-test-status', String(e.message));
      }
    }
  };
}
function readSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(STORAGE) || '[]');
    return Array.isArray(v) ? v.filter((x) => x && x.id && x.style).slice(0, 40) : [];
  } catch {
    return [];
  }
}
function writeSaved(arr) {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(arr));
    return true;
  } catch {
    setText('save-status', 'Локальне збереження недоступне. Використай Export JSON.');
    return false;
  }
}
function renderSaved(selected = '') {
  const saved = readSaved();
  const sel = $('saved-styles');
  const prev = selected || sel.value;
  sel.replaceChildren(newOption('— Вибрати стиль —', ''), ...saved.map((x) => newOption(x.style.name, x.id)));
  sel.value = saved.some((x) => x.id === prev) ? prev : '';
  const enabled = !!sel.value;
  $('load-style').disabled = $('remove-style').disabled = !enabled;
}
function nameStyle() {
  const name = $('style-name').value.trim().slice(0, 64) || 'My material';
  return sanitizeStyle({ ...style, name, version: VERSION });
}
function loadStyle(s) {
  style = sanitizeStyle(s);
  clearSelection();
  custom = true;
  presetIndex = -1;
  renderPreset();
  renderControls();
  applyStyle();
}
function downloadJSON(object, name) {
  const blob = new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-zа-яіїє0-9]+/gi, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'style';
function setupSave() {
  $('saved-styles').onchange = () => renderSaved($('saved-styles').value);
  $('save-style').onclick = () => {
    const s = nameStyle(),
      arr = readSaved();
    if (arr.length >= 40) {
      setText('save-status', 'Ліміт 40 стилів. Експортуй старі та видали непотрібні.');
      return;
    }
    const id = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
    arr.unshift({ id, style: s, created: new Date().toISOString() });
    if (writeSaved(arr)) {
      style = s;
      custom = true;
      renderPreset();
      renderSaved(id);
      setText('save-status', 'Збережено «' + s.name + '» у цьому браузері.');
    }
  };
  $('load-style').onclick = () => {
    const x = readSaved().find((x) => x.id === $('saved-styles').value);
    if (x) {
      loadStyle(x.style);
      setText('save-status', 'Завантажено «' + style.name + '».');
    }
  };
  $('remove-style').onclick = () => {
    const id = $('saved-styles').value;
    if (id && writeSaved(readSaved().filter((x) => x.id !== id))) {
      renderSaved();
      setText('save-status', 'Вибраний локальний стиль видалено.');
    }
  };
  $('export-style').onclick = () => {
    const s = nameStyle();
    downloadJSON(s, 'blistr-' + slug(s.name) + '.json');
    setText('save-status', 'Готовий JSON містить усі незалежні матеріали та параметри.');
  };
  $('import-style').onclick = () => $('import-file').click();
  $('import-file').onchange = async () => {
    const f = $('import-file').files[0];
    $('import-file').value = '';
    if (!f) return;
    try {
      if (f.size > 180000) throw Error('Файл завеликий');
      loadStyle(JSON.parse(await f.text()));
      setText('save-status', 'Імпортовано «' + style.name + '». Збережи або експортуй після правок.');
    } catch (err) {
      setText('save-status', 'Неможливо імпортувати: ' + err.message);
    }
  };
  renderSaved();
}
function setupPose() {
  qsa('[data-pose]').forEach(
    (b) =>
      (b.onclick = () => {
        if (bench) return;
        const [x, y] = b.dataset.pose.split(',').map(Number);
        pin(true);
        setPose(x, y);
      }),
  );
  for (const id of ['pose-x', 'pose-y'])
    $(id).oninput = () => {
      if (bench) return;
      pin(true);
      setPose(+$('pose-x').value, +$('pose-y').value, true);
    };
  $('pin-pose').onchange = () => {
    pin($('pin-pose').checked);
    if (!pinned) setPose(0, 0);
  };
  $('background').onclick = () => {
    backgroundDark = !backgroundDark;
    $('stage-wrap').dataset.tone = backgroundDark ? 'dark' : 'light';
  };
  $('phone-frame').onclick = () => {
    if (bench) return;
    const flag = $('stage-wrap').classList.toggle('is-phone');
    $('phone-frame').setAttribute('aria-pressed', String(flag));
  };
  $('explode').onclick = () => {
    exploded = !exploded;
    $('explode').setAttribute('aria-pressed', String(exploded));
    scene?.explode(exploded);
  };
  $('motion').onclick = async () => {
    if (motion) {
      motion = false;
      motionOrigin = null;
      $('motion').setAttribute('aria-pressed', 'false');
      setText('motion-status', 'Датчик вимкнений.');
      if (!pinned) setPose(0, 0);
      return;
    }
    try {
      if (!window.DeviceOrientationEvent) throw Error('Немає датчика');
      if (
        typeof DeviceOrientationEvent.requestPermission === 'function' &&
        (await DeviceOrientationEvent.requestPermission()) !== 'granted'
      )
        throw Error('Дозвіл не надано');
      motion = true;
      motionOrigin = null;
      $('motion').setAttribute('aria-pressed', 'true');
      setText(
        'motion-status',
        'Увімкнено. Тримай телефон у портретній орієнтації. Якщо дані не надходять, скористайся пальцем.',
      );
    } catch (err) {
      setText('motion-status', err.message + ' — нахиляй пальцем.');
    }
  };
  window.addEventListener('deviceorientation', (e) => {
    if (!motion || bench || document.hidden || e.beta == null || e.gamma == null) return;
    if (!motionOrigin) motionOrigin = [e.beta, e.gamma];
    const x = Math.max(-23, Math.min(23, (e.beta - motionOrigin[0]) * 0.75)),
      y = Math.max(-26, Math.min(26, (e.gamma - motionOrigin[1]) * 0.75));
    setPose(x, y);
  });
}
function summarize(a) {
  if (!a.length) return { count: 0, mean: null, p50: null, p95: null, max: null };
  const sorted = a.slice().sort((a, b) => a - b),
    pct = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * p) - 1)];
  return {
    count: a.length,
    mean: +(a.reduce((s, x) => s + x, 0) / a.length).toFixed(2),
    p50: +pct(0.5).toFixed(2),
    p95: +pct(0.95).toFixed(2),
    max: +sorted.at(-1).toFixed(2),
  };
}
function benchmark() {
  if (!ready || !scene || scene.baseline) return;
  if (bench) {
    cancelBench('Перервано користувачем');
    return;
  }
  $('stage-wrap').scrollIntoView({ block: 'center', behavior: 'auto' });
  const eng = scene.engine,
    oldPose = { ...poseState };
  eng.stop();
  eng.measure = true;
  eng.cpuSamples = [];
  eng.draw(true);
  const duration = 6000,
    warmup = 450;
  const b = {
    eng,
    scene,
    oldPose,
    start: performance.now(),
    prev: 0,
    frames: [],
    measuredStart: 0,
    drawStart: eng.draws,
    raf: 0,
  };
  bench = b;
  $('benchmark').textContent = 'Зупинити тест';
  $('export-benchmark').disabled = true;
  setText('benchmark-result', 'Warm-up…');
  let lastMessage = 0;
  const loop = (t) => {
    if (bench !== b || document.hidden || scene !== b.scene) {
      cancelBench('Сцена невидима або змінена');
      return;
    }
    const elapsed = t - b.start;
    const f = elapsed / 1000;
    const x = Math.sin(f * 2.16) * 21.8,
      y = Math.cos(f * 2.24 + 0.8) * 25;
    // Same optical path and CSS pose; actively render all layers each frame.
    b.scene.applyPose(x, y, true);
    eng.stop();
    eng.optical = { x, y };
    eng.pose = { x, y };
    eng.draw(true);
    if (elapsed >= warmup) {
      if (!b.measuredStart) {
        b.measuredStart = t;
        b.prev = t;
        eng.cpuSamples = [];
        b.drawStart = eng.draws;
      } else {
        b.frames.push(t - b.prev);
        b.prev = t;
      }
    }
    if (t - lastMessage > 650) {
      lastMessage = t;
      setText(
        'benchmark-result',
        'Тест руху ' +
          Math.min(100, Math.round((elapsed / duration) * 100)) +
          '% · ' +
          b.frames.length +
          ' виміряних кадрів',
      );
    }
    if (elapsed < duration) {
      b.raf = requestAnimationFrame(loop);
      return;
    }
    const s = summarize(b.frames),
      cpu = summarize(eng.cpuSamples);
    const fps = s.mean ? +(1000 / s.mean).toFixed(1) : null;
    const slow = +((b.frames.filter((v) => v > 25).length / Math.max(1, b.frames.length)) * 100).toFixed(1),
      info = eng.info();
    lastBenchmark = {
      schema: 1,
      utc: new Date().toISOString(),
      scene: sceneMode,
      preset: style.name,
      quality: eng.quality,
      visualViewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      previewCSS: { w: b.scene.card.clientWidth, h: b.scene.card.clientHeight },
      phoneFrame: $('stage-wrap').classList.contains('is-phone'),
      renderer: info.renderer,
      mode: info.mode,
      resolution: info.resolution,
      estimatedTextureAndBufferBytes: info.textureAndBufferBytes,
      measuredMilliseconds: Math.round(t - b.measuredStart),
      frames: s,
      fps,
      over25msPercent: slow,
      cpuSubmit: cpu,
      gpuElapsedLastSampleMs: info.gpuMs,
      layerDraws: eng.draws - b.drawStart,
    };
    setText(
      'benchmark-result',
      `${fps ?? '—'} FPS (середнє) · ${s.count} кадрів\nFrame p50 ${s.p50 ?? '—'} ms · p95 ${s.p95 ?? '—'} ms · max ${s.max ?? '—'} ms\n>25 ms: ${slow}% · ${lastBenchmark.layerDraws} рендерів шарів\nCPU submission p95 ${cpu.p95 ?? '—'} ms · GPU sample: ${info.gpuMs.map((x) => (x == null ? 'n/a' : x.toFixed(2) + ' ms')).join(' / ')}\n${info.renderer}\n${info.resolution.map((r) => r.w + '×' + r.h).join(' / ')} · ${(info.textureAndBufferBytes / 1048576).toFixed(2)} MiB*\nУмови: ${lastBenchmark.visualViewport.width}×${lastBenchmark.visualViewport.height} CSS px · DPR ${devicePixelRatio} · ${lastBenchmark.phoneFrame ? 'вузький перегляд' : 'desktop layout'}${s.p50 > 400 ? '\nЙмовірне обмеження частоти requestAnimationFrame браузером; не використовувати як оцінку нормальної інтерактивності.' : ''}`,
    );
    bench = null;
    eng.measure = false;
    b.scene.setPose(b.oldPose.x, b.oldPose.y, true);
    eng.request(true);
    $('benchmark').textContent = 'Тест руху · 6 с';
    $('export-benchmark').disabled = false;
  };
  b.raf = requestAnimationFrame(loop);
}
function measureCPU() {
  if (!scene || !ready || scene.baseline || bench) return;
  const captured = scene,
    eng = captured.engine,
    old = { ...poseState },
    savedQuality = eng.quality;
  $('stage-wrap').scrollIntoView({ block: 'center', behavior: 'auto' });
  eng.stop();
  eng.measure = true;
  eng.cpuSamples = [];
  $('cpu-test').disabled = true;
  setText('benchmark-result', 'CPU submission test · 24 positions…');
  const b = { scene: captured, eng, oldPose: old, raf: 0, cpu: true };
  bench = b;
  const params = Array.from({ length: 30 }, (_, i) => [Math.sin(i * 1.13) * 22, Math.cos(i * 0.79) * 25]);
  let i = 0,
    raw = [];
  const mc = new MessageChannel();
  function step() {
    if (bench !== b || scene !== captured || document.hidden) {
      mc.port1.close();
      mc.port2.close();
      if (bench === b) cancelBench('Тест перервано');
      $('cpu-test').disabled = !!scene?.baseline;
      return;
    }
    // This diagnostic intentionally measures submission/raster time only,
    // not FPS; batch two poses and yield the main thread between batches.
    for (let k = 0; k < 2 && i < params.length; k++, i++) {
      const [x, y] = params[i],
        before = eng.draws,
        t = performance.now();
      captured.applyPose(x, y, true);
      eng.stop();
      eng.optical = { x, y };
      eng.pose = { x, y };
      // Current viewport is visible; resize observer and intersection normally follow scroll.
      eng.measureSize();
      eng.draw(true);
      if (i >= 6 && eng.draws > before) raw.push(performance.now() - t);
    }
    setText(
      'benchmark-result',
      'CPU submission test ' + Math.round((i / params.length) * 100) + '% · ' + raw.length + ' samples',
    );
    if (i < params.length) {
      mc.port2.postMessage(0);
      return;
    }
    mc.port1.close();
    mc.port2.close();
    const stats = summarize(raw),
      info = eng.info();
    lastBenchmark = {
      schema: 1,
      kind: 'fixed-count-submit',
      utc: new Date().toISOString(),
      scene: sceneMode,
      preset: style.name,
      quality: savedQuality,
      phoneFrame: $('stage-wrap').classList.contains('is-phone'),
      visualViewport: { width: innerWidth, height: innerHeight, dpr: devicePixelRatio },
      previewCSS: { w: captured.card.clientWidth, h: captured.card.clientHeight },
      mode: info.mode,
      renderer: info.renderer,
      resolution: info.resolution,
      cpuSubmit: stats,
      gpuElapsedLastSampleMs: info.gpuMs,
      estimatedTextureAndBufferBytes: info.textureAndBufferBytes,
    };
    setText(
      'benchmark-result',
      'CPU submission · ' +
        stats.count +
        ' samples (not FPS)\nMedian ' +
        stats.p50 +
        ' ms · p95 ' +
        stats.p95 +
        ' ms · max ' +
        stats.max +
        ' ms\n' +
        info.renderer +
        '\n' +
        info.resolution.map((r) => r.w + '×' + r.h).join(' / ') +
        ' · ' +
        (info.textureAndBufferBytes / 1048576).toFixed(2) +
        ' MiB*\n' +
        (lastBenchmark.phoneFrame ? '390 px layout' : 'Desktop layout') +
        ' · DPR ' +
        devicePixelRatio,
    );
    bench = null;
    eng.measure = false;
    captured.setPose(old.x, old.y, true);
    eng.request(true);
    $('cpu-test').disabled = false;
    $('export-benchmark').disabled = false;
  }
  mc.port1.onmessage = step;
  mc.port2.postMessage(0);
}
function cancelBench(reason) {
  if (!bench) return;
  const b = bench;
  bench = null;
  cancelAnimationFrame(b.raf);
  b.eng.measure = false;
  setText('benchmark-result', reason + ' — неповний тест, не використовується для підсумку.');
  $('benchmark').textContent = 'Тест руху · 6 с';
  b.scene.setPose(b.oldPose.x, b.oldPose.y, true);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && bench) cancelBench('Вкладка прихована');
});
$('benchmark').onclick = benchmark;
$('cpu-test').onclick = measureCPU;
$('export-benchmark').onclick = () => {
  if (lastBenchmark) downloadJSON(lastBenchmark, 'blistr-timing-' + sceneMode + '.json');
};
$('quality').onchange = () => {
  if (bench) cancelBench('Змінено якість');
  scene?.setQuality?.($('quality').value);
  scene?.engine?.setQuality($('quality').value);
};
$('isolate').onchange = applyStyle;
$('dice').onclick = () => {
  loadStyle(shuffleStyle(style.art));
  page('styles');
};
$('reset-material').onclick = () => choosePreset(presetIndex >= 0 ? presetIndex : 0);
function switchView(mode) {
  if (bench) cancelBench('Змінено сцену');
  if (mode !== 'pills') study.mode(false);
  history.replaceState(null, '', '#' + mode);
  const base = mode === 'reference' ? 'reference' : 'blister';
  // The pocket preview needs only the DOM created synchronously by mount.
  // Present it immediately while the foil textures load in the background.
  if (sceneMode !== base || !scene) mount(base);
  if (mode === 'pills' && scene?.med) study.mode(true);
}
for (const mode of ['blister', 'pills', 'reference']) $('mode-' + mode).onclick = () => switchView(mode);
const requestedArt = new URLSearchParams(location.search).get('art');
const skin = PRESETS.findIndex((p) => p.name === new URLSearchParams(location.search).get('skin'));
const initial = PRESETS.findIndex((p) => p.art && p.art === requestedArt);
const requestedTier = tiers.findIndex(
  (t) => t.toLowerCase().replace(' ', '-') === new URLSearchParams(location.search).get('tier'),
);
presetIndex =
  skin >= 0
    ? skin
    : initial >= 0
      ? initial
      : requestedTier >= 0
        ? firstTier + requestedTier
        : location.hash === '#pills'
          ? firstTier
          : location.hash === '#blister'
            ? firstTier + 2
            : firstCharacter;
style = sanitizeStyle(PRESETS[presetIndex]);
initPreset();
renderControls();
setupSave();
setupPose();
setupPack();
switchView(location.hash === '#reference' ? 'reference' : location.hash === '#pills' ? 'pills' : 'blister');
