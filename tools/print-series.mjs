// Original artwork, print and foil separations. Run from repository root.
// Requires Inkscape and ImageMagick. Then run node tools/bake-masks.mjs.
import { execFileSync as exec } from 'node:child_process';
const W = 800,
  H = 1120,
  rep = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
let seed = 730;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const path = (d, c = 'none', s = 'none', w = 1, a = 1) =>
  '<path d="' + d + '" fill="' + c + '" stroke="' + s + '" stroke-width="' + w + '" opacity="' + a + '"/>';
const dot = (x, y, r, f, s = 'none', w = 1, a = 1) =>
  '<circle cx="' +
  x +
  '" cy="' +
  y +
  '" r="' +
  r +
  '" fill="' +
  f +
  '" stroke="' +
  s +
  '" stroke-width="' +
  w +
  '" opacity="' +
  a +
  '"/>';
const box = (x, y, w, h, c, a = 1) =>
  '<rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" fill="' +
  c +
  '" opacity="' +
  a +
  '"/>';
const group = (tf, body, a = 1) => '<g transform="' + tf + '" opacity="' + a + '">' + body + '</g>';
const L = (d, c, w = 1, a = 1) => path(d, 'none', c, w, a);
const star = (x, y, r, c) =>
  group(
    'translate(' + x + ' ' + y + ') scale(' + r / 10 + ')',
    path('M0 -13Q.8 -1 9 0Q1 1 0 13Q-1 1 -9 0Q-1 -1 0 -13', c),
  );
const gradient = (id, colors, radial = false) => {
  const tag = radial ? 'radialGradient' : 'linearGradient',
    dir = radial ? 'cx=".32" cy=".2" r=".8"' : 'x1="0" x2=".28" y1="0" y2="1"';
  return (
    '<' +
    tag +
    ' id="' +
    id +
    '" ' +
    dir +
    '>' +
    rep(
      colors.length,
      (i) => '<stop offset="' + i / (colors.length - 1) + '" stop-color="' + colors[i] + '"/>',
    ) +
    '</' +
    tag +
    '>'
  );
};
const gold = '#f9c572',
  ivory = '#fff4cc',
  ink = '#10182b';
function render(id, defs, sky, main, metal) {
  const front = main + metal,
    svg = (body) =>
      '<svg width="800" height="1120" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1120" stroke-linejoin="round" stroke-linecap="round"><defs>' +
      defs +
      '</defs>' +
      body +
      '</svg>';
  for (const [key, body] of [
    ['-sky', sky],
    ['-front', front],
    ['-metal', metal],
    ['', sky + front],
  ]) {
    const png = exec('inkscape', ['--pipe', '--export-type=png', '--export-filename=-'], {
      input: svg(body),
      maxBuffer: 8000000,
    });
    exec(
      'convert',
      ['png:-', '-quality', key ? '94' : '87', '-strip', 'src/assets/art/' + id + key + '.webp'],
      { input: png },
    );
  }
}
{
  const defs =
    gradient('back', ['#060e19', '#123348', '#070d1d', '#101931']) +
    gradient('mesh', ['#7ffff8', '#1ca5ae', '#a4fff9', '#538bff', '#9b6ee4', '#74fff5']);
  const sky =
    box(0, 0, W, H, 'url(#back)') +
    rep(36, (i) => L('M0 ' + i * 32 + 'h800M' + i * 32 + ' 0v1120', '#77d2e7', 1, 0.21)) +
    rep(224, (i) => dot((i % 14) * 64, Math.floor(i / 14) * 64, 1.8, '#9bfeff')) +
    rep(4, (i) => dot(396, 551, 206 + i * 94, 'none', '#85b6ef', 1.5, 0.4)) +
    rep(180, (i) =>
      group('rotate(' + 2 * i + ' 396 551)', L('M396 195v' + (i % 5 === 0 ? 19 : 7), '#abf7ff', 1.6, 0.68)),
    );
  function thread(i) {
    const t = i / 64;
    return (
      'M-60 ' +
      (220 + 640 * t) +
      ' C160 ' +
      (1050 - 1380 * t) +
      ' 388 ' +
      (30 + 1550 * t) +
      ' 570 ' +
      (300 + 450 * t) +
      ' S780 ' +
      (120 - 130 * t) +
      ' 910 ' +
      (350 + 660 * t)
    );
  }
  const mesh = rep(65, (i) => L(thread(i), 'url(#mesh)', i % 8 === 0 ? 4 : 2.1, 0.94));
  const satellite = group(
    'translate(393 538) rotate(-33)',
    rep(
      20,
      (i) =>
        '<ellipse rx="' +
        (286 + 6 * i) +
        '" ry="' +
        (90 + 1.9 * i) +
        '" fill="none" stroke="#90d5ff" stroke-width="1.7" opacity=".6"/>',
    ),
  );
  const metal =
    L(thread(5), gold, 3) +
    L(thread(59), gold, 3) +
    rep(12, (i) => group('rotate(' + 30 * i + ' 396 551)', path('M387 182L396 201L405 182Z', gold))) +
    star(107, 741, 24, ivory) +
    star(625, 227, 29, ivory);
  render('waveform', defs, sky, satellite + mesh, metal);
}
{
  const defs =
    gradient('sky', ['#164173', '#4792af', '#ffc585', '#ff8252', '#fa6852']) +
    gradient('river', ['#ff9876', '#2c9b9f', '#18506f', '#112843']);
  const sun =
    dot(548, 328, 171, '#ffe79d') + rep(4, (i) => dot(548, 328, 176 + i * 9, 'none', ivory, 1.5, 0.86));
  const cloud = rep(26, (i) => {
    let x = rnd() * 850 - 80,
      y = 102 + rnd() * 332;
    return L('M' + x + ' ' + y + 'h' + (40 + rnd() * 240), ivory, rnd() * 9 + 2, 0.63);
  });
  const city = rep(5, (j) =>
    rep(22, (i) => {
      let x = i * 45 - j * 13 - 55,
        y = 370 + 72 * j - 95 * Math.cos(0.009 * x) + rnd() * 55,
        w = 43 + rnd() * 31,
        h = 180;
      const c = ['#ffdcac', '#e68b66', '#fcbb6f', '#94c4c6', '#f5e1b4', '#ab5260'][Math.floor(rnd() * 6)];
      return group(
        'translate(' + x + ' ' + y + ')',
        box(0, 0, w, h, c) +
          box(w * 0.7, 0, w * 0.3, h, '#4e3154', 0.51) +
          path('M-3 0L12 -21H' + (w - 12) + 'L' + (w + 4) + ' 0Z', '#ad3c37', '#692d3b', 2) +
          L('M-3 1H' + w, '#ffecbe', 3) +
          rep(10, (k) =>
            box(7 + (k % 2) * 18, 10 + Math.floor(k / 2) * 30, 9, 16, k % 4 === 0 ? '#ffc672' : '#23364c'),
          ),
      );
    }),
  );
  const sky =
    box(0, 0, 800, 1120, 'url(#sky)') +
    sun +
    cloud +
    city +
    box(0, 752, 800, 368, 'url(#river)') +
    rep(380, (i) =>
      L(
        'M' + (rnd() * 820 - 20) + ' ' + (756 + rnd() * 360) + 'h' + (5 + rnd() * 102),
        i % 4 === 0 ? ivory : '#59cbbe',
        rnd() * 5 + 0.8,
        rnd() * 0.65,
      ),
    );
  const arch = 'M-81 933 Q400 268 881 933',
    high = 'M-81 894 Q400 226 881 894';
  const girder = rep(23, (i) => {
    const x = -40 + i * 40,
      y = 560 + 332 * ((x - 400) / 481) ** 2;
    return L('M' + x + ' 526V' + y + 'L' + (x + 40) + ' 526', '#152e48', 7);
  });
  const train = rep(4, (i) =>
    group(
      'translate(' + (178 + i * 85) + ' 466)',
      box(0, 0, 81, 47, '#eb3d27', 1) +
        box(0, 24, 81, 9, '#ffb545') +
        box(2, -3, 78, 6, ink) +
        rep(4, (j) => box(5 + j * 19, 6, 14, 15, ivory)) +
        dot(14, 47, 5, ink) +
        dot(68, 47, 5, ink),
    ),
  );
  const boat = group(
    'translate(430 932) rotate(-6)',
    path('M-132 0Q0 21 148 -12L97 24H-73Z', '#132138', gold, 3) +
      path('M-66 -10L-12 -144L-16 -23Z', '#ffdf9f') +
      path('M-3 -32L-5 -161L103 -20Z', '#fff2c2') +
      L('M-10 10v-187', ink, 4),
  );
  const main =
    girder +
    L(arch, ink, 22) +
    L(high, ink, 16) +
    box(0, 512, 800, 24, ink) +
    box(0, 847, 800, 13, ink) +
    train +
    boat;
  const metal =
    L(arch, gold, 4) +
    L(high, gold, 3) +
    L('M0 513H800M0 535H800M0 847H800', gold, 4) +
    rep(35, (i) => group('translate(' + i * 24 + ' 0)', L('M0 488V512M0 490H24', gold, 2.4))) +
    rep(5, (i) => star(65 + rnd() * 670, 820 + rnd() * 246, 11 + rnd() * 11, ivory));
  render('porto', defs, sky, main, metal);
}
{
  const defs =
    gradient('cosmos', ['#251958', '#0e0e35', '#50378e', '#e68b90', '#352f79', '#0e1233']) +
    gradient('planet', ['#f9f8ff', '#b3defc', '#9e9df7', '#6750b2', '#351956', '#120c29'], true) +
    gradient('shard', ['#ebfffc', '#4bdcf8', '#7165e7', '#f9b9ee']) +
    '<clipPath id="disc"><circle r="279" cx="412" cy="480"/></clipPath>';
  const sky =
    box(0, 0, W, H, 'url(#cosmos)') +
    rep(480, (i) =>
      dot(
        rnd() * 800,
        rnd() * 1120,
        rnd() * 2.2 + 0.45,
        i % 2 ? ivory : '#afc8ff',
        'none',
        1,
        0.33 + rnd() * 0.65,
      ),
    ) +
    rep(22, (i) => star(rnd() * 800, rnd() * 1120, 5 + rnd() * 14, ivory)) +
    rep(4, (i) => L('M' + (80 + 172 * i) + ' ' + (27 + i * 104) + 'l-135 97', '#bfdfec', 2, 0.6)) +
    dot(412, 480, 280, 'url(#planet)', '#bdddf9', 5) +
    '<g clip-path="url(#disc)">' +
    rep(59, (i) => L('M30 ' + (150 + 11 * i) + 'q360 250 754 -60', '#dcc8fc', 1 + rnd() * 9, rnd() * 0.32)) +
    '</g>' +
    L('M138 534A280 280 0 0 1 555 240', ivory, 6, 0.86) +
    dot(653, 172, 46, 'url(#planet)', ivory, 2);
  const rings = rep(30, (i) =>
    group(
      'rotate(-27 412 480)',
      L(
        'M' +
          (412 - (375 + i * 6)) +
          ' 480a' +
          (375 + i * 6) +
          ' ' +
          (74 + i * 2.7) +
          ' 0 0 0 ' +
          (750 + i * 12) +
          ' 0',
        i % 3 === 0 ? ivory : '#b2ceff',
        i % 6 === 0 ? 6 : 1.9,
        0.85,
      ),
    ),
  );
  const shard = (x, y, n, a) =>
    group(
      'translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + n + ')',
      path('M0 -139L65 -45L33 71L-18 126L-68 -53Z', 'url(#shard)', '#dbf8ff', 2.4) +
        path('M0 -139L13 -12L-68 -53Z', '#befdff') +
        path('M13 -12L65 -45L33 71L-18 126Z', '#573183') +
        path('M13 -12L-18 126L-41 19Z', '#83e7ef') +
        L('M-68 -53L13 -12L65 -45M0 -139L13 -12L-18 126', ivory, 2.1),
    );
  const main =
    rings +
    shard(169, 876, 1.3, 25) +
    shard(702, 785, 0.8, -26) +
    shard(584, 1011, 0.35, 18) +
    shard(104, 207, 0.32, -24) +
    shard(714, 341, 0.28, 35);
  const metal =
    group(
      'rotate(-27 412 480)',
      L('M-80 480a492 122 0 0 0 984 0', gold, 5) + L('M-119 480a531 146 0 0 0 1062 0', ivory, 2.8),
    ) +
    star(317, 675, 34, ivory) +
    star(631, 491, 18, ivory) +
    star(108, 791, 17, ivory);
  render('aphelion', defs, sky, main, metal);
}
{
  const defs =
    gradient('paper', ['#104842', '#093b38', '#0a2126', '#376853']) +
    gradient('leaf', ['#ffdd7d', '#ffa338', '#ce481b', '#882423']) +
    gradient('jade', ['#bedd96', '#60b99f', '#176553', '#0d312b']);
  const sky =
    box(0, 0, 800, 1120, 'url(#paper)') +
    dot(311, 540, 313, '#153f3a', '#d2aa4b', 2) +
    rep(38, (i) => dot(311, 540, 245 + i * 7, 'none', '#d2b666', 1, 0.48)) +
    rep(200, (i) => dot(rnd() * 800, rnd() * 1120, rnd() * 2.4 + 0.3, '#e1c46e', 'none', 0, 0.6));
  let main = '',
    metal = '';
  for (const [x, y, a, z, c] of [
    [266, 480, -63, 1.18, 1],
    [440, 310, 47, 1.62, 0],
    [610, 520, 87, 0.85, 1],
    [116, 788, 24, 0.82, 0],
    [596, 825, -26, 1.62, 1],
    [204, 978, -27, 1.15, 0],
    [427, 925, 82, 0.89, 0],
    [200, 166, -14, 1.24, 1],
    [799, 1020, -9, 1.04, 1],
    [378, 587, -38, 0.81, 0],
  ]) {
    const tf = 'translate(' + x + ' ' + y + ') rotate(' + a + ') scale(' + z + ')';
    let outline = 'M0 0Q-50 -40 -165 -87';
    let ribs = '';
    for (let i = 0; i < 42; i++) {
      const t = -1.05 + i * 0.05,
        r = i === 21 ? 134 : 190 + 10 * Math.sin(i * 0.65) + rnd() * 10;
      const u = Math.sin(t) * r,
        v = -Math.cos(t) * r;
      outline += 'Q' + (u - 4) + ' ' + (v - 7) + ' ' + u + ' ' + v;
      ribs += L(
        'M0 0Q' + 0.35 * u + ' ' + 0.59 * v + ' ' + u + ' ' + v,
        i % 3 === 0 ? ivory : '#632e22',
        1.45,
        0.42,
      );
    }
    outline += 'Q58 -46 0 0Z';
    main += group(tf, path(outline, c ? 'url(#jade)' : 'url(#leaf)', '#172c26', 6) + ribs);
    metal += group(
      tf,
      L('M0 0Q40 48 28 116', gold, 3.8) +
        L(outline, gold, 2.8) +
        L('M0 0Q-27 -95 -66 -172M0 0Q12 -88 67 -172', gold, 1.5),
    );
  }
  render('ginkgo', defs, sky, main, metal);
}
