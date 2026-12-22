// Fixed pools, no currency, timers, medication events or repeat penalties.
export const series = [
  {
    id: 'signal',
    title: 'Signal',
    accent: '#d4ff37',
    type: 'Технічна серія',
    hint: 'Проведи вправо вздовж шва',
    items: [15, 7, 23, 24, 29, 2, 5, 4, 9],
  },
  {
    id: 'wild',
    title: 'Voyage',
    accent: '#ffac75',
    type: 'Арт-серія',
    hint: 'Потягни вгору, щоб витягнути скін',
    items: [12, 13, 14, 20, 21, 22, 34, 35, 26],
  },
  {
    id: 'pulse',
    title: 'Pulse',
    accent: '#d6afff',
    type: 'Призматична серія',
    hint: 'Торкнися кристала 4 рази',
    items: [27, 28, 17, 18, 19, 0, 6, 8, 33],
  },
  {
    id: 'peel',
    title: 'Peel',
    accent: '#9bf4d8',
    type: 'Серія Blistr',
    hint: 'Зніми плівку від кутика вниз',
    items: [1, 3, 10, 11, 16, 25, 30, 31, 32],
  },
];
export const ids = series.flatMap((s) => s.items);
export const grades = ['Базовий', 'Особливий', 'Рідкісний', 'Епічний', 'Легендарний'];
export const colors = ['#cbd1d7', '#87e3ae', '#81c9ff', '#cca0ff', '#ffc869'];
export const grade = (id) =>
  [
    3, 1, 0, 1, 2, 2, 3, 0, 1, 4, 2, 3, 1, 2, 1, 0, 1, 2, 3, 4, 3, 2, 3, 1, 2, 3, 0, 2, 1, 3, 2, 0, 4, 3, 2,
    4,
  ][id];
export const weight = (id) => [8, 5, 3, 2, 1][grade(id)];
export function draw(pool, owned, random = Math.random) {
  const missing = pool.filter((x) => !owned.includes(x));
  const choices = missing.length ? missing : pool.filter((x) => x !== owned.at(-1));
  let threshold = random() * choices.reduce((a, id) => a + weight(id), 0);
  for (const id of choices) if ((threshold -= weight(id)) < 0) return id;
  return choices.at(-1);
}
export const gesture = (id, x, y, w, h) =>
  Math.max(
    0,
    Math.min(
      1,
      id === 'signal' ? x / (w * 0.67) : id === 'peel' ? (y - 0.32 * x) / (h * 0.74) : -y / (h * 0.42),
    ),
  );
export function readAlbum(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? [...new Set(parsed.filter((x) => ids.includes(x)))] : [];
  } catch {
    return [];
  }
}
export function seriesIndex(hash) {
  const index = series.findIndex((p) => '#' + p.id === hash);
  return index < 0 ? series.findIndex((p) => p.id === 'peel') : index;
}
