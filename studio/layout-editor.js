import {
  defaults,
  ranges,
  flags,
  orders,
  cleanDesign,
  designFile,
  parseDesign,
} from './collection/collection-design.js';
import { series } from './collection/series.js';
import { all } from './collection/vault.js';
import { PRESETS } from './collection/materials.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls = '', text = '') => {
  const n = document.createElement(tag);
  n.className = cls;
  n.textContent = text;
  return n;
};
const select = (nodes, active) => nodes.forEach((n) => n.setAttribute('aria-pressed', String(active(n))));
const names = {
  packSize: 'Розмір паку',
  sideSize: 'Бічні паки',
  sideOpacity: 'Видимість бічних',
  glow: 'Підсвічування',
  spacing: 'Відступи',
  heading: 'Заголовок',
  buttonWidth: 'Ширина',
  buttonHeight: 'Висота',
  buttonRadius: 'Заокруглення',
  buttonText: 'Текст кнопки',
  columns: 'Колонки',
  gap: 'Проміжок',
  tileRadius: 'Заокруглення',
  thumbnail: 'Блістер',
  nameSize: 'Назва скіна',
  blisterSize: 'Розмір блістера',
  skinTitle: 'Назва скіна',
  showTitle: 'Назва серії',
  showArrows: 'Стрілки',
  showSides: 'Сусідні паки',
  showSteps: 'Індикатор серії',
  showContents: 'Вміст пака',
  showHearts: 'Серця',
  showRarity: 'Рідкість',
  showCount: 'Кількість скінів у вкладці',
  showBadge: 'Серія та рідкість',
  showDescription: 'Підпис під блістером, якщо верхній вимкнений',
};
const paletteGroup = ['Кольори серій', 'palette'];
const pages = {
  shop: {
    title: 'Паки',
    blocks: ['Вибір серії', 'Заголовок', 'Карусель', 'Підказка й вміст'],
    groups: [
      ['Карусель', 'packSize', 'sideSize', 'sideOpacity', 'glow', 'spacing'],
      paletteGroup,
      ['Видимість', 'showTitle', 'showSides', 'showArrows', 'showSteps', 'showContents', 'showCount'],
      ['Текст', 'heading'],
    ],
  },
  library: {
    title: 'Колекція',
    blocks: ['Заголовок', 'Фільтри'],
    groups: [
      ['Сітка', 'columns', 'gap', 'tileRadius', 'thumbnail'],
      ['Картка скіна', 'nameSize', 'showHearts', 'showRarity'],
      ['Заголовок', 'heading', 'showCount'],
    ],
  },
  reward: {
    title: 'Перегляд скіна',
    blocks: ['Заголовок', 'Блістер', 'Опис і кнопка'],
    groups: [
      ['Блістер', 'blisterSize', 'glow'],
      ['Підписи', 'skinTitle', 'showBadge', 'showDescription'],
      ['Кнопка застосування', 'buttonWidth', 'buttonHeight', 'buttonRadius', 'buttonText'],
    ],
  },
};
let design = { ...defaults },
  demo,
  focused = false,
  lastPage = '',
  noticeId;
const config = {
  version: 'current',
  page: 'shop',
  skin: 41,
  series: 1,
  language: 'uk',
  theme: 'dark',
  shape: 'round',
  multiple: false,
};
const undo = [],
  redo = [],
  controls = new Map();
const storage = 'blistr.layout-editor.1';
function message(text) {
  if ($('layouts').open) {
    $('dialog-message').textContent = text;
    return;
  }
  const bar = $('message');
  bar.textContent = text;
  bar.showPopover?.();
  clearTimeout(noticeId);
  noticeId = setTimeout(() => {
    bar.hidePopover?.();
    bar.textContent = '';
  }, 2600);
}
function apply(next) {
  const prior = design;
  design = cleanDesign(next);
  $('undo').disabled = !undo.length;
  $('redo').disabled = !redo.length;
  $('reset').disabled = JSON.stringify(design) === JSON.stringify(defaults);
  for (const [key, refresh] of controls) refresh(design[key]);
  const order = config.page + 'Order';
  if (design[order] !== prior[order]) renderOrder();
  demo?.update(design);
  $('transfer').href =
    'https://blistr-collection' +
    (config.version === 'v31' ? '-v31' : '') +
    '.avidjaguar32.chatgpt.site/#collection-design=' +
    encodeURIComponent(JSON.stringify(designFile(design)));
}
function record(before, after) {
  if (JSON.stringify(before) === JSON.stringify(after)) return;
  undo.push(before);
  if (undo.length > 80) undo.shift();
  redo.length = 0;
  apply(after);
}
function set(key, value) {
  record(design, { ...design, [key]: value });
}
$('undo').onclick = () => {
  if (undo.length) {
    redo.push(design);
    apply(undo.pop());
  }
};
$('redo').onclick = () => {
  if (redo.length) {
    undo.push(design);
    apply(redo.pop());
  }
};
$('reset').onclick = () => {
  record(design, defaults);
  message('Стандартний вигляд відновлено');
};
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('wide') && !$('layouts').open)
    $('expand').click();
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') {
    e.preventDefault();
    $(e.shiftKey ? 'redo' : 'undo').click();
  }
});
// One undo step per drag, including native colour picker movement.
function live(input, key, read) {
  let start;
  input.oninput = () => {
    start ??= design;
    apply({ ...design, [key]: read() });
  };
  input.onchange = input.onblur = () => {
    if (start) {
      record(start, design);
      start = null;
    }
  };
}
function field(key) {
  if (key === 'palette') {
    const group = el('div', 'swatches');
    series.forEach(({ title, id }, index) => {
      const label = el('label', 'swatch'),
        color = el('input');
      color.type = 'color';
      color.setAttribute('aria-label', 'Колір серії ' + title);
      label.append(color, el('span', '', title));
      live(color, id, () => color.value);
      controls.set(id, (value) => {
        color.value = value;
        label.classList.toggle('chosen', index === config.series);
      });
      group.append(label);
    });
    return group;
  }
  if (key in flags) {
    const row = el('label', 'toggle', names[key]),
      input = el('input');
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.onchange = () => set(key, input.checked);
    controls.set(key, (v) => (input.checked = v));
    row.append(input);
    return row;
  }
  const [base, min, max, unit] = ranges[key];
  const row = el('div', 'row'),
    label = el('label', '', names[key]),
    range = el('input'),
    input = el('input'),
    box = el('div', 'number');
  range.type = 'range';
  range.id = 'slider-' + key;
  label.htmlFor = range.id;
  input.type = 'number';
  input.inputMode = 'numeric';
  input.setAttribute('aria-label', names[key] + ' ' + unit);
  for (const n of [range, input]) {
    n.min = min;
    n.max = max;
    n.step = 1;
  }
  live(range, key, () => range.valueAsNumber);
  input.onchange = () => {
    set(key, Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : base);
    input.value = design[key];
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') input.blur();
  };
  label.title = 'Подвійне натискання відновлює початкове значення';
  label.ondblclick = () => set(key, base);
  controls.set(key, (v) => {
    range.value = v;
    input.value = v;
    range.style.setProperty('--fill', (100 * (v - min)) / (max - min) + '%');
  });
  box.append(input, el('small', '', unit));
  row.append(label, range, box);
  return row;
}
function renderOrder() {
  const k = config.page + 'Order',
    order = design[k],
    wrap = $('blocks');
  wrap.replaceChildren();
  [...order].forEach((id, i) => {
    const title = pages[config.page].blocks[id],
      row = el('div', 'block');
    row.append(el('span', '', title));
    for (const delta of [-1, 1]) {
      const btn = el('button'),
        j = i + delta,
        dir = delta < 0 ? 'up' : 'down';
      btn.innerHTML = '<svg><use href="#i-' + dir + '"/></svg>';
      btn.setAttribute('aria-label', title + (delta < 0 ? ' вгору' : ' вниз'));
      btn.disabled = j < 0 || j >= orders[k].length;
      btn.onclick = () => {
        const list = [...order];
        [list[j], list[i]] = [list[i], list[j]];
        set(k, list.join(''));
      };
      row.append(btn);
    }
    wrap.append(row);
  });
}
function inspector() {
  const page = pages[config.page];
  $('page-title').textContent = page.title;
  controls.clear();
  $('inspector').replaceChildren(
    ...page.groups.map(([title, ...keys], index) => {
      const details = el('details'),
        group = el('div', 'group');
      details.open = index < 2;
      group.append(...keys.map(field));
      details.append(el('summary', '', title), group);
      return details;
    }),
  );
  renderOrder();
  $('properties').scrollTop = 0;
  apply(design);
}
function state(s) {
  config.page = s.page;
  config.series = s.index;
  focused = s.focused;
  if (s.page === 'reward') config.skin = s.id;
  $('demo-caption').textContent =
    (config.version === 'v31' ? 'v31' : 'Поточна') + ' · ' + (focused ? 'Відкриття' : pages[s.page].title);
  $('skin').value = config.skin;
  $('skin-field').hidden = $('shape-field').hidden = config.page !== 'reward';
  select(document.querySelectorAll('[data-page]'), (b) => b.dataset.page === config.page);
  select(document.querySelectorAll('[data-version]'), (b) => b.dataset.version === config.version);
  for (const n of document.querySelectorAll('[data-version],[data-page],[data-lang],#multiple'))
    n.disabled = focused;
  $('demo-tip').textContent = focused
    ? 'Заверши відкриття або скинь прев’ю.'
    : 'Зміни в прев’ю не впливають на профіль Blistr.';
  const hasMaterial = s.page === 'reward';
  $('materials').href = hasMaterial
    ? './?skin=' + encodeURIComponent(PRESETS[config.skin].name) + '#blister'
    : './#blister';
  $('materials').firstChild.textContent = hasMaterial ? 'Матеріал цього скіна ' : 'Редактор матеріалів ';
  if (lastPage !== config.page) {
    lastPage = config.page;
    inspector();
  } else for (const { id } of series) controls.get(id)?.(design[id]);
}
function render() {
  demo?.render({ ...config }, design, state, message);
}
for (const btn of document.querySelectorAll('[data-page]'))
  btn.onclick = () => {
    if (!focused) {
      config.page = btn.dataset.page;
      render();
    }
  };
for (const btn of document.querySelectorAll('[data-version]'))
  btn.onclick = () => {
    if (!focused && config.version !== btn.dataset.version) {
      config.version = btn.dataset.version;
      apply(design);
      render();
    }
  };
for (const btn of document.querySelectorAll('[data-lang]'))
  btn.onclick = () => {
    if (focused) return;
    config.language = btn.dataset.lang;
    select(document.querySelectorAll('[data-lang]'), (b) => b === btn);
    render();
  };
for (const btn of document.querySelectorAll('#switch-pane button'))
  btn.onclick = () => {
    document.querySelector('main').dataset.pane = btn.dataset.pane;
    select(document.querySelectorAll('#switch-pane button'), (b) => b === btn);
  };
for (const id of [...all].sort((a, b) => PRESETS[a].name.localeCompare(PRESETS[b].name)))
  $('skin').add(new Option(PRESETS[id].name, id));
$('shape').onchange = () => {
  config.shape = $('shape').value;
  render();
};
$('skin').onchange = () => {
  config.skin = Number($('skin').value);
  render();
};
$('multiple').onchange = () => {
  config.multiple = $('multiple').checked;
  render();
};
$('restart').onclick = () => {
  demo.reset();
  config.page = 'shop';
  render();
  message('Прев’ю скинуто');
};
$('theme').onclick = () => {
  const light = config.theme === 'dark';
  config.theme = light ? 'light' : 'dark';
  $('theme').setAttribute('aria-pressed', String(light));
  $('theme').setAttribute('aria-label', light ? 'Темна тема' : 'Світла тема');
  demo.setTheme(config.theme);
};
$('expand').onclick = () => {
  const large = document.body.classList.toggle('wide');
  $('expand').setAttribute('aria-pressed', String(large));
  $('expand').setAttribute('aria-label', large ? 'Повернутися до редактора' : 'Розгорнути прев’ю');
};
const board = $('board'),
  screen = $('screen');
function fit() {
  const width = Number($('device').value),
    height = { 320: 568, 375: 667, 390: 844, 430: 932 }[width];
  screen.style.width = width + 'px';
  screen.style.height = height + 'px';
  const margin = board.clientWidth < 500 ? 24 : 42;
  const zoom = Math.min(1.12, (board.clientWidth - margin) / width, (board.clientHeight - margin) / height);
  screen.style.setProperty('--zoom', Math.max(0.1, zoom));
}
$('device').onchange = fit;
new ResizeObserver(fit).observe(board);
fit();
function getLayouts() {
  try {
    const layouts = JSON.parse(localStorage.getItem(storage));
    return Array.isArray(layouts)
      ? layouts.filter((x) => typeof x.name === 'string' && x.layout?.version === 1)
      : [];
  } catch {
    return [];
  }
}
function saveLayouts(items) {
  try {
    localStorage.setItem(storage, JSON.stringify(items));
    return true;
  } catch {
    message('Не вдалося зберегти. Спробуй експорт JSON.');
    return false;
  }
}
function refreshSaved() {
  const layouts = getLayouts();
  $('saved').replaceChildren(
    ...layouts.map(({ name, layout }, i) => {
      const row = el('div', 'saved-row'),
        open = el('button', '', name),
        remove = el('button', '', 'Видалити');
      open.onclick = () => {
        try {
          record(design, parseDesign(JSON.stringify(layout)));
          $('layout-name').value = name;
          $('layouts').close();
          message('Макет відкрито');
        } catch {
          message('Цей макет пошкоджено');
        }
      };
      remove.onclick = () => {
        if (!remove.dataset.confirm) {
          remove.dataset.confirm = 'yes';
          remove.textContent = 'Підтвердити';
          return;
        }
        if (saveLayouts(layouts.filter((_, idx) => i !== idx))) {
          refreshSaved();
          message('Макет видалено');
        }
      };
      row.append(open, remove);
      return row;
    }),
  );
}
$('manage').onclick = () => {
  $('dialog-message').textContent = '';
  refreshSaved();
  $('layouts').showModal();
};
$('save-form').onsubmit = (e) => {
  e.preventDefault();
  const name = $('layout-name').value.trim();
  if (!name) return message('Введи назву');
  const rest = getLayouts().filter((x) => x.name !== name);
  if (saveLayouts([{ name, layout: designFile(design) }, ...rest])) {
    refreshSaved();
    message('Збережено у цьому браузері');
  }
};
$('export').onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(designFile(design), null, 2)], { type: 'application/json' }),
  );
  const a = el('a');
  a.href = url;
  a.download = 'blistr-layout.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file) return;
  try {
    if (file.size > 4096) throw Error();
    record(design, parseDesign(await file.text()));
    $('layouts').close();
    message('Макет імпортовано');
  } catch {
    message('Вибери файл макета Blistr у форматі JSON.');
  }
  $('file').value = '';
};
function start() {
  if (demo) return;
  const win = $('preview').contentWindow;
  if (!win.collectionDemo) {
    win.addEventListener('demo-ready', start, { once: true });
    return;
  }
  demo = win.collectionDemo;
  render();
}
$('preview').addEventListener('load', start);
start();
