/**
 * Versioned material data, independent of output technology or Blistr business logic.
 * Units: thickness nm; direction degrees; optical depth as fraction of card width.
 */
import { prints, artDefaults } from './prints.js';
export const VERSION = 1;
export const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export const clone = (x) => JSON.parse(JSON.stringify(x));
export const MODE_NAMES = [
  'Brushed metal',
  'Опал · блискітки',
  'Thin-film interference',
  'Angle-indexed facets',
  'Ilett / directional foil',
  'Crossed microprisms',
  'Золото · рельєф',
];
export const PATTERNS = [
  'Warped S',
  'Long ribbons',
  'Cross waves',
  'Micrograin',
  'Cellular',
  'Dot mask (MIT)',
];
export const LAYERS = [
  { id: 'rim', name: 'Обрамлення', desc: 'Нерухома маска, власна оптика' },
  { id: 'field', name: 'Фольга', desc: 'Основна металева поверхня' },
  { id: 'rear', name: 'Глибинна плівка', desc: 'Окрема площина під таблетками' },
  { id: 'front', name: 'Верхня плівка', desc: 'Окрема оптична площина над таблетками' },
];
const defaults = {
  scroll: 7.5,
  kind: 0,
  pattern: 3,
  tint: '#aab5b5',
  intensity: 0.5,
  roughness: 0.38,
  density: 3.1,
  direction: 35,
  depth: 0.05,
  grain: 0.25,
  hue: 0,
  thickness: 340,
  saturation: 0.85,
  sparkles: 0.12,
  opacity: 1,
  contrast: 1,
  metallic: 0.86,
  scale: 1,
  oblique: 0.43,
  mask: 0,
};
export const region = (a = {}) => ({ ...defaults, ...a });
const satin = () => ({
  name: 'Satin · brushed aluminium',
  description: 'Анізотропне м’яке відбиття, дрібний металевий рельєф. Без обов’язкової райдуги.',
  rim: region({
    tint: '#9ca8ad',
    kind: 0,
    grain: 0.34,
    roughness: 0.32,
    intensity: 0.76,
    density: 4,
    direction: 128,
  }),
  field: region({ tint: '#bac7c4', kind: 0, roughness: 0.43, intensity: 0.72, grain: 0.35, direction: 64 }),
  rear: region({
    tint: '#d8efec',
    kind: 0,
    opacity: 0.3,
    intensity: 0.75,
    roughness: 0.24,
    depth: 0.06,
    density: 2,
    contrast: 1.1,
    grain: 0.15,
  }),
  front: region({
    mask: 0,
    tint: '#f2faff',
    kind: 0,
    opacity: 0.45,
    intensity: 0.86,
    roughness: 0.2,
    depth: 0.07,
    grain: 0.06,
    density: 1.5,
    oblique: 0.2,
  }),
  object: {
    tint: '#e7e4d9',
    wellTint: '#bdd0c8',
    plastic: 0.84,
    domeGloss: 0.96,
    domeIridescence: 0.76,
    roughness: 0.53,
    relief: 1,
    tear: '#c0ccc8',
    tearShine: 0.75,
    print: '#596e68',
    rearZ: 3.5,
    frontZ: 12,
  },
  optics: { viewClamp: 27, lag: 66 },
});
function variant(name, description, changes) {
  const s = satin();
  s.name = name;
  s.description = description;
  for (const [key, v] of Object.entries(changes)) s[key] = { ...s[key], ...v };
  return s;
}
export const PRESETS = [
  variant('Spectral depth', 'Темна оптична підкладка, фактурний опал і дві незалежні плівки.', {
    rim: {
      kind: 1,
      pattern: 0,
      tint: '#25313b',
      intensity: 1.4,
      roughness: 0.28,
      density: 3.25,
      direction: -27,
      grain: 0.17,
      hue: 0.03,
      saturation: 1,
      contrast: 1.16,
      depth: 0.006,
      oblique: 0.3,
    },
    field: {
      kind: 1,
      pattern: 1,
      tint: '#203b57',
      intensity: 1.4,
      roughness: 0.3,
      density: 2.55,
      direction: 48,
      depth: 0.17,
      grain: 0.1,
      sparkles: 1.0,
      saturation: 1.0,
      contrast: 1.08,
      oblique: 0.18,
    },
    rear: {
      kind: 1,
      pattern: 2,
      mask: 0,
      tint: '#69b7ca',
      intensity: 1.17,
      roughness: 0.33,
      density: 1.9,
      direction: 132,
      depth: 0.085,
      opacity: 0.69,
      hue: 0.32,
      sparkles: 0.52,
      oblique: 0.22,
    },
    front: {
      kind: 1,
      pattern: 1,
      mask: 1,
      tint: '#e6f8ff',
      intensity: 1.05,
      roughness: 0.2,
      density: 1.25,
      direction: -18,
      depth: 0.075,
      opacity: 0.59,
      hue: 0.2,
      sparkles: 0.24,
      oblique: 0.6,
    },
    object: {
      tint: '#ecf2f4',
      wellTint: '#a0ced6',
      plastic: 0.9,
      roughness: 0.42,
      print: '#d9edf2',
      rearZ: 3.5,
      frontZ: 12,
    },
  }),
  variant(
    'Directional · warm prism',
    'Теплий метал, вузький спектр у рамці, спрямоване перетікання кольору та незалежний контур.',
    {
      rim: {
        kind: 4,
        pattern: 0,
        tint: '#6c5430',
        intensity: 1.34,
        roughness: 0.22,
        density: 6.4,
        direction: -48,
        depth: 0.012,
        hue: 0.06,
        contrast: 1.21,
        oblique: 0.12,
      },
      field: {
        kind: 4,
        pattern: 2,
        tint: '#749074',
        intensity: 0.86,
        roughness: 0.31,
        density: 5.1,
        direction: 36,
        depth: 0.14,
        hue: 0.04,
        sparkles: 0.16,
        grain: 0.14,
        oblique: 0.5,
      },
      rear: {
        kind: 1,
        pattern: 1,
        tint: '#d7cb84',
        opacity: 0.57,
        intensity: 1.4,
        density: 2.1,
        roughness: 0.28,
        direction: -62,
        hue: 0.09,
        depth: 0.14,
      },
      front: {
        kind: 0,
        mask: 1,
        tint: '#fff5d7',
        opacity: 0.49,
        intensity: 1.07,
        roughness: 0.21,
        depth: 0.08,
      },
      object: { tint: '#eee6cc', wellTint: '#d5dfbc', tear: '#c9c1a0', print: '#273e32' },
    },
  ),
  satin(),
  variant(
    'Pearl · dielectric film',
    'Тонка діелектрична плівка: інтерференція змінюється за товщиною та кутом, без циклічної веселки.',
    {
      rim: {
        kind: 2,
        tint: '#c7ccc8',
        thickness: 410,
        intensity: 1.14,
        roughness: 0.26,
        depth: 0.01,
        hue: 0.07,
        grain: 0.13,
      },
      field: {
        kind: 2,
        tint: '#d6d1cc',
        thickness: 330,
        intensity: 0.92,
        roughness: 0.54,
        depth: 0.04,
        density: 1.6,
        grain: 0.16,
      },
      rear: {
        kind: 2,
        tint: '#d7e8e6',
        thickness: 560,
        opacity: 0.44,
        intensity: 1.0,
        roughness: 0.35,
        depth: 0.065,
      },
      front: { kind: 2, tint: '#f7f0ef', thickness: 235, opacity: 0.4, roughness: 0.25, intensity: 1.1 },
      object: { tint: '#ede5df', wellTint: '#e4dbdf' },
    },
  ),
  variant(
    'Microfacet · angle-indexed',
    'Детерміновані мікродиски вмикаються при різних напрямах. Візерунок повертається у вихідну позу.',
    {
      rim: {
        kind: 3,
        tint: '#858f9f',
        intensity: 1.2,
        roughness: 0.23,
        density: 4.2,
        scale: 1.4,
        sparkles: 0.9,
        grain: 0.1,
      },
      field: {
        kind: 3,
        tint: '#566b73',
        intensity: 1.12,
        roughness: 0.3,
        density: 2.3,
        scale: 0.9,
        sparkles: 1.1,
        saturation: 0.65,
        depth: 0.08,
      },
      rear: {
        kind: 4,
        tint: '#a7b7ce',
        pattern: 5,
        intensity: 0.78,
        opacity: 0.4,
        density: 8.1,
        depth: 0.09,
      },
      front: { kind: 0, tint: '#e3eef5', opacity: 0.34, intensity: 0.92, roughness: 0.19 },
      object: { tint: '#e3e5df', wellTint: '#becdd5', print: '#d5eff3' },
    },
  ),
  variant('Crossed prism', 'Два сімейства граток з перехресною дифракцією та різними кутами відклику.', {
    rim: {
      kind: 5,
      pattern: 0,
      tint: '#56687b',
      intensity: 1.28,
      roughness: 0.18,
      density: 8.2,
      direction: 18,
      contrast: 1.1,
    },
    field: {
      kind: 5,
      pattern: 2,
      tint: '#a4b1bf',
      intensity: 1.06,
      roughness: 0.27,
      density: 5.5,
      direction: 45,
      depth: 0.082,
      saturation: 0.8,
    },
    rear: {
      kind: 1,
      pattern: 2,
      tint: '#dae7ee',
      opacity: 0.48,
      intensity: 0.76,
      roughness: 0.3,
      density: 2.75,
      direction: -40,
      hue: 0.42,
    },
    front: {
      kind: 5,
      tint: '#d6e8ff',
      opacity: 0.31,
      intensity: 1.15,
      roughness: 0.23,
      density: 4.2,
      direction: -45,
    },
    object: { tint: '#e2e6ea', wellTint: '#bbcfdf' },
  }),
  variant(
    'Cellular · refractive',
    'Золоті відблиски на осередках; органічний рельєф, незалежне лагування оптики.',
    {
      rim: {
        kind: 6,
        pattern: 4,
        tint: '#314341',
        intensity: 1.3,
        roughness: 0.21,
        density: 7.5,
        direction: 28,
        hue: 0.43,
      },
      field: {
        kind: 6,
        pattern: 4,
        tint: '#42615c',
        intensity: 1.07,
        roughness: 0.3,
        density: 5.5,
        depth: 0.13,
        direction: 55,
        hue: 0.18,
        sparkles: 0.18,
      },
      rear: {
        kind: 1,
        pattern: 0,
        tint: '#9abcac',
        opacity: 0.57,
        intensity: 1,
        density: 2.2,
        direction: 125,
        hue: 0.41,
        depth: 0.14,
      },
      front: { kind: 2, tint: '#cdd5c6', opacity: 0.37, intensity: 0.94, thickness: 445, depth: 0.065 },
      object: { tint: '#dfe7d6', wellTint: '#b2c8bd', print: '#dcece1' },
      optics: { lag: 105 },
    },
  ),
  variant(
    'Graphite · narrow specular',
    'Темний сатин з вузьким білим відблиском та делікатною захисною плівкою.',
    {
      rim: {
        kind: 0,
        tint: '#49555b',
        intensity: 1.16,
        roughness: 0.18,
        metallic: 1,
        grain: 0.54,
        direction: 30,
      },
      field: {
        kind: 0,
        tint: '#536168',
        intensity: 1.05,
        roughness: 0.27,
        metallic: 0.92,
        grain: 0.38,
        direction: 30,
      },
      rear: { kind: 0, tint: '#bdd0d6', opacity: 0.23, roughness: 0.28, depth: 0.06 },
      front: { kind: 0, tint: '#e7f8ff', opacity: 0.47, intensity: 1.14, roughness: 0.18, depth: 0.09 },
      object: { tint: '#eceee8', wellTint: '#a7bdc1', tear: '#a0b0b6', print: '#e6edec' },
    },
  ),
  variant(
    'Prism · neutral laminate',
    'Світле металеве поле, вузька опалова рамка, спектральні плівки. Тест адаптації, не остаточний стиль.',
    {
      rim: {
        kind: 1,
        pattern: 0,
        tint: '#819296',
        intensity: 1.26,
        roughness: 0.25,
        density: 3.45,
        depth: 0.006,
        direction: -34,
        hue: 0.02,
        saturation: 0.9,
        contrast: 1.12,
        oblique: 0.16,
      },
      field: {
        kind: 0,
        tint: '#b1c0be',
        roughness: 0.32,
        intensity: 0.93,
        grain: 0.25,
        metallic: 0.92,
        direction: 43,
      },
      rear: {
        kind: 1,
        pattern: 1,
        tint: '#a3d8d9',
        mask: 0,
        opacity: 0.49,
        intensity: 1.12,
        roughness: 0.25,
        density: 2.15,
        direction: 48,
        depth: 0.14,
        hue: 0.13,
        oblique: 0.36,
        saturation: 0.8,
      },
      front: {
        kind: 1,
        pattern: 2,
        tint: '#e2f4ef',
        mask: 1,
        opacity: 0.62,
        intensity: 1.02,
        roughness: 0.18,
        density: 1.38,
        direction: -46,
        depth: 0.11,
        hue: 0.35,
        oblique: 0.43,
        saturation: 0.75,
      },
      object: {
        tint: '#e7e4d9',
        wellTint: '#c1d8d4',
        plastic: 0.92,
        roughness: 0.5,
        relief: 1,
        tear: '#bacac4',
        tearShine: 0.91,
        print: '#435b54',
        rearZ: 3.5,
        frontZ: 12,
      },
    },
  ),
];
// Source values from Daniel Ilett's Unity materials (MIT). Color, coating
// masks and surrounding surfaces are adapted for the Blistr geometry.
const border = { kind: 4, direction: 45, density: 5, hue: 0, scroll: 0, intensity: 0.75 };
const interior = { kind: 4, direction: 90, density: 4, hue: 0.25, scroll: 1, intensity: 0.75 };
const foreground = { kind: 4, direction: 45, density: 4, hue: 0, scroll: 3, intensity: 0.1 };
PRESETS.push(
  variant(
    'Ilett · Card Border',
    'Адаптація CardBorder2.mat. Діагональна фольга на рамці, холодний сатин у центрі.',
    {
      rim: { ...border, tint: '#33485e', pattern: 1, roughness: 0.14 },
      field: { tint: '#7f9ba9', direction: -64 },
      front: { mask: 3, opacity: 0.67 },
      rear: { opacity: 0.12 },
    },
  ),
  variant(
    'Ilett · Card Interior',
    'Адаптація CardInterior.mat. Вертикальна фаза і точкова маска на темній основі.',
    {
      rim: { tint: '#b6ad93' },
      field: { ...interior, tint: '#342f48', pattern: 5, scale: 1.75 },
      rear: { ...interior, pattern: 2, mask: 2, opacity: 0.62 },
      front: { opacity: 0.19 },
      object: { print: '#efe8d8' },
    },
  ),
  variant(
    'Ilett · Foreground',
    'Адаптація GooseCardArtworkFG.mat. Делікатне покриття поверх теплих перламутрових граней.',
    {
      rim: { tint: '#977053', roughness: 0.21 },
      field: { kind: 2, tint: '#bd9580', thickness: 510 },
      rear: { opacity: 0.17 },
      front: { ...foreground, pattern: 1, opacity: 0.93, mask: 1 },
      object: { tint: '#fff1d9' },
    },
  ),
);
function illustrated(id, name, description, changes) {
  return { ...variant(name, description, changes), art: id, artOpacity: 0.91, artDepth: 0.72 };
}
PRESETS.push(
  illustrated('surge', 'Surge · Хвиля', 'Перламутрова піна на бірюзовому гребені хвилі.', {
    rim: { ...border, tint: '#c19858', roughness: 0.22 },
    field: { tint: '#16424b' },
    rear: { kind: 1, pattern: 1, opacity: 0.42, direction: 32, depth: 0.17, density: 1.8, saturation: 0.68 },
    front: { mask: 1, opacity: 0.42 },
    object: { print: '#fff4d6', tint: '#fff2dd', wellTint: '#b6d6d4' },
  }),
  illustrated(
    'aurora',
    'Aurora · Полярне сяйво',
    'Зоряне небо й гірське озеро. Мікрограні ловлять світло між спектральними стрічками.',
    {
      rim: { kind: 1, pattern: 0, tint: '#45568a', density: 2.8, intensity: 1.3 },
      field: { tint: '#182d4e' },
      rear: { kind: 3, opacity: 0.52, mask: 2, sparkles: 1.2, density: 3.4 },
      front: { kind: 1, pattern: 1, mask: 1, direction: -40, opacity: 0.44, depth: 0.15, hue: 0.46 },
      object: { print: '#e1fdff', tint: '#e4f0fa', wellTint: '#98c9d4', domeIridescence: 0.94 },
    },
  ),
  illustrated(
    'bloom',
    'Bloom · Шовк',
    'Півонії на лаковому тлі. Перламутровий край і вузький відблиск уздовж пелюсток.',
    {
      rim: { kind: 2, thickness: 390, tint: '#e5bba0' },
      field: { tint: '#742439' },
      rear: { kind: 2, thickness: 280, opacity: 0.34, mask: 3 },
      front: { ...interior, opacity: 0.33, pattern: 0, mask: 2 },
      object: { tint: '#f8e8db', print: '#ffedde', wellTint: '#dfb5b1', domeIridescence: 0.42 },
    },
  ),
);
export const tiers = ['Common', 'Uncommon', 'Rare', 'Ultra Rare', 'Secret Rare'];
export const firstTier = PRESETS.length;
PRESETS.push(
  variant('Common · Linen', 'Матовий алюміній із широким розсіяним світлом.', {
    field: { tint: '#a4b1b8', grain: 0.65, roughness: 0.72, intensity: 0.36, sparkles: 0 },
    rim: { tint: '#64727d', intensity: 0.42 },
    rear: { opacity: 0.12 },
    front: { opacity: 0.16 },
    object: { domeIridescence: 0.07, domeGloss: 0.64 },
  }),
  variant('Uncommon · Pearl', 'Перламутрова оболонка змінює тон при повороті.', {
    field: { kind: 2, tint: '#97b5b0', thickness: 450, roughness: 0.47, intensity: 0.94 },
    rim: { kind: 2, tint: '#879692', thickness: 295 },
    rear: { kind: 2, thickness: 630, opacity: 0.31 },
    front: { opacity: 0.26 },
    object: { domeIridescence: 0.49 },
  }),
  variant('Rare · Arctic', 'Крижаний опал. Світло ковзає по фактурі фольги й окремо по куполах.', {
    field: {
      kind: 1,
      tint: '#325476',
      grain: 0.22,
      intensity: 1.28,
      pattern: 1,
      depth: 0.06,
      direction: 32,
      density: 3.1,
      saturation: 1.25,
      roughness: 0.34,
    },
    rim: { kind: 1, tint: '#819eac', pattern: 2, direction: -40, intensity: 1.35 },
    rear: { kind: 3, opacity: 0.45, intensity: 0.95, depth: 0.055 },
    front: { kind: 1, pattern: 2, direction: 135, opacity: 0.42, intensity: 0.84 },
    object: { domeIridescence: 0.98, print: '#d1e4ff', wellTint: '#9fcddd' },
  }),
  variant('Ultra Rare · Cosmos', 'Мікрограні спалахують під різними кутами на чорнильній основі.', {
    field: { kind: 3, tint: '#383250', intensity: 1.22, roughness: 0.19, sparkles: 1.16, depth: 0.01 },
    rim: { kind: 4, tint: '#8c7c95', pattern: 1, intensity: 1.05 },
    rear: {
      kind: 1,
      tint: '#8273a8',
      pattern: 2,
      direction: -52,
      density: 3.7,
      intensity: 1.5,
      opacity: 0.83,
      saturation: 1.43,
    },
    front: { kind: 3, mask: 3, opacity: 0.66, sparkles: 1.2 },
    object: { print: '#ecdfff', wellTint: '#acadcc' },
  }),
  variant('Secret Rare · Aurum', 'Вибіркове золоте тиснення та дві площини відбиття.', {
    field: {
      kind: 6,
      tint: '#835123',
      pattern: 4,
      density: 2.08,
      direction: 41,
      intensity: 1.3,
      roughness: 0.22,
    },
    rim: { kind: 6, tint: '#bf9046', density: 2.5, intensity: 1.12, direction: -27 },
    rear: { kind: 4, pattern: 5, tint: '#ffc660', opacity: 0.56, density: 5, scroll: 3 },
    front: { kind: 6, pattern: 4, opacity: 0.55, intensity: 1.1, direction: 139, density: 1.6 },
    object: { tint: '#fff3df', print: '#ffecbc', wellTint: '#e0bd88', domeIridescence: 0.56 },
  }),
);
export const firstCharacter = PRESETS.length;
for (const [id, index, description, finish] of [
  ['hinode', 17, 'Багряне сонце над хребтом. Золотий друк на смугах хмар.', 0],
  ['amalfi', 19, 'Тераси над морем. Сатиновий лак і теплий блиск лимонів.', 1],
  ['neon', 18, 'Нічна злива. Неон на мокрому асфальті й холодний хром.', 2],
]) {
  const preset = clone(PRESETS[index]);
  const p = prints.find((x) => x.id === id);
  Object.assign(preset, {
    name: p.name,
    art: id,
    artDepth: 0.93,
    artOpacity: 1,
    description,
    artLayers: { ...artDefaults, finish },
  });
  preset.front.opacity = 0.21;
  preset.rear.opacity = 0.46;
  preset.rim.tint = p.color;
  PRESETS.push(preset);
}
export const firstSkin = PRESETS.length;
export const designs = [
  [
    'Carbon',
    'Вуглецеве плетіння й тонка сигнальна смуга. На куполах майже безбарвний лак.',
    7,
    '#22252b',
    '#ccf94b',
    0.08,
  ],
  ['Atlas', 'Топографічні лінії на титані. Вузький бічний відблиск.', 15, '#586965', '#bfd2c9', 0.23],
  ['Kintsugi', 'Золоті шви на синій глазурі з перламутровими гніздами.', 16, '#182d48', '#dfb557', 0.45],
  ['Kyoto', 'Хвилі синього кобальту на сатиновій порцеляні.', 2, '#d7e5df', '#38569d', 0.25],
  ['Orbit', 'Сузір’я на темній фользі з кутовими мікрогранями.', 18, '#211d42', '#a89bde', 0.88],
  ['Echo', 'Концентричне гравіювання та крижана спектральна пляма.', 17, '#296c78', '#b7f5de', 1],
  ['Metro', 'Рельєфна схема перетинів на темному алюмінії.', 7, '#16262d', '#ff7859', 0.23],
  [
    'Opaline',
    'Порцеляна зі срібними віялами й тонким інтерференційним покриттям.',
    16,
    '#a8b9cf',
    '#e7fbff',
    0.63,
  ],
  ['Dune', 'Косе тиснення на піщаному сатині.', 2, '#b38968', '#fae3c2', 0.1],
  ['Deco', 'Золоті арки на чорному лаку.', 19, '#181413', '#ffbe65', 0.42],
  ['Helix', 'Спіральне гравіювання на фіолетовому титані.', 18, '#382951', '#d1adff', 0.95],
];
for (const [i, [name, description, base, tint, edge, domeIridescence]] of designs.entries()) {
  const s = clone(PRESETS[base]);
  Object.assign(s, { name, description, engraving: i + 1 });
  Object.assign(s.field, { tint, direction: [43, 118, 20, 76, -40, 35, 60, -52, 33, 12, -82][i] });
  Object.assign(s.rim, { tint: edge, roughness: 0.27 });
  Object.assign(s.object, { domeIridescence, wellTint: edge, print: i === 3 ? '#143776' : '#fafbfd' });
  if (i === 2) {
    s.field.intensity = 0.32;
    s.rear.opacity = 0.21;
    s.front.opacity = 0.19;
  }
  if (i === 0) {
    s.rim.kind = 0;
    s.rim.intensity = 0.53;
    s.front.opacity = 0.25;
  }
  PRESETS.push(s);
}
PRESETS.push(
  illustrated('hana', 'Hanami', 'Пелюстки сакури на малахіті з тонкою золотою сіткою.', {
    field: { tint: '#124c44', kind: 3 },
    rim: { tint: '#ffa4bd' },
    front: { opacity: 0.18 },
    rear: { opacity: 0.25 },
  }),
);
PRESETS.push(
  illustrated('eclipse', 'Umbra', 'Сонячна корона з мідним контуром на фіолетовому небі.', {
    field: { tint: '#3d1937', kind: 4 },
    rim: { tint: '#ff9258' },
    front: { opacity: 0.18 },
    rear: { opacity: 0.25 },
  }),
);
// Save IDs 36–39 are permanent, including for previously completed series.
const bonuses = ['Jade Circuit', 'Sunset Atelier', 'Supernova', 'Porcelain No. 4'];
for (const [i, title] of ['Signal', 'Voyage', 'Pulse', 'Peel'].entries()) {
  const b = clone(PRESETS[[23, 20, 27, 25][i]]);
  b.name = bonuses[i];
  b.rim.tint = ['#80edc1', '#ffe69c', '#feadff', '#fff3ba'][i];
  b.field.tint = ['#0d554a', '#6a3a38', '#402473', '#3279ab'][i];
  b.engraving = [7, 0, 11, 8][i];
  b.front.opacity = 0.32;
  b.description = 'Ексклюзив серії ' + title;
  PRESETS.push(b);
}
// 40–43. Independent metallic separations and film optics for each print.
for (const [id, name, description, finish, depth, settings, layers] of [
  [
    'waveform',
    'Waveform',
    'Хромовані хвилі, металеві поділки й лазурна дифракція на графіті.',
    2,
    0.76,
    {
      rim: { kind: 0, tint: '#88cbd5', roughness: 0.2, direction: -40, intensity: 1.04 },
      field: { kind: 4, pattern: 5, tint: '#101c27', density: 4, scroll: 3, intensity: 0.73 },
      rear: { kind: 4, tint: '#4587cb', mask: 1, pattern: 2, density: 4, direction: -33, opacity: 0.38 },
      front: { kind: 0, tint: '#d7faff', direction: 42, opacity: 0.34, roughness: 0.17 },
      object: { wellTint: '#78a3b2', domeIridescence: 0.38, domeGloss: 0.96, print: '#d1f6fc' },
    },
    { metal: 0.53, prism: 0.85, pearl: 0.95, near: 0.27 },
  ],
  [
    'porto',
    'Porto',
    'Вечір над Дору. Золоті троси мосту, перламутрова вода і теракотові дахи.',
    1,
    1,
    {
      rim: { kind: 6, tint: '#db9a50', intensity: 1.13, roughness: 0.28, pattern: 4 },
      field: { kind: 0, tint: '#275263', grain: 0.27 },
      rear: { kind: 2, tint: '#528fae', thickness: 475, mask: 3, opacity: 0.34 },
      front: { kind: 2, tint: '#f9edda', thickness: 270, mask: 1, opacity: 0.19 },
      object: { wellTint: '#e6bc8c', domeIridescence: 0.27, print: '#ffecb8', tint: '#ffeed8' },
    },
    { metal: 0.94, prism: 0.38, pearl: 0.85, near: 0.38 },
  ],
  [
    'aphelion',
    'Aphelion',
    'Кільця планети на темному небі. Тонкі мікрограні спалахують під різними кутами.',
    3,
    0.96,
    {
      rim: { kind: 2, tint: '#bdb5ec', thickness: 525, intensity: 1.1 },
      field: { kind: 3, tint: '#232146', intensity: 1.24, sparkles: 1.08 },
      rear: { kind: 3, tint: '#af92eb', mask: 2, opacity: 0.62, sparkles: 0.95 },
      front: { kind: 5, pattern: 4, tint: '#c0b9ff', direction: 18, mask: 3, opacity: 0.4, density: 2.5 },
      object: { wellTint: '#aa95d5', domeIridescence: 0.98, domeGloss: 0.84, print: '#e7dbff' },
    },
    { metal: 0.89, prism: 0.98, pearl: 0.68, near: 0.92 },
  ],
  [
    'ginkgo',
    'Ginkgo',
    'Мідне листя з вибірковим золотим тисненням на зеленому лаку.',
    0,
    0.84,
    {
      rim: { kind: 6, tint: '#cfa961', intensity: 1.18, density: 2.6, pattern: 4 },
      field: { kind: 2, tint: '#122f2a', thickness: 340, intensity: 0.45 },
      rear: { kind: 6, tint: '#d18230', opacity: 0.23, mask: 1, density: 1.6 },
      front: { kind: 0, tint: '#ffedd7', opacity: 0.27, roughness: 0.21, direction: -61 },
      object: {
        wellTint: '#a2b493',
        tint: '#ffefdb',
        domeIridescence: 0.19,
        domeGloss: 0.92,
        print: '#f8e2ae',
      },
    },
    { metal: 1, prism: 0.26, pearl: 0.36, near: 0.22 },
  ],
]) {
  PRESETS.push({
    ...illustrated(id, name, description, settings),
    artOpacity: 0.99,
    artDepth: depth,
    artLayers: { ...artDefaults, ...layers, finish },
  });
}
export const stack = ['front', 'rear', 'art', 'field', 'rim'];
export function visibleStyle(style, solo = 'all') {
  const s = clone(style);
  for (const id of stack) {
    if (s.removed.includes(id) || s.hidden.includes(id) || (solo !== 'all' && id !== solo)) {
      if (id === 'art') s.art = '';
      else s[id].disabled = true;
    }
  }
  return s;
}
const limits = {
  scroll: [0, 12],
  kind: [0, 6],
  pattern: [0, 5],
  intensity: [0, 1.75],
  roughness: [0.07, 1],
  density: [0.2, 12],
  direction: [-180, 180],
  depth: [0, 0.28],
  grain: [0, 1],
  hue: [0, 1],
  thickness: [60, 830],
  saturation: [0, 1.5],
  sparkles: [0, 1.3],
  opacity: [0, 1],
  contrast: [0.5, 1.8],
  metallic: [0, 1],
  scale: [0.5, 3],
  oblique: [0, 1],
  mask: [0, 3],
};
export const numericLimits = limits;
const validHex = (s, d) => (typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s) ? s : d);
const finite = (x, d, lo, hi) => (typeof x === 'number' && Number.isFinite(x) ? clamp(x, lo, hi) : d);
export function sanitizeStyle(input) {
  if (!input || typeof input !== 'object') throw Error('Потрібен JSON об’єкт стилю');
  if (input.version !== undefined && input.version !== VERSION) throw Error('Несумісна версія схеми');
  const base = satin();
  const s = {
    version: VERSION,
    name: String(input.name ?? 'My material').slice(0, 64),
    description: String(input.description ?? '').slice(0, 300),
  };
  for (const { id } of LAYERS) {
    const x = input[id] || {},
      d = base[id],
      out = { tint: validHex(x.tint, d.tint) };
    for (const [key, [lo, hi]] of Object.entries(limits)) {
      let v = finite(x[key], d[key], lo, hi);
      out[key] = key === 'kind' || key === 'pattern' || key === 'mask' ? Math.round(v) : v;
    }
    s[id] = out;
  }
  s.removed = stack.filter((id) => Array.isArray(input.removed) && input.removed.includes(id));
  s.hidden = stack.filter(
    (id) => !s.removed.includes(id) && Array.isArray(input.hidden) && input.hidden.includes(id),
  );
  s.artLayers = {};
  for (const [key, d] of Object.entries(artDefaults)) {
    const value = input.artLayers?.[key];
    s.artLayers[key] =
      key === 'caption'
        ? value !== false
        : key === 'finish'
          ? Math.round(finite(value, d, 0, 3))
          : finite(value, d, 0, 1);
  }
  s.engraving = Math.round(finite(input.engraving, 0, 0, designs.length));
  s.engravingOpacity = finite(input.engravingOpacity, 0.85, 0, 1);
  s.backdrop = prints.find((p) => !p.scene && p.id === input.backdrop)?.id ?? '';
  const migrated = { vesper: 'hinode', pyra: 'amalfi', nami: 'neon', koi: 'surge' }[input.art] ?? input.art;
  s.art = prints.find((p) => p.id === migrated)?.id ?? '';
  s.artOpacity = finite(input.artOpacity, 0.91, 0, 1);
  s.artDepth = finite(input.artDepth, 0.72, 0, 1);
  const obj = input.object || {},
    d = base.object;
  s.object = {
    tint: validHex(obj.tint, d.tint),
    wellTint: validHex(obj.wellTint, d.wellTint),
    tear: validHex(obj.tear, d.tear),
    print: validHex(obj.print, d.print),
    plastic: finite(obj.plastic, d.plastic, 0, 1),
    domeGloss: finite(obj.domeGloss, d.domeGloss, 0, 1),
    domeIridescence: finite(obj.domeIridescence, d.domeIridescence, 0, 1),
    roughness: finite(obj.roughness, d.roughness, 0, 1),
    relief: finite(obj.relief, d.relief, 0.65, 1.2),
    tearShine: finite(obj.tearShine, d.tearShine, 0, 1),
    rearZ: finite(obj.rearZ, d.rearZ, 1.5, 5),
    frontZ: finite(obj.frontZ, d.frontZ, 8, 16),
  };
  s.optics = {
    exposure: finite(input.optics?.exposure, 1, 0.45, 1.1),
    viewClamp: finite(input.optics?.viewClamp, 27, 12, 34),
    lag: finite(input.optics?.lag, 66, 20, 190),
  };
  return s;
}
export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
export function packed(m) {
  return new Float32Array([
    ...rgb(m.tint),
    m.kind,
    m.intensity,
    m.roughness,
    m.density,
    (m.direction * Math.PI) / 180,
    m.depth,
    m.grain,
    m.hue,
    m.kind === 4 ? m.scroll : (m.thickness - 60) / 770,
    m.saturation,
    m.sparkles,
    m.disabled ? -1 : m.opacity,
    m.contrast,
    m.metallic,
    m.pattern,
    m.scale,
    m.oblique,
  ]);
}
export function viewVector(x, y, limit = 28) {
  x = (clamp(x, -limit, limit) * Math.PI) / 180;
  y = (clamp(y, -limit, limit) * Math.PI) / 180;
  return [-Math.sin(y) * Math.cos(x), Math.sin(x), Math.cos(x) * Math.cos(y)];
}
