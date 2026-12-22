import { profile, profileKey } from './profile.js';
// The same bounded layout data drives the real collection and Studio's demo.
// Values are presentation only. No account, medication or vault data is shared.
export const ranges = {
  packSize: [100, 75, 125, '%'],
  focusSize: [100, 80, 140, '%'],
  sideSize: [64, 45, 82, '%'],
  sideOpacity: [54, 20, 90, '%'],
  glow: [17, 0, 35, '%'],
  spacing: [9, 4, 22, 'px'],
  heading: [28, 20, 36, 'px'],
  buttonWidth: [84, 66, 94, '%'],
  buttonHeight: [50, 44, 68, 'px'],
  buttonRadius: [28, 6, 36, 'px'],
  buttonText: [16, 14, 22, 'px'],
  timerSize: [19, 16, 24, 'px'],
  columns: [3, 2, 4, ''],
  gap: [8, 4, 18, 'px'],
  tileRadius: [14, 4, 26, 'px'],
  thumbnail: [105, 72, 160, 'px'],
  nameSize: [12, 11, 16, 'px'],
  blisterSize: [100, 75, 134, '%'],
  skinTitle: [100, 65, 125, '%'],
};
export const swatches = { signal: '#d4ff37', wild: '#ffac75', pulse: '#d6afff', peel: '#9bf4d8' };
export const flags = {
  showTitle: true,
  showArrows: true,
  showSides: true,
  showSteps: true,
  showContents: true,
  showHearts: true,
  showRarity: true,
  showCount: true,
  showBadge: true,
  showDescription: true,
};
// Orders are compact permutations of the groups in the template. The
// overlay for a committed draw deliberately never follows a custom order.
export const orders = { shopOrder: '0123', libraryOrder: '01', rewardOrder: '012' };
export const defaults = {
  ...orders,
  ...Object.fromEntries(Object.entries(ranges).map(([k, [v]]) => [k, v])),
  ...swatches,
  ...flags,
};
const key = 'blistr.collection.design.v1';
export function cleanDesign(input) {
  const out = { ...defaults };
  for (const [k, [, min, max]] of Object.entries(ranges)) {
    const v = input?.[k];
    if (Number.isFinite(v)) out[k] = Math.max(min, Math.min(max, Math.round(v)));
  }
  for (const k of Object.keys(flags)) if (typeof input?.[k] === 'boolean') out[k] = input[k];
  for (const k of Object.keys(swatches))
    if (typeof input?.[k] === 'string' && /^#[a-f\d]{6}$/i.test(input[k])) out[k] = input[k];
  for (const [k, allowed] of Object.entries(orders)) {
    const order = input?.[k];
    if (
      typeof order === 'string' &&
      order.length === allowed.length &&
      [...order].sort().join('') === allowed
    )
      out[k] = order;
  }
  return out;
}
export function designFile(input) {
  const v = cleanDesign(input);
  return {
    version: 1,
    values: Object.fromEntries(Object.entries(v).filter(([k, value]) => value !== defaults[k])),
  };
}
export function parseDesign(raw) {
  if (!raw || raw.length > 4096) throw Error('Invalid layout');
  const record = JSON.parse(raw);
  if (
    record?.version !== 1 ||
    !record.values ||
    typeof record.values !== 'object' ||
    Array.isArray(record.values)
  )
    throw Error('Invalid layout');
  const safe = cleanDesign(record.values);
  if (Object.entries(record.values).some(([k, v]) => !Object.hasOwn(safe, k) || safe[k] !== v))
    throw Error('Invalid setting');
  return safe;
}
export function readDesign() {
  try {
    return parseDesign(profile().getItem(profileKey(key)));
  } catch {
    return { ...defaults };
  }
}
export function applyDesign(panel, input) {
  const v = cleanDesign(input);
  for (const [k, [, , , unit]] of Object.entries(ranges)) {
    const val = unit === '%' && k !== 'buttonWidth' && k !== 'glow' ? v[k] / 100 : v[k] + unit;
    panel.style.setProperty('--ui-' + k, String(val));
  }
  panel.style.setProperty('--ui-maxWidth', Math.round((v.buttonWidth * 340) / 84) + 'px');
  for (const order of Object.keys(orders)) {
    for (const [i, id] of [...v[order]].entries()) panel.style.setProperty('--ui-' + order + id, String(i));
  }
  for (const k of Object.keys(flags)) panel.dataset[k] = String(v[k]);
  return v;
}
export function contrast(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#07090b' : '#ffffff';
}
export function acceptDesign(uk, after) {
  const prefix = '#collection-design=';
  if (!location.hash.startsWith(prefix)) return;
  const encoded = location.hash.slice(prefix.length);
  history.replaceState(null, '', location.pathname + location.search);
  let next;
  try {
    next = parseDesign(decodeURIComponent(encoded));
  } catch {
    return;
  }
  const modal = document.createElement('dialog'),
    heading = document.createElement('h2'),
    description = document.createElement('p');
  modal.className = 'import-design';
  heading.textContent = uk ? 'Застосувати вигляд колекції?' : 'Apply collection layout?';
  description.textContent = uk
    ? 'Зміниться лише вигляд скінів і паків у цьому браузері.'
    : 'This only changes the layout of skins and packs in this browser.';
  const cancel = document.createElement('button'),
    apply = document.createElement('button');
  cancel.textContent = uk ? 'Скасувати' : 'Cancel';
  apply.textContent = uk ? 'Застосувати' : 'Apply';
  cancel.onclick = () => modal.close();
  apply.onclick = () => {
    try {
      profile().setItem(profileKey(key), JSON.stringify(designFile(next)));
    } catch {
      description.textContent = uk ? 'Сховище браузера недоступне.' : 'Browser storage is unavailable.';
      return;
    }
    modal.close();
    after();
  };
  modal.onclose = () => modal.remove();
  modal.append(heading, description, cancel, apply);
  document.body.append(modal);
  modal.showModal();
}
