export const PACK_LIMIT = 20;
export const packSizes = [6, 8, 10, 12, 14, 15, 16, 20];
export const validSize = (n) => Number.isInteger(n) && n >= 1 && n <= PACK_LIMIT;
export const usedCount = (med) => Object.values(med?.taken || {}).filter(Boolean).length;
export const doseIndex = (med, i) => med.slotIds?.[i] ?? i;

// Indices in the dosing log are immutable. Repack the visual slots only.
// Keep up to 20 identities even on a smaller pack so widening it is reversible.
function project(med, count, slots) {
  const taken = {},
    foilTears = {},
    slotIds = [];
  for (const [to, from] of slots.entries()) {
    if (med.taken?.[from]) taken[to] = med.taken[from];
    if (med.foilTears?.[from] != null) foilTears[to] = med.foilTears[from];
    slotIds[to] = doseIndex(med, from);
  }
  Object.assign(med, { count, taken, foilTears, slotIds });
}

export function resizePack(med, count) {
  if (!validSize(count) || count < usedCount(med)) return false;
  const slots = Array.from({ length: PACK_LIMIT }, (_, i) => i);
  // Move only confirmations that would otherwise fall outside the new card.
  for (let i = count; i < med.count; i++) {
    if (!med.taken[i]) continue;
    const free = slots.findIndex((index) => !med.taken[index]);
    [slots[free], slots[i]] = [slots[i], slots[free]];
  }
  if (slots.some((v, i) => v !== i)) project(med, count, slots);
  else med.count = count;
  return true;
}

export function migratePacks(state) {
  let changed = false;
  for (const med of [...state.medicines, ...(state.archivedMedicines || [])]) {
    if (validSize(med.count)) continue;
    if (!Number.isInteger(med.count) || med.count <= PACK_LIMIT || med.count > 50) continue;
    const ids = Array.from({ length: med.count }, (_, i) => i);
    const used = ids.filter((i) => med.taken?.[i]);
    const unused = ids.filter((i) => !med.taken?.[i]);
    // Keep the entire old snapshot, including earlier confirmations. Never
    // manufacture doses, duplicate events, or report a refill during migration.
    med.packHistory.push({
      packNumber: med.packNumber,
      originalSize: med.count,
      taken: med.taken || {},
      foilTears: med.foilTears || {},
      reason: 'size-limit',
    });
    // If more than a full card was used, show the remaining supply first.
    // Keep the most recent confirmations that fit beside it, for undo.
    used.sort((a, b) => Date.parse(med.taken[b]) - Date.parse(med.taken[a]) || b - a);
    const chosen = (used.length >= PACK_LIMIT ? [...unused, ...used] : [...used, ...unused]).slice(
      0,
      PACK_LIMIT,
    );
    const low = new Set(chosen.filter((i) => i < PACK_LIMIT));
    const high = chosen.filter((i) => i >= PACK_LIMIT);
    const slots = Array.from({ length: PACK_LIMIT }, (_, i) => (low.has(i) ? i : high.shift()));
    project(med, PACK_LIMIT, slots);
    med.layout = '4';
    changed = true;
  }
  return changed;
}
