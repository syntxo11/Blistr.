import { PRESETS, visibleStyle, sanitizeStyle } from './materials.js';
// Fixed pools, no currency, timers, medication events or repeat penalties.
export const series = [
  {
    id: 'signal',
    title: 'Signal',
    accent: '#d4ff37',
    type: 'Технічна серія',
    hint: 'Проведи вправо вздовж шва',
    items: [15, 7, 23, 24, 29, 2, 4, 9, 40],
  },
  {
    id: 'wild',
    title: 'Voyage',
    accent: '#ffac75',
    type: 'Арт-серія',
    hint: 'Потягни вгору, щоб витягнути скін',
    items: [12, 13, 14, 20, 21, 22, 34, 35, 26, 41],
  },
  {
    id: 'pulse',
    title: 'Pulse',
    accent: '#d6afff',
    type: 'Призматична серія',
    hint: 'Торкнися зірки',
    items: [27, 28, 17, 18, 19, 0, 6, 8, 33, 42],
  },
  {
    id: 'peel',
    title: 'Peel',
    accent: '#9bf4d8',
    type: 'Серія Blistr',
    hint: 'Зніми плівку від кутика вниз',
    items: [1, 3, 10, 11, 25, 30, 31, 32, 43],
  },
];
// Saved IDs remain stable. Retired entries resolve to the closest surviving
// finish in their original series, including favorites and historical packs.
const retired = new Map([
  [5, 4],
  [16, 3],
  [36, 23],
  [37, 20],
  [38, 27],
  [39, 25],
]);
export const canonicalSkin = (id) => retired.get(id) ?? id;
export const ids = series.flatMap((s) => s.items);
export const grades = ['Базовий', 'Особливий', 'Рідкісний', 'Епічний', 'Легендарний'];
export const colors = ['#cbd1d7', '#87e3ae', '#81c9ff', '#cca0ff', '#ffc869'];
// Score the authored effects, never frame cost, palette, names or series.
// Common mechanics (pocket relief, a brushed base and the edge) score zero.
export function effectScore(style) {
  const layers = ['rim', 'field', 'rear', 'front']
    .map((k) => style[k])
    .filter((m) => !m.disabled && m.opacity > 0 && m.intensity > 0);
  const coated = layers.filter((m) => m.kind !== 0);
  const distinct = new Set(coated.map((m) => m.kind)).size;
  let score = distinct + 0.48 * coated.length + 0.6 * layers.filter((m) => m.mask).length;
  score += 0.75 * layers.filter((m) => m.sparkles >= 0.45).length;
  if (style.engraving && style.engravingOpacity > 0) score += 1.35;
  if (style.object.domeIridescence >= 0.8) score += 0.6;
  if (style.art && style.artOpacity > 0) {
    const a = style.artLayers;
    const plates = +(a.sky > 0) + +(a.subject > 0);
    score += plates * 0.55 + (a.near > 0 ? 0.6 : 0);
    if (plates) {
      score += 0.6 * ['metal', 'prism', 'pearl'].filter((k) => a[k] > 0).length;
      if (a.finish && a.prism > 0) score += 0.5;
    }
    if (plates === 2 && style.artDepth > 0) score += 0.65;
  }
  return Math.round(score * 100) / 100;
}
export function rarity(style) {
  const score = effectScore(style);
  return score >= 8.4 ? 4 : score >= 5.55 ? 3 : score >= 3.45 ? 2 : score >= 1 ? 1 : 0;
}
const ranks = PRESETS.map((p) => rarity(visibleStyle(sanitizeStyle(p))));
export const grade = (id) => ranks[id];
// Some author presets carry the original sample's grade in the title.
export function skinTitle(id) {
  id = canonicalSkin(id);
  const parts = PRESETS[id]?.name.split(' · ');
  if (!parts) return '';
  return (id >= 15 && id <= 19) || (id >= 9 && id <= 11) ? parts.at(-1) : parts[0];
}
export const weight = (id) => [8, 5, 3, 2, 1][grade(id)];
export function draw(pool, owned, random = Math.random) {
  const missing = pool.filter((x) => !owned.includes(x));
  const choices = missing.length ? missing : pool.filter((x) => x !== owned.at(-1));
  let threshold = random() * choices.reduce((a, id) => a + weight(id), 0);
  for (const id of choices) if ((threshold -= weight(id)) < 0) return id;
  return choices.at(-1);
}
// Four independent taps, best tier wins. Taking the fourth root of the
// weighted tier CDF keeps the final odds identical to the displayed odds.
// Choosing uniformly within each tier preserves each individual skin weight.
export function pulseRoll(pool, owned, random = Math.random) {
  const missing = pool.filter((x) => !owned.includes(x));
  const eligible = missing.length ? missing : pool.filter((id) => id !== owned.at(-1));
  const groups = grades.map((_, g) => eligible.filter((id) => grade(id) === g)).filter((g) => g.length);
  const sum = eligible.reduce((a, id) => a + weight(id), 0);
  let threshold = Math.pow(random(), 4) * sum;
  for (const g of groups) {
    threshold -= weight(g[0]) * g.length;
    if (threshold < 0) return g[Math.floor(random() * g.length)];
  }
  return eligible.at(-1);
}
export const commitPoint = 0.3;
export function gesture(kind, x, y, w, h) {
  if (!w || !h || kind === 'pulse') return 0;
  // Project onto the printed seam, the vertical pull or the peel diagonal.
  const travel =
    kind === 'signal'
      ? x / (w * 0.67)
      : kind === 'wild'
        ? -y / (h * 0.42)
        : kind === 'peel' && y > 0.2 * Math.abs(x)
          ? (y - 0.32 * x) / (h * 0.74)
          : 0;
  return Math.max(0, Math.min(1, travel));
}
export function breaksSeal(kind, x, y, w, h) {
  return gesture(kind, x, y, w, h) >= commitPoint;
}
export function readAlbum(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...new Set(parsed.map(canonicalSkin).filter((x) => ids.includes(x)))]
      : [];
  } catch {
    return [];
  }
}
export function seriesIndex(hash) {
  const index = series.findIndex((p) => '#' + p.id === hash);
  return index < 0 ? series.findIndex((p) => p.id === 'peel') : index;
}
