import { profile, profileKey } from './profile.js';
import { series, ids, canonicalSkin, draw, pulseRoll, grade } from './series.js';
import { PRESETS } from './materials.js';
export const key = 'blistr.collection.1';
export const starters = [20, 23, 30, 43];
export function assignDefaults(meds) {
  for (const med of meds) {
    med.skinId = canonicalSkin(med.skinId);
    if (Array.isArray(med.packHistory))
      for (const item of med.packHistory) {
        const old = item?.appearance;
        if (old && typeof old === 'object' && Number.isInteger(old.skinId))
          old.skinId = canonicalSkin(old.skinId);
      }
    if (!all.includes(med.skinId)) med.skinId = med.shape === 'capsule' ? 23 : 20;
    if (med.shape === 'softgel' && med.color === 'honey' && !med.customTint) med.color = 'ivory';
  }
}
export const all = [...ids];
export function normalize(data) {
  const list = (k) => [
    ...new Set((Array.isArray(data?.[k]) ? data[k] : []).map(canonicalSkin).filter((id) => all.includes(id))),
  ];
  const v = { owned: [...new Set([...starters, ...list('owned')])], stars: list('stars') };
  // Legacy balances are preserved as inert backup data. No accrual or spending.
  if (Array.isArray(data?.tickets) && data.tickets.length === 4) {
    v.tickets = data.tickets.map((n) => (Number.isSafeInteger(n) && n >= 0 ? n : 0));
    for (const field of ['day', 'month']) if (Number.isSafeInteger(data[field])) v[field] = data[field];
    if (typeof data.shared === 'boolean') v.shared = data.shared;
  }
  v.pending = series.map(({ items }, i) => {
    const raw = data?.pending?.[i];
    const entry = raw && { ...raw, id: canonicalSkin(raw.id) };
    if (!entry || !items.includes(entry.id) || typeof entry.token !== 'string' || !entry.token) return null;
    if (v.owned.includes(entry.id) && items.some((id) => !v.owned.includes(id))) return null;
    const clean = { id: entry.id, token: entry.token };
    if (i === 2 && Number.isInteger(entry.taps) && entry.taps >= 0 && entry.taps <= 3)
      clean.taps = entry.taps;
    return clean;
  });
  // A pending draw from older versions is still valid, but it does not
  // enter the single-pack view until the user actually chooses a series.
  v.opening = Number.isInteger(data?.opening) && v.pending[data.opening] ? data.opening : null;
  return v;
}
export function save(v) {
  if (v.unreadable) return false;
  try {
    profile().setItem(profileKey(key), JSON.stringify(v));
    return true;
  } catch {
    return false;
  }
}
export function read() {
  let data, raw;
  try {
    raw = profile().getItem(profileKey(key));
    if (raw != null) {
      data = JSON.parse(raw);
      if (
        !data ||
        typeof data !== 'object' ||
        Array.isArray(data) ||
        (!Array.isArray(data.owned) && !Array.isArray(data.tickets))
      )
        throw Error('Invalid collection');
    }
  } catch {
    // Never seed new tickets or overwrite an unreadable saved collection.
    return { ...normalize(), unreadable: true, tickets: [0, 0, 0, 0] };
  }
  const v = normalize(data);
  if (JSON.stringify(v) !== raw) save(v);
  return v;
}
export const art = (id) =>
  './assets/' + (PRESETS[id].art ? 'thumbs/' + PRESETS[id].art : 'samples/' + id) + '.webp';

// Commit the draw to storage before showing even its rarity.
export function reserve(v, index, focus = false, persist = save) {
  if (v.unreadable || !series[index] || (v.opening != null && v.opening !== index)) return null;
  if (v.pending[index] && (!focus || v.opening === index)) return v.pending[index];
  const firstDraw = index === 2 ? pulseRoll : draw;
  const entry = v.pending[index] ?? {
    id: firstDraw(series[index].items, v.owned),
    token: crypto.randomUUID(),
  };
  if (index === 2 && entry.taps == null) entry.taps = 0;
  const pending = v.pending.slice(),
    opening = focus ? index : v.opening;
  pending[index] = entry;
  if (!persist({ ...v, pending, opening })) return null;
  Object.assign(v, { pending, opening });
  return entry;
}
// The fourth tap and the reward form a single persisted change. Comparing the
// tap number prevents two tabs from advancing the same step twice.
export function advancePulse(v, token, expected, random = Math.random) {
  const item = v.pending[2];
  if (
    (v.opening != null && v.opening !== 2) ||
    !item ||
    v.unreadable ||
    item.token !== token ||
    (item.taps ?? 0) !== expected ||
    expected < 0 ||
    expected > 3
  )
    return null;
  const roll = expected === 0 ? item.id : pulseRoll(series[2].items, v.owned, random);
  const id = grade(roll) > grade(item.id) ? roll : item.id;
  const entry = { id, token, taps: expected + 1 },
    pending = v.pending.slice();
  pending[2] = entry;
  const staged = { ...v, pending };
  const next = entry.taps === 4 ? redeem(staged, 2, id, token) : staged;
  return next ? { next, entry } : null;
}
export function redeem(v, index, id, token) {
  if (v.opening != null && v.opening !== index) return null;
  const entry = v.pending[index];
  if (index === 2 && entry?.taps !== 4) return null;
  if (!entry || entry.token !== token || entry.id !== id) return null;
  if (!series[index]?.items.includes(id) || v.unreadable) return null;
  const pool = series[index].items;
  if (v.owned.includes(id) && pool.some((x) => !v.owned.includes(x))) return null;
  const pending = v.pending.slice();
  pending[index] = null;
  return normalize({ ...v, pending, owned: [...v.owned.filter((x) => x !== id), id] });
}
