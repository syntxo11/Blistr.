import { openCollection } from './collection-view.js';
import { normalize, starters } from './collection/vault.js';

const root = document.querySelector('#wardrobe').attachShadow({ mode: 'open' });
const styles = ['collection-focus', 'collection-skin', 'collection-v31', 'collection'].map(
  (name) =>
    new Promise((resolve, reject) => {
      const el = document.createElement('link');
      el.dataset.variant = name;
      el.rel = 'stylesheet';
      el.href = './' + name + '.css';
      el.onload = resolve;
      el.onerror = reject;
      root.append(el);
    }),
);
let vault,
  dispose,
  applied,
  selected = 0;
const store = {
  read() {
    return normalize(vault);
  },
  save(v) {
    vault = normalize(v);
    return true;
  },
};
function reset() {
  applied = [20, 23];
  selected = 0;
  vault = normalize({
    owned: [...starters, 41, 12, 24, 19, 42],
    stars: [20, 41],
  });
}
reset();
function render(config, design, report, feedback) {
  dispose?.();
  const classic = config.version === 'v31';
  document.querySelector('#current-theme').disabled = classic;
  root.querySelector('[data-variant="collection"]').disabled = classic;
  root.querySelector('[data-variant="collection-v31"]').disabled = !classic;
  const { page, series, shape, skin, language, theme, multiple } = config;
  document.documentElement.lang = language;
  document.documentElement.dataset.theme = theme;
  const sample = {
    name: language === 'uk' ? 'Зразок A' : 'Sample A',
    id: 'example-a',
    skinId: applied[0],
    shape,
    count: 12,
    layout: 3,
    packNumber: 1,
    color: 'ivory',
    foil: 'holo',
    taken: {},
    foilTears: {},
  };
  const meds = [sample];
  if (multiple)
    meds.push({
      ...sample,
      id: 'example-b',
      name: language === 'uk' ? 'Зразок B' : 'Sample B',
      shape: 'capsule',
      skinId: applied[1],
    });
  const panel = document.querySelector('#panel').content.firstElementChild.cloneNode(true);
  root.append(panel);
  if (!multiple) selected = 0;
  dispose = openCollection(
    panel,
    meds,
    meds[selected],
    language === 'uk',
    false,
    (med, id) => {
      if (med) {
        med.skinId = id;
        selected = meds.indexOf(med);
        applied[selected] = id;
        feedback('Скін застосовано · ' + med.name);
      } else feedback('Прев’ю повернулося до колекції');
      panel.querySelector('#album').click();
    },
    () => {},
    false,
    { store, design, page, series, skin, onState: report },
  );
}
Promise.all(styles).then(() => {
  window.collectionDemo = {
    render,
    reset,
    setTheme(value) {
      document.documentElement.dataset.theme = value;
    },
    update(design) {
      dispose?.update(design);
    },
  };
  window.dispatchEvent(new Event('demo-ready'));
});
