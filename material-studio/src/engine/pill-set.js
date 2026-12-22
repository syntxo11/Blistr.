// Length and diameter use the existing Blistr pocket unit. A profile describes
// the press, coating or fill, independently of the colour selected in the lab.
export const families = [
  {
    name: 'Кругла',
    seat: 'round',
    model: 3,
    forms: [
      ['round', 'Класична', 0.72, 0.72, 'ivory', 'original'],
      ['compressed', 'Пресована', 0.79, 0.79, 'ivory', 'chalk'],
      ['dragee', 'Драже', 0.57, 0.57, 'coral', 'sugar'],
      ['layered', 'Двошарова', 0.71, 0.71, 'sage', 'layers'],
    ],
  },
  {
    name: 'Довгаста',
    seat: 'oblong',
    model: 4,
    forms: [
      ['oblong', 'Овальна', 0.79, 0.51, 'ivory', 'original'],
      ['caplet', 'Каплета', 0.83, 0.355, 'blue', 'film'],
      ['mineral', 'З вкрапленнями', 0.81, 0.5, 'honey', 'pressed'],
      ['almond', 'Мигдалеподібна', 0.76, 0.43, 'coral', 'almond'],
    ],
  },
  {
    name: 'Капсула',
    seat: 'capsule',
    model: 2,
    forms: [
      ['capsule', 'Двоколірна', 0.8, 0.45, 'coral', 'original'],
      ['solid', 'Одноколірна', 0.83, 0.36, 'sage', 'solid'],
      ['granules', 'Гранули', 0.84, 0.406, 'blue', 'beads'],
      ['powder', 'Порошок', 0.755, 0.4, 'ivory', 'powder'],
    ],
  },
  {
    name: 'Softgel',
    seat: 'softgel',
    model: 0,
    forms: [
      ['softgel', 'Овальна', 0.745, 0.477, 'honey', 'gel'],
      ['oil', 'Олійна', 0.827, 0.353, 'honey', 'oil'],
      ['pearl', 'Перлина', 0.57, 0.57, 'coral', 'pearl'],
      ['milky', 'Молочна', 0.724, 0.546, 'ivory', 'milky'],
    ],
  },
];
export const forms = families.flatMap(({ name, seat, model, forms }, family) =>
  forms.map(([id, label, length, width, tint, profile], variant) => ({
    name,
    seat: id === 'pearl' ? 'round' : seat,
    model,
    family,
    variant,
    id,
    label,
    length,
    width,
    tint,
    profile,
    aspect:
      id === 'pearl'
        ? 1
        : { round: 1, oblong: 0.68 / 0.97, capsule: 0.65 / 0.98, softgel: 0.68 / 0.96 }[seat],
  })),
);
export const colorNames = {
  ivory: 'Айворі',
  coral: 'Корал',
  sage: 'Шавлія',
  blue: 'Блакитний',
  honey: 'Мед',
};
export function selection(data) {
  const valid = (key, max, fallback = 0) =>
    Number.isInteger(data?.[key]) && data[key] >= 0 && data[key] <= max ? data[key] : fallback;
  const model = forms.findIndex((f) => f.id === data?.id);
  return {
    model:
      model < 0
        ? valid(
            'model',
            forms.length - 1,
            forms.findIndex((f) => f.id === 'softgel'),
          )
        : model,
    colors: forms.map((f, i) => {
      const picked = data?.colors?.[i];
      return typeof picked === 'string' && Object.hasOwn(colorNames, picked) ? picked : f.tint;
    }),
    detailed: data?.detailed === true,
    skin: valid('skin', 5),
    tear: valid('tear', 3),
    depth: valid('depth', 135, 100),
  };
}
// The old grid used three cells per row and a single tint per family.
// Removed geometric variants return to the corresponding classic model.
export function fromPrevious(data) {
  const row =
    Number.isInteger(data?.model) && data.model >= 0 && data.model < 12 ? Math.floor(data.model / 3) : 3;
  return selection({
    ...data,
    id: families[row].seat,
    colors: forms.map((f) => (f.variant ? f.tint : data?.colors?.[f.family])),
  });
}
