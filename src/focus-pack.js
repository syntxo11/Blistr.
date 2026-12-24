/* Geometry + interaction vendored from the user's current Blistr Focus V5
 * Site source 6144271cf44356926aea15615d49c5603b9a3dcf.
 * Isolated studio patch: lifecycle, pin-preview, pose callback via subclass.
 * No modification to the live Focus Site. */
(() => {
  'use strict';
  const shapes = Object.freeze([
    { id: 'round', label: 'Round' },
    { id: 'oblong', label: 'Oval' },
    { id: 'capsule', label: 'Capsule' },
    { id: 'softgel', label: 'Softgel' },
  ]);
  const colors = Object.freeze([
    { id: 'ivory', label: 'Ivory', hex: '#e7e4d9' },
    { id: 'coral', label: 'Coral', hex: '#dea6a0' },
    { id: 'sage', label: 'Sage', hex: '#aec3ad' },
    { id: 'blue', label: 'Blue', hex: '#a8c3d7' },
    { id: 'honey', label: 'Honey', hex: '#d9af65' },
  ]);
  const foils = Object.freeze([
    { id: 'silver', label: 'Satin', description: 'Brushed silver' },
    { id: 'pearl', label: 'Pearl', description: 'Soft opalescent' },
    { id: 'holo', label: 'Prism', description: 'Iridescent edge' },
  ]);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch],
    );
  const shapeId = (id) => (shapes.some((s) => s.id === id) ? id : id === 'oval' ? 'oblong' : 'round');
  const colorId = (id) =>
    colors.some((c) => c.id === id) ? id : { orange: 'honey', red: 'coral', lilac: 'blue' }[id] || 'ivory';
  const foilId = (id) =>
    foils.some((f) => f.id === id)
      ? id
      : {
          remarkable: 'holo',
          lenticular: 'holo',
          gold: 'pearl',
          exotic: 'pearl',
          lilac: 'pearl',
          sage: 'silver',
          sky: 'silver',
        }[id] || 'silver';
  function mix(hex, target, a) {
    const n = parseInt(hex.slice(1), 16),
      t = parseInt(target.slice(1), 16);
    return (
      '#' +
      [16, 8, 0]
        .map((s) =>
          Math.round(((n >> s) & 255) * (1 - a) + ((t >> s) & 255) * a)
            .toString(16)
            .padStart(2, '0'),
        )
        .join('')
    );
  }
  function pillHTML(shape, color, extra = '') {
    const hex = colors.find((c) => c.id === colorId(color)).hex;
    const css =
      '--pill-base:' +
      hex +
      ';--pill-light:' +
      mix(hex, '#ffffff', 0.58) +
      ';--pill-mid:' +
      mix(hex, '#ffffff', 0.22) +
      ';--pill-shadow:' +
      mix(hex, '#34443d', 0.3) +
      ';--pill-dark:' +
      mix(hex, '#34443d', 0.48);
    return (
      '<span class="pill-art pill-' +
      shapeId(shape) +
      (extra ? ' ' + extra : '') +
      '" style="' +
      css +
      '" aria-hidden="true"></span>'
    );
  }
  // Asymmetric foil ruptures: curves, narrow splits and bent flaps, not
  // interchangeable star-shaped holes. Variant index remains stable.
  const tears = Object.freeze([
    {
      name: 'crescent',
      hole: 'M25 35Q30 22 45 23L54 28 62 20Q76 23 80 39L72 51 79 61Q69 77 53 77L46 67 32 73Q19 64 21 52L28 45Z',
      flaps: [
        ['M11 23Q24 15 45 23L54 28 39 41 25 35Z', 2],
        ['M54 28 62 20Q73 15 88 26L80 39 72 51 70 34Z', 1],
        ['M79 61Q94 65 85 83L53 77 69 65Z', 0],
        ['M32 73 46 67 53 77Q48 91 25 91L13 69 21 52Z', 2],
        ['M25 35 28 45 21 52 9 48 9 32Z', 3],
      ],
      crease: 'M15 23Q28 26 39 41M88 26 70 34 72 51M13 69 32 73 46 67M85 83 69 65',
    },
    {
      name: 'diagonal',
      hole: 'M15 28Q23 21 32 26L41 35 54 38 64 49 77 53 85 66Q84 77 73 81L61 69 48 66 43 55 28 50 22 39Z',
      flaps: [
        ['M10 15 32 26 41 35 29 38 15 28Z', 2],
        ['M32 26 54 38 64 49 81 26 64 12 46 15Z', 0],
        ['M64 49 77 53 85 66 93 54 92 33 81 26Z', 1],
        ['M85 66Q94 88 72 96L73 81 61 69 54 78Z', 2],
        ['M43 55 48 66 61 69 54 78 28 90 14 64 28 50Z', 1],
        ['M15 28 22 39 28 50 14 64 6 44Z', 3],
      ],
      crease: 'M10 15 29 38M64 12 54 38 64 49M92 33 77 53M28 90 43 55M72 96 73 81',
    },
    {
      name: 'side-peel',
      hole: 'M31 18Q49 13 61 25L64 38 81 38Q91 46 84 61L73 65 69 79Q48 90 36 77L28 63Q17 55 20 42L29 35Z',
      flaps: [
        ['M12 13Q24 5 41 11L31 18 29 35 18 28Z', 2],
        ['M61 25 64 38 81 38 94 23 76 10 50 11Z', 0],
        ['M84 61 73 65 69 79Q93 83 94 61Z', 1],
        ['M36 77Q48 90 69 79L57 97 30 94 25 75Z', 2],
        ['M20 42 29 35 38 45Q34 59 21 69L9 54 8 35Z', 3],
      ],
      crease: 'M12 13 18 28 29 35M76 10 64 38M94 61 73 65M30 94 36 77M9 54 21 69',
    },
    {
      name: 'bent-petal',
      hole: 'M26 30 38 18 47 27Q62 15 74 30L69 45 83 49 79 63 64 73 59 85 43 77 30 83 26 67 15 53Q20 40 26 30Z',
      flaps: [
        ['M7 27 26 30 38 18 26 8 12 11Z', 1],
        ['M47 27Q62 15 74 30L84 18 65 7 43 12Z', 2],
        ['M69 45 83 49 79 63 94 61 93 37 74 30Z', 0],
        ['M64 73 59 85 43 77 47 97 76 92 87 70Z', 1],
        ['M15 53 26 67 30 83 14 91 6 66Z', 2],
      ],
      crease: 'M7 27 26 30M65 7 62 15M93 37 69 45M87 70 64 73M14 91 26 67',
    },
    {
      name: 'long-split',
      hole: 'M26 22 39 27 43 36 57 33 65 44 61 55 75 63 81 74 65 80 52 69 42 71 34 57 21 49 26 39 18 31Z',
      flaps: [
        ['M11 18 26 22 39 27 52 12 32 7Z', 2],
        ['M39 27 43 36 57 33 65 44 74 15 52 12Z', 0],
        ['M65 44 61 55 75 63 96 60 88 37 74 15Z', 2],
        ['M81 74 65 80 52 69 59 94 88 90Z', 1],
        ['M42 71 34 57 21 49 10 61 19 83 35 95Z', 0],
        ['M18 31 26 39 21 49 7 41 11 18Z', 3],
      ],
      crease: 'M32 7 39 27 43 36M74 15 57 33M88 37 65 44M88 90 65 80M19 83 34 57',
    },
    {
      name: 'ragged-oval',
      hole: 'M32 20 42 24 54 17 66 24 72 35 81 40 77 52 84 62 72 74 61 73 52 84 37 78 31 70 19 64 16 49 25 39 22 30Z',
      flaps: [
        ['M13 15 32 20 42 24 54 17 43 7 25 9Z', 2],
        ['M54 17 66 24 72 35 87 22 82 10 66 7Z', 1],
        ['M81 40 77 52 84 62 95 59 91 35Z', 0],
        ['M72 74 61 73 52 84 64 96 87 84Z', 2],
        ['M37 78 31 70 19 64 10 78 23 94 48 94Z', 1],
        ['M16 49 25 39 22 30 8 33 5 56Z', 0],
      ],
      crease: 'M25 9 32 20M82 10 66 24M91 35 81 40M87 84 61 73M23 94 31 70M8 33 25 39',
    },
    {
      name: 'lifted-corner',
      hole: 'M21 28Q28 15 43 17L56 24 63 40 82 42 88 55 80 66 64 63 57 78Q41 82 29 70L34 57 21 51 16 39Z',
      flaps: [
        ['M10 16 21 28 43 17 37 5 18 7Z', 2],
        ['M43 17 56 24 63 40 76 21 60 7 37 5Z', 0],
        ['M82 42 88 55 80 66 93 75 97 48 76 21Z', 1],
        ['M64 63 57 78 47 95 75 93 80 66Z', 2],
        ['M29 70 34 57 21 51 9 64 16 84 47 95Z', 0],
        ['M16 39 21 28 35 29 29 44 21 51 6 44Z', 3],
      ],
      crease: 'M18 7 21 28M60 7 56 24M76 21 63 40M93 75 80 66M16 84 29 70',
    },
    {
      name: 'offset-crinkle',
      hole: 'M27 31 39 20 55 25 60 36 77 31Q91 42 81 55L69 60 75 73 55 82 43 70 31 76 24 63 13 50 26 44Z',
      flaps: [
        ['M8 19 27 31 39 20 27 8 14 8Z', 0],
        ['M39 20 55 25 60 36 68 12 51 7Z', 2],
        ['M77 31Q91 42 81 55L94 53 91 27 78 15Z', 1],
        ['M69 60 75 73 55 82 69 95 88 83Z', 2],
        ['M43 70 31 76 24 63 14 84 36 96 55 82Z', 0],
        ['M13 50 26 44 27 31 8 19 5 48 14 84 24 63Z', 1],
      ],
      crease: 'M8 19 27 31M51 7 55 25M78 15 77 31M94 53 81 55M69 95 75 73M36 96 43 70',
    },
  ]);
  const validTear = (v) => Number.isInteger(v) && v >= 0 && v < tears.length;
  const hash = (value) => {
    let n = 2166136261;
    for (const c of String(value)) {
      n ^= c.charCodeAt(0);
      n = Math.imul(n, 16777619);
    }
    return n >>> 0;
  };
  function tearVariant(med, i) {
    const v = med.foilTears?.[i];
    return validTear(v)
      ? v
      : hash(med.id + '|' + (med.packNumber || 1) + '|' + i + '|' + (med.taken?.[i] || '')) % tears.length;
  }
  function chooseTearVariant(med, i, random = Math.random) {
    const avoid = new Set(),
      previous = med.foilTears?.[i];
    if (validTear(previous)) avoid.add(previous);
    for (const neighbor of [i - 1, i + 1]) if (med.taken?.[neighbor]) avoid.add(tearVariant(med, neighbor));
    let latest = null,
      at = -Infinity;
    for (const [key, time] of Object.entries(med.taken || {})) {
      if (+key === i || !time) continue;
      const t = Date.parse(time) || 0;
      if (t >= at) {
        at = t;
        latest = +key;
      }
    }
    if (latest !== null) avoid.add(tearVariant(med, latest));
    const choices = tears.map((_, index) => index).filter((index) => !avoid.has(index));
    return choices[Math.min(choices.length - 1, Math.max(0, Math.floor(random() * choices.length)))];
  }
  const foldAngle = (i) => ((i * 37) % 31) - 15;
  const metalTag = (med) => 'ft-' + hash(med.id + '|' + med.packNumber);
  function materialDefsHTML(med) {
    const tag = metalTag(med);
    const grad = (k, x1, y1, x2, y2, stops) =>
      '<linearGradient id="' +
      tag +
      '-m' +
      k +
      '" x1="' +
      x1 +
      '" y1="' +
      y1 +
      '" x2="' +
      x2 +
      '" y2="' +
      y2 +
      '">' +
      stops.map(([offset, color]) => '<stop offset="' + offset + '" stop-color="' + color + '"/>').join('') +
      '</linearGradient>';
    const metallic = [
      grad(0, 0, 0.1, 0.8, 1, [
        [0, '#edf2ef'],
        [0.26, '#9ca9a2'],
        [0.47, '#fbfffa'],
        [0.62, '#b9c5bf'],
        [1, '#61736b'],
      ]),
      grad(1, 0.12, 0.9, 0.94, 0.1, [
        [0, '#66766d'],
        [0.25, '#b5c1ba'],
        [0.49, '#f5faf5'],
        [0.66, '#9caea3'],
        [1, '#dce5de'],
      ]),
      grad(2, 0.2, 0, 0.73, 1, [
        [0, '#a4b4ac'],
        [0.24, '#e4eee8'],
        [0.43, '#fffef5'],
        [0.51, '#bcc8c0'],
        [0.77, '#82968b'],
        [1, '#dfebe4'],
      ]),
      grad(3, 0, 1, 1, 0.1, [
        [0, '#3d5147'],
        [0.4, '#b1bdb6'],
        [0.6, '#edf5ee'],
        [1, '#809387'],
      ]),
    ].join('');
    const cavity =
      '<radialGradient id="' +
      tag +
      '-h" cx=".48" cy=".38" r=".78"><stop offset="0" stop-color="#22302a"/><stop offset=".60" stop-color="#35463d"/><stop offset="1" stop-color="#7e9085"/></radialGradient>';
    return (
      '<svg class="foil-material-defs" aria-hidden="true" width="0" height="0"><defs>' +
      cavity +
      metallic +
      '</defs></svg>'
    );
  }
  function tearHTML(med, i) {
    const v = tearVariant(med, i),
      tear = tears[v],
      tag = metalTag(med);
    return (
      '<svg class="foil-tear" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-tear-variant="' +
      v +
      '"><path d="' +
      tear.hole +
      '" fill="url(#' +
      tag +
      '-h)" stroke="#52645a" stroke-width="3"/>' +
      tear.flaps
        .map(
          ([path, color]) =>
            '<path class="foil-facet" d="' +
            path +
            '" fill="url(#' +
            tag +
            '-m' +
            color +
            ')" stroke="#64796e" stroke-opacity=".37" stroke-width=".9" stroke-linejoin="round"/>',
        )
        .join('') +
      '<path d="' +
      tear.hole +
      '" fill="none" stroke="#e3ede5" stroke-opacity=".83" stroke-width="1.55" stroke-linejoin="round"/><path d="' +
      tear.crease +
      '" fill="none" stroke="#ffffff" stroke-opacity=".62" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
    );
  }
  // All torn metallic facets share one optical mask and moving reflection.
  // A take/undo/resize rebuilds the mask; a drag only moves a single plane.
  function tearMaskSVG(med, size) {
    if (!size?.w || !size?.h) return '';
    const s = spec(med),
      gw = size.w * 0.866,
      gh = size.h * 0.844,
      gx = gw * 0.032,
      gy = gh * 0.032;
    const cw = (gw - gx * (s.cols - 1)) / s.cols,
      ch = (gh - gy * (s.rows - 1)) / s.rows;
    const shape = shapeId(med.shape),
      ratios = { round: [0.94, 0.94], capsule: [0.65, 0.98], oblong: [0.68, 0.97], softgel: [0.68, 0.96] };
    let [rw, rh] = ratios[shape];
    if (size.horizontal && shape !== 'round') [rw, rh] = [rh, rw];
    const unit = shape === 'round' ? size.unit : size.long,
      w = Math.min(cw, unit * rw * 0.88),
      h = Math.min(ch, unit * rh * 0.88);
    let masks = '',
      art = '';
    for (let i = 0; i < s.count; i++) {
      if (!med.taken?.[i]) continue;
      const cx = (i % s.cols) * (cw + gx) + cw / 2,
        cy = Math.floor(i / s.cols) * (ch + gy) + ch / 2;
      const tear = tears[tearVariant(med, i)];
      masks += '<clipPath id="r' + i + '"><ellipse cx="50" cy="50" rx="49" ry="49"/></clipPath>';
      art +=
        '<g transform="translate(' +
        (cx - w / 2).toFixed(3) +
        ' ' +
        (cy - h / 2).toFixed(3) +
        ') scale(' +
        (w / 100).toFixed(5) +
        ' ' +
        (h / 100).toFixed(5) +
        ')"><g clip-path="url(#r' +
        i +
        ')"><g transform="rotate(' +
        foldAngle(i) +
        ' 50 50)">' +
        tear.flaps.map(([d]) => '<path d="' + d + '" fill="white"/>').join('') +
        '</g></g></g>';
    }
    return art
      ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
          gw.toFixed(3) +
          ' ' +
          gh.toFixed(3) +
          '" preserveAspectRatio="none"><defs>' +
          masks +
          '</defs>' +
          art +
          '</svg>'
      : '';
  }
  function spec(med) {
    const count = clamp(Math.trunc(Number(med.count) || 12), 1, 20),
      cols = clamp(Math.trunc(Number(med.layout) || 3), 2, 5),
      rows = Math.ceil(count / cols);
    const shape = shapeId(med.shape),
      natural =
        (cols * (shape === 'capsule' ? 0.96 : 1) + 0.37) / (rows * (shape === 'round' ? 1.02 : 1.09) + 0.58);
    // Keep a card-like silhouette even with a narrow real-world layout.
    // The pocket artwork is fitted independently, never stretched.
    return { count, cols, rows, ratio: clamp(natural, 0.68, 0.9) };
  }
  function pocketHTML(med, i, pill, shape) {
    const empty = !!med.taken?.[i];
    return (
      '<button type="button" class="pack-pocket pocket-' +
      shape +
      (empty ? ' empty' : '') +
      '" style="--fold-angle:' +
      foldAngle(i) +
      'deg" data-pill="' +
      i +
      '" aria-pressed="' +
      empty +
      '" aria-label="' +
      (empty ? 'Undo confirmation' : 'Record confirmation') +
      ' for pill ' +
      (i + 1) +
      '"><span class="pocket-well" aria-hidden="true"></span><span class="pocket-pressed" aria-hidden="true"' +
      (empty ? ' data-tear-variant="' + tearVariant(med, i) + '"' : '') +
      '>' +
      (empty ? tearHTML(med, i) : '') +
      '</span>' +
      pill +
      '<span class="pocket-film" aria-hidden="true"></span></button>'
    );
  }
  // Local +X on the upright edges runs from the foil to the back (-Z).
  // Build once, so the existing card matrix moves the entire shell.
  const shellDepth = 8;
  function shellHTML() {
    const panels = [];
    const panel = (x, y, length, angle) => {
      const light = Math.round(50 - 15 * Math.cos(((angle - 50) * Math.PI) / 180));
      panels.push(
        '<i style="left:' +
          x +
          ';top:' +
          y +
          ';height:calc(' +
          length +
          ' + .65px);--edge-light:' +
          light +
          '%;transform:translateY(-50%) rotateZ(' +
          angle +
          'deg) rotateY(90deg)"></i>',
      );
    };
    const r = 'var(--shell-radius)',
      span = '100% - 2 * ' + r;
    panel('100%', '50%', span, 0);
    // Horizontal faces use percentage width, independent of pack height.
    panels.push('<i class="edge-bottom"></i>', '<i class="edge-top"></i>');
    panel('0', '50%', span, 180);
    // Inscribed chords follow the same responsive radius as the face.
    const n = 5,
      half = Math.PI / (4 * n);
    const anchor = (v) =>
      'calc(' +
      (v > 0 ? '100% - ' : '0px + ') +
      (1 - Math.abs(v) * Math.cos(half)).toFixed(6) +
      ' * ' +
      r +
      ')';
    for (let i = 0; i < 4 * n; i++) {
      const angle = ((i + 0.5) * 90) / n,
        a = (angle * Math.PI) / 180;
      const x = Math.cos(a),
        y = Math.sin(a);
      panel(anchor(x), anchor(y), (2 * Math.sin(half)).toFixed(6) + ' * ' + r, angle);
    }
    return (
      '<div class="pack-shell" aria-hidden="true" style="--shell-depth:' +
      shellDepth +
      'px">' +
      panels.join('') +
      '</div>'
    );
  }
  const shell = shellHTML();
  function packHTML(med) {
    const s = spec(med),
      shape = shapeId(med.shape),
      pill = pillHTML(shape, med.color, 'pocket-pill');
    return (
      '<div class="pack-lift" style="--pack-ratio:' +
      s.ratio.toFixed(5) +
      '"><div class="blister-card finish-' +
      foilId(med.foil) +
      '" tabindex="0" role="group" aria-label="Blister pack of ' +
      esc(med.name) +
      '" style="--cols:' +
      s.cols +
      ';--rows:' +
      s.rows +
      ';--pack-ratio:' +
      s.ratio.toFixed(5) +
      '">' +
      shell +
      (Object.keys(med.taken || {}).some((i) => med.taken[i]) ? materialDefsHTML(med) : '') +
      '<div class="foil-frame" aria-hidden="true"><i class="frame-light"></i></div><div class="foil-field" aria-hidden="true"><i class="foil-weave"></i><i class="foil-rays"></i></div><div class="foil-depth" aria-hidden="true"><i class="depth-light"></i></div><div class="foil-registration" aria-hidden="true"><span>blistr.</span><span class="foil-batch">PRESS · ' +
      String(s.count).padStart(2, '0') +
      '</span></div><div class="blister-grid">' +
      Array.from({ length: s.count }, (_, i) => pocketHTML(med, i, pill, shape)).join('') +
      '</div><div class="foil-tear-shine" aria-hidden="true" hidden><i class="tear-light"></i></div><div class="foil-glaze" aria-hidden="true"><i class="glaze-light"></i></div></div></div>'
    );
  }
  const RAD = Math.PI / 180,
    PERSPECTIVE = 850;
  // The Collection v3 camera rotates X, Y, then rolls with the drag.
  const rollFor = (y) => clamp(y / 26, -1, 1) * 1.4;
  function tiltMatrix(x, y, z = rollFor(y)) {
    const cx = Math.cos(x * RAD),
      sx = Math.sin(x * RAD),
      cy = Math.cos(y * RAD),
      sy = Math.sin(y * RAD),
      cz = Math.cos(z * RAD),
      sz = Math.sin(z * RAD);
    return [
      cy * cz,
      cx * sz + sx * sy * cz,
      sx * sz - cx * sy * cz,
      0,
      -cy * sz,
      cx * cz - sx * sy * sz,
      sx * cz + cx * sy * sz,
      0,
      sy,
      -sx * cy,
      cx * cy,
      0,
      0,
      0,
      0,
      1,
    ];
  }
  function corners(size, x, y, z, visit) {
    const cx = Math.cos(x * RAD),
      sx = Math.sin(x * RAD),
      cy = Math.cos(y * RAD),
      sy = Math.sin(y * RAD),
      cz = Math.cos(z * RAD),
      sz = Math.sin(z * RAD);
    for (const px of [-size.w / 2, size.w / 2])
      for (const py of [-size.h / 2, size.h / 2])
        for (const depth of [-shellDepth, 16]) {
          const u = px * cz - py * sz,
            v = px * sz + py * cz,
            tz = -u * sy + depth * cy;
          visit(u * cy + depth * sy, v * cx - tz * sx, v * sx + tz * cx);
        }
  }
  function envelope(size, x, y, z = rollFor(y), scale = 1) {
    const offset = size.sh * 0.03;
    let mx = 0,
      my = 0;
    corners(size, x, y, z, (px, py, depth) => {
      const d = PERSPECTIVE - depth * scale,
        p = PERSPECTIVE / d;
      mx = Math.max(mx, Math.abs(px * scale * p));
      my = Math.max(my, Math.abs((py * scale + offset) * p - offset));
    });
    return { x: mx, y: my };
  }
  function fitTiltScale(size, x, y, z = rollFor(y)) {
    if (!size || !size.w || !size.h) return 1;
    const bx = Math.max(1, size.sw / 2 - 4),
      by = Math.max(1, size.sh / 2 - 4),
      offset = size.sh * 0.03;
    let scale = 1;
    corners(size, x, y, z, (px, py, depth) => {
      const dx = Math.abs(PERSPECTIVE * px) + bx * depth,
        dy = Math.abs(PERSPECTIVE * py + offset * depth) + by * depth;
      if (dx > 0) scale = Math.min(scale, (bx * PERSPECTIVE) / dx);
      if (dy > 0) scale = Math.min(scale, (by * PERSPECTIVE) / dy);
    });
    return clamp(Math.floor(scale * 10000) / 10000, 0.05, 1);
  }
  // Reserve room for the entire drag once per layout, including the shell.
  const fixedScales = new WeakMap();
  function fixedTiltScale(size) {
    if (!size) return 1;
    if (fixedScales.has(size)) return fixedScales.get(size);
    let scale = 1;
    for (let x = -23; x <= 23; x += 2)
      for (let y = -26; y <= 26; y += 2) scale = Math.min(scale, fitTiltScale(size, x, y));
    // Allow for extrema between samples.
    scale = Math.max(0.05, scale - 0.001);
    fixedScales.set(size, scale);
    return scale;
  }
  function fitSize(med, sw, sh) {
    const s = spec(med),
      w = Math.min(sw * 0.94, (sh - 16) * s.ratio, 470),
      h = w / s.ratio;
    const gw = w * 0.866,
      gh = h * 0.844;
    const cw = (gw - gw * 0.032 * (s.cols - 1)) / s.cols,
      ch = (gh - gh * 0.032 * (s.rows - 1)) / s.rows;
    const horizontal = cw > ch * 1.12;
    return {
      w,
      h,
      sw,
      sh,
      unit: Math.max(3, Math.min(cw, ch)),
      long: Math.max(3, horizontal ? Math.min(cw, ch / 0.68) : Math.min(ch, cw / 0.68)),
      horizontal,
    };
  }
  // Relative drag, with a soft end stop over the last few degrees.
  function dragPose(start, dx, dy, size, touch) {
    const d = Math.hypot(dx, dy),
      weight = d ? Math.max(0, 1 - (touch ? 4 : 3) / d) * (touch ? 1.1 : 1) : 0;
    const axis = (base, delta, limit) => {
      // Re-grabbing near a limit must not soften the starting pose twice.
      const v = base + delta;
      const knee = Math.max(limit - 4, Math.sign(v) * base);
      const room = limit - knee;
      if (room <= 0) return Math.sign(v) * limit;
      return Math.abs(v) <= knee ? v : Math.sign(v) * (knee + room * Math.tanh((Math.abs(v) - knee) / room));
    };
    return {
      x: axis(start.x, (-dy * weight * 75) / Math.max(280, size?.h || 400), 23),
      y: axis(start.y, (dx * weight * 71) / Math.max(230, size?.w || 320), 26),
    };
  }
  class PackController {
    constructor(
      stage,
      {
        onToggle,
        onSwipe = () => {},
        canSwipe = () => false,
        reduceMotion = () => false,
        canInteract = () => true,
      },
    ) {
      Object.assign(this, {
        stage,
        onToggle,
        onSwipe,
        canSwipe,
        reduceMotion,
        canInteract,
        med: null,
        signature: '',
        card: null,
        lift: null,
        pockets: [],
        lights: null,
        cache: new Map(),
        contacts: new Set(),
        gesture: null,
        pose: { x: 0, y: 0 },
        target: { x: 0, y: 0 },
        lastTime: 0,
        frame: 0,
        suppressUntil: 0,
        isVisible: true,
        size: null,
        lastTransform: '',
        lastLight: null,
        opticValues: {},
        tearMask: null,
        maskSignature: '',
        syncing: false,
      });
      this.abort = new AbortController();
      this.studioPin = false;
      this.sensor = { x: 0, y: 0 };
      this.sensorTarget = { x: 0, y: 0 };
      this.bind();
      if (typeof ResizeObserver === 'function') {
        this.ro = new ResizeObserver(() => this.resize());
        this.ro.observe(stage);
      } else
        window.addEventListener('resize', () => this.resize(), { passive: true, signal: this.abort.signal });
    }
    key(m) {
      return JSON.stringify([
        m.id,
        m.packNumber,
        m.skinId,
        m.customTint,
        m.name,
        m.count,
        m.layout,
        shapeId(m.shape),
        colorId(m.color),
        foilId(m.foil),
      ]);
    }
    captureNodes() {
      this.card = this.stage.querySelector('.blister-card');
      this.lift = this.stage.querySelector('.pack-lift');
      this.pockets = Array.from(this.card.querySelectorAll('[data-pill]'), (button) => ({
        button,
        pressed: button.querySelector('.pocket-pressed'),
      }));
      this.lights = {
        frame: this.card.querySelector('.frame-light'),
        rays: this.card.querySelector('.foil-rays'),
        glaze: this.card.querySelector('.glaze-light'),
        depth: this.card.querySelector('.depth-light'),
        tear: this.card.querySelector('.tear-light'),
      };
      this.tearMask = this.card.querySelector('.foil-tear-shine');
    }
    mount(m, animate = false) {
      if (!m) {
        this.reset(false);
        this.stage.replaceChildren();
        this.card = this.lift = this.med = this.lights = this.tearMask = null;
        this.pockets = [];
        this.signature = '';
        this.size = null;
        this.cache.clear();
        return;
      }
      const key = this.key(m),
        same = key === this.signature && this.card?.isConnected;
      if (same) {
        this.med = m;
        this.sync();
        this.resize();
        return;
      }
      this.reset(false);
      // A small detached DOM cache makes back-to-back pack swipes cheap.
      // Offscreen artwork is not kept in the rendering tree.
      if (this.lift?.isConnected && this.signature) {
        this.lift.classList.remove('pack-arrive', 'pack-slide');
        this.cache.set(this.signature, {
          lift: this.lift,
          card: this.card,
          pockets: this.pockets,
          lights: this.lights,
          tearMask: this.tearMask,
        });
      }
      const available = this.cache.get(key);
      if (available) {
        this.cache.delete(key);
        this.stage.replaceChildren(available.lift);
        Object.assign(this, available);
      } else {
        this.stage.innerHTML = packHTML(m);
        this.captureNodes();
      }
      while (this.cache.size > 2) this.cache.delete(this.cache.keys().next().value);
      this.med = m;
      this.signature = key;
      this.size = null;
      this.lastTransform = '';
      this.lastLight = null;
      this.opticValues = {};
      this.maskSignature = '';
      this.sync();
      if (!this.resize(true)) this.paint(true);
      if (animate && !this.reduceMotion()) this.lift.classList.add('pack-arrive');
    }
    slide(direction) {
      if (!this.lift || this.reduceMotion()) return;
      this.lift.classList.remove('pack-arrive');
      this.lift.style.setProperty('--swipe-x', direction * 26 + 'px');
      this.lift.classList.add('pack-slide');
    }
    resize(force = false) {
      if (!this.lift || !this.card || !this.med) return false;
      const sw = this.stage.clientWidth,
        sh = this.stage.clientHeight;
      if (sw <= 10 || sh <= 10 || (!force && this.size?.sw === sw && this.size?.sh === sh)) return false;
      this.size = fitSize(this.med, sw, sh);

      this.stage.style.perspective = PERSPECTIVE + 'px';
      this.stage.style.perspectiveOrigin = '50% 47%';
      this.lift.style.width = this.size.w.toFixed(1) + 'px';
      this.card.style.setProperty('--pocket-unit', this.size.unit.toFixed(2) + 'px');
      this.card.style.setProperty('--pocket-long', this.size.long.toFixed(2) + 'px');
      this.card.classList.toggle('horizontal-pockets', this.size.horizontal);
      this.refreshTearMask();
      this.paint(true);
      return true;
    }
    sync() {
      if (!this.med) return;
      this.syncing = true;
      for (let i = 0; i < this.pockets.length; i++) this.update(i, !!this.med.taken?.[i], false);
      this.syncing = false;
      this.refreshTearMask();
    }
    refreshTearMask() {
      if (!this.tearMask || !this.med || !this.size) return;
      const used = Object.keys(this.med.taken || {})
        .filter((i) => this.med.taken[i])
        .map((i) => i + ':' + tearVariant(this.med, +i));
      const key = this.signature + '|' + this.size.w + '|' + this.size.h + '|' + used.join(',');
      if (key === this.maskSignature) return;
      this.maskSignature = key;
      const svg = used.length ? tearMaskSVG(this.med, this.size) : '';
      this.tearMask.hidden = !svg;
      if (svg) {
        const mask = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
        this.tearMask.style.maskImage = mask;
        this.tearMask.style.webkitMaskImage = mask;
        this.paint(true);
      } else {
        this.tearMask.style.maskImage = '';
        this.tearMask.style.webkitMaskImage = '';
        this.paint(true);
      }
    }
    clearTear(pressed) {
      if (pressed.firstChild) pressed.replaceChildren();
      delete pressed.dataset.tearVariant;
    }
    update(i, empty, animated = true) {
      const pocket = this.pockets[i];
      if (!pocket || !this.med) return;
      const { button: b, pressed } = pocket,
        changed = b.classList.contains('empty') !== empty,
        motion = animated && !this.reduceMotion();
      if (empty) {
        if (!this.card.querySelector('.foil-material-defs'))
          this.card.insertAdjacentHTML('afterbegin', materialDefsHTML(this.med));
        const variant = String(tearVariant(this.med, i));
        if (pressed.dataset.tearVariant !== variant || !pressed.firstChild) {
          pressed.innerHTML = tearHTML(this.med, i);
          pressed.dataset.tearVariant = variant;
        }
      } else if (!motion || (!changed && !b.classList.contains('just-restored'))) this.clearTear(pressed);
      if (!changed) return;
      b.classList.remove('just-pressed', 'just-restored');
      b.classList.toggle('empty', empty);
      b.setAttribute('aria-pressed', String(empty));
      b.setAttribute(
        'aria-label',
        (empty ? 'Undo confirmation' : 'Record confirmation') + ' for pill ' + (i + 1),
      );
      if (motion) b.classList.add(empty ? 'just-pressed' : 'just-restored');
      this.card?.onBlistrPocket?.(i, empty, motion);

      if (!this.syncing) this.refreshTearMask();
    }
    activate(i) {
      if (this.canInteract() && this.med && Number.isInteger(i) && i >= 0 && i < this.pockets.length)
        this.onToggle({ id: this.med.id, packNumber: this.med.packNumber, index: i });
    }
    isBusy() {
      return !!(
        this.gesture ||
        this.frame ||
        this.lift?.classList.contains('pack-slide') ||
        this.lift?.classList.contains('pack-arrive')
      );
    }
    // The device changes only the existing material response. Card geometry
    // and printed layers stay in the coordinate system of the user's drag.
    get opticalPose() {
      const { x, y } = this.sensor;
      if (!x && !y) return this.pose;
      return { x: clamp(this.pose.x + x, -23, 23), y: clamp(this.pose.y + y, -26, 26) };
    }
    targetLight(x, y) {
      this.sensorTarget = { x, y };
      if (this.reduceMotion()) {
        this.sensor = { x: 0, y: 0 };
        this.sensorTarget = { x: 0, y: 0 };
        this.paint(true);
      } else if (x !== this.sensor.x || y !== this.sensor.y) this.request();
    }
    paint(force = false) {
      if (!this.card || !this.lights) return;
      const { x, y } = this.pose;
      const roll = rollFor(y),
        k = fixedTiltScale(this.size);
      const transform =
        'rotateX(' +
        x.toFixed(2) +
        'deg) rotateY(' +
        y.toFixed(2) +
        'deg) rotateZ(' +
        roll.toFixed(2) +
        'deg) scale(' +
        k.toFixed(4) +
        ')';
      if (force || transform !== this.lastTransform) {
        this.card.style.transform = transform;
        this.lastTransform = transform;
      }
      const light = this.opticalPose || this.pose,
        nx = clamp(light.y / 26, -1, 1),
        ny = clamp(light.x / 23, -1, 1),
        mag = Math.min(1, Math.hypot(nx, ny));
      // Gradients/embossed pockets are raster-stable. Only a fixed number of clipped
      // optical planes translate/rotate, independent of pocket count.
      const last = this.lastLight;
      if (
        !force &&
        last &&
        Math.abs(nx - last.x) < 0.014 &&
        Math.abs(ny - last.y) < 0.014 &&
        (nx !== 0 || ny !== 0)
      )
        return;
      this.lastLight = { x: nx, y: ny };
      const pose = (dx, dy, angle) =>
        'translate3d(' + dx.toFixed(2) + '%,' + dy.toFixed(2) + '%,0) rotate(' + angle.toFixed(2) + 'deg)';
      const assign = (key, tf, opacity) => {
        const el = this.lights[key],
          v = opacity.toFixed(3),
          prev = this.opticValues[key];
        if (!el) return;
        if (!prev || prev.tf !== tf) el.style.transform = tf;
        if (!prev || prev.v !== v) el.style.opacity = v;
        this.opticValues[key] = { tf, v };
      };
      if (this.card.classList.contains('studio-rendered')) {
        if (this.tearMask && !this.tearMask.hidden)
          assign('tear', pose(nx * 19 - ny * 4, -ny * 16, nx * 28 - ny * 18), 0.26 + mag * 0.64);
        return;
      }
      const finish = foilId(this.med?.foil),
        isHolo = finish === 'holo',
        isPearl = finish === 'pearl';
      assign(
        'frame',
        isHolo ? pose(nx * 7, -ny * 6, nx * 25 - ny * 20) : pose(nx * 11, -ny * 8, nx * 19 - ny * 15),
        isHolo ? 0.95 : isPearl ? 0.88 : 0.68 + mag * 0.12,
      );
      assign(
        'rays',
        isHolo
          ? pose(nx * 14 - ny * 3, -ny * 12, nx * 22 - ny * 17)
          : pose(nx * 14 - ny * 4, -ny * 14, nx * 19 - ny * 17),
        isHolo ? 0.53 + mag * 0.34 : isPearl ? 0.4 + mag * 0.3 : 0.36 + mag * 0.39,
      );
      if (!isHolo)
        assign(
          'depth',
          pose(-nx * 11 + ny * 3, ny * 9, -nx * 13 + ny * 8),
          isPearl ? 0.31 + mag * 0.19 : 0.17 + mag * 0.15,
        );
      assign(
        'glaze',
        pose(nx * 17, -ny * 14, nx * 18 + ny * 12),
        isHolo ? 0.16 + mag * 0.28 : 0.15 + mag * 0.27,
      );
      if (this.tearMask && !this.tearMask.hidden)
        assign('tear', pose(nx * 19 - ny * 4, -ny * 16, nx * 28 - ny * 18), 0.26 + mag * 0.64);
    }
    request() {
      if (!this.frame && this.card && this.isVisible && !document.hidden) {
        // The RAF timestamp can precede the input event in the same frame.
        // Leave the first step to tick instead of forcing a 1 ms frame.
        this.frame = requestAnimationFrame((t) => this.tick(t));
      }
    }
    tick(now) {
      this.frame = 0;
      if (!this.card || !this.isVisible || document.hidden) return;
      const elapsed = now - (this.previousFrame ?? -Infinity);
      if (elapsed > 4 && elapsed < 21) this.interval = elapsed;
      this.previousFrame = now;
      const dt = this.lastTime ? clamp(now - this.lastTime, 1, 64) : this.interval || 1000 / 60;
      this.lastTime = now;
      // Exact critically damped return, starting with zero velocity.
      const age = this.returnAge,
        returning = age != null;
      const b = this.reduceMotion()
        ? 1
        : returning
          ? 1 - (1 + dt / (38 + age)) * Math.exp(-dt / 38)
          : 1 -
            Math.exp(
              -dt /
                (this.gesture?.moved || this.previewDrag
                  ? this.gesture?.pointerType === 'touch' || this.previewDrag === 'touch'
                    ? 10
                    : 12
                  : 48),
            );
      if (returning) this.returnAge += dt;
      const lightBlend = 1 - Math.exp(-dt / 48);
      let lightMoving = false;
      for (const axis of ['x', 'y']) {
        const delta = this.target[axis] - this.pose[axis];
        this.pose[axis] += delta * b;
        if (Math.abs(this.pose[axis] - this.target[axis]) < 0.018) this.pose[axis] = this.target[axis];
        const change = this.sensorTarget[axis] - this.sensor[axis];
        if (Math.abs(change) < 0.018) this.sensor[axis] = this.sensorTarget[axis];
        else {
          this.sensor[axis] += change * lightBlend;
          lightMoving = true;
        }
      }
      this.paint();
      if (lightMoving || this.pose.x !== this.target.x || this.pose.y !== this.target.y) this.request();
      else {
        this.lastTime = 0;
        if (!this.gesture) this.card.classList.remove('is-tilting');
      }
    }
    holdPose() {
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = this.lastTime = 0;
      this.returnAge = null;
      this.target = { ...this.pose };
      this.sensorTarget = { ...this.sensor };
    }
    targetPose(x, y, release = false) {
      this.returnAge = release ? 0 : null;
      this.target = { x: clamp(x, -23, 23), y: clamp(y, -26, 26) };
      if (this.reduceMotion()) {
        this.pose = { ...this.target };
        this.paint();
        if (!this.gesture) this.card?.classList.remove('is-tilting');
      } else if (this.pose.x !== this.target.x || this.pose.y !== this.target.y) this.request();
      else if (!this.gesture) this.card?.classList.remove('is-tilting');
    }
    reset(repaint = true) {
      this.returnAge = null;
      this.previewDrag = false;
      if (this.frame) cancelAnimationFrame(this.frame);
      this.frame = this.lastTime = 0;
      const gesture = this.gesture;
      this.gesture = null;
      this.contacts.clear();
      if (gesture) {
        this.suppressUntil = performance.now() + 430;
        if (gesture.capture?.hasPointerCapture?.(gesture.pointer))
          try {
            gesture.capture.releasePointerCapture(gesture.pointer);
          } catch {}
      }
      this.pose = { x: 0, y: 0 };
      this.target = { x: 0, y: 0 };
      this.sensor = { x: 0, y: 0 };
      this.sensorTarget = { x: 0, y: 0 };
      this.card?.classList.remove('is-tilting');
      if (repaint && this.card) this.paint(true);
    }
    visible(yes) {
      yes = !!yes;
      if (this.isVisible !== yes) {
        this.isVisible = yes;
        if (!yes) this.reset();
        else this.resize();
      } else if (yes) this.resize();
    }
    destroy() {
      this.reset(false);
      this.ro?.disconnect();
      this.abort.abort();
      this.cache.clear();
    }
    bind() {
      const on = (target, type, fn, opts = {}) =>
        target.addEventListener(type, fn, { ...opts, signal: this.abort.signal });
      on(
        window,
        'pointerdown',
        (e) => {
          if (this.gesture && e.pointerId !== this.gesture.pointer) {
            this.contacts.add(e.pointerId);
            this.gesture.cancel = true;
            this.suppressUntil = performance.now() + 430;
          }
        },
        { capture: true, passive: true },
      );
      on(this.stage, 'pointerdown', (e) => {
        const card = e.target.closest?.('.blister-card');
        if (
          !card ||
          card !== this.card ||
          !this.canInteract() ||
          (e.pointerType === 'mouse' && e.button !== 0)
        )
          return;
        this.contacts.add(e.pointerId);
        if (this.gesture || this.contacts.size > 1) {
          if (this.gesture) this.gesture.cancel = true;
          this.suppressUntil = performance.now() + 430;
          return;
        }
        this.holdPose();
        this.lift?.classList.remove('pack-slide', 'pack-arrive');
        const b = e.target.closest('[data-pill]');
        this.gesture = {
          pointer: e.pointerId,
          pointerType: e.pointerType,
          card,
          medId: this.med.id,
          packNumber: this.med.packNumber,
          pocket: b,
          capture: b || card,
          x: e.clientX,
          y: e.clientY,
          pose: { ...this.pose },
          index: b ? Number(b.dataset.pill) : null,
          moved: false,
          cancel: false,
          startedAt: performance.now(),
          lastX: e.clientX,
          lastY: e.clientY,
          travel: 0,
          maxDistance: 0,
        };
      });
      on(
        this.stage,
        'pointermove',
        (e) => {
          const g = this.gesture;
          if (!g || g.cancel || e.pointerId !== g.pointer) return;
          const dx = e.clientX - g.x,
            dy = e.clientY - g.y;
          const distance = Math.hypot(dx, dy),
            slop = g.pointerType === 'touch' ? 4 : 3;
          g.travel += Math.hypot(e.clientX - g.lastX, e.clientY - g.lastY);
          g.lastX = e.clientX;
          g.lastY = e.clientY;
          g.maxDistance = Math.max(g.maxDistance, distance);
          if (!g.moved && distance < slop && g.travel < slop * 2.1) return;
          if (!g.moved) {
            g.moved = true;
            g.card.classList.add('is-tilting');
            try {
              if (!g.capture.hasPointerCapture?.(e.pointerId)) g.capture.setPointerCapture(e.pointerId);
            } catch {}
          }
          const next = dragPose(g.pose, dx, dy, this.size, g.pointerType === 'touch');
          this.targetPose(next.x, next.y);
        },
        { passive: true },
      );
      const finish = (e, cancel = false) => {
        const contact = this.contacts.delete(e.pointerId),
          g = this.gesture;
        if (!g || e.pointerId !== g.pointer) {
          if (contact) this.suppressUntil = performance.now() + 430;
          return;
        }
        this.gesture = null;
        this.suppressUntil = performance.now() + 430;
        const dx = e.clientX - g.x,
          dy = e.clientY - g.y,
          duration = Math.max(1, performance.now() - g.startedAt),
          slop = g.pointerType === 'touch' ? 4 : 3,
          moved = g.moved || Math.max(g.maxDistance, Math.hypot(dx, dy)) >= slop || g.travel >= slop * 2.1;
        const valid =
          !cancel &&
          !g.cancel &&
          this.contacts.size === 0 &&
          this.canInteract() &&
          g.card === this.card &&
          g.medId === this.med?.id &&
          g.packNumber === this.med?.packNumber;
        const swipe =
          valid &&
          this.canSwipe() &&
          Math.abs(dx) > (g.pointerType === 'touch' ? 90 : 105) &&
          Math.abs(dx) > Math.abs(dy) * 1.65 &&
          duration < 390 &&
          Math.abs(dx) / duration > 0.43 &&
          Math.abs(dx) >= g.travel * 0.85;
        try {
          if (g.capture.hasPointerCapture?.(e.pointerId)) g.capture.releasePointerCapture(e.pointerId);
        } catch {}
        if (swipe) {
          this.targetPose(0, 0);
          this.onSwipe(dx < 0 ? 1 : -1);
          return;
        }
        if (
          valid &&
          !moved &&
          (g.pointerType !== 'touch' || duration < 520) &&
          g.index !== null &&
          g.pocket?.isConnected &&
          (g.pointerType === 'touch' || e.target.closest?.('[data-pill]') === g.pocket)
        )
          this.activate(g.index);
        if (!this.studioPin) this.targetPose(0, 0, true);
      };
      on(window, 'pointerup', (e) => finish(e));
      on(window, 'pointercancel', (e) => finish(e, true));
      on(this.stage, 'lostpointercapture', (e) => {
        if (this.gesture?.pointer === e.pointerId && this.gesture.capture === e.target) finish(e, true);
      });
      on(this.stage, 'click', (e) => {
        const b = e.target.closest('[data-pill]');
        if (!b) return;
        if (e.detail !== 0 && (this.contacts.size || performance.now() < this.suppressUntil)) {
          e.preventDefault();
          return;
        }
        this.activate(Number(b.dataset.pill));
      });
      on(this.stage, 'keydown', (e) => {
        if (e.target !== this.card || !this.canInteract()) return;
        const map = { ArrowLeft: [0, -8], ArrowRight: [0, 8], ArrowUp: [-8, 0], ArrowDown: [8, 0] };
        if (e.key === 'Home') {
          e.preventDefault();
          this.targetPose(0, 0);
        } else if (map[e.key]) {
          e.preventDefault();
          this.targetPose(this.target.x + map[e.key][0], this.target.y + map[e.key][1]);
        }
      });
      on(this.stage, 'animationend', (e) => {
        const b = e.target.closest?.('[data-pill]');
        if (b && e.animationName === 'plastic-press') b.classList.remove('just-pressed');
        if (b && e.animationName === 'pill-return') {
          b.classList.remove('just-restored');
          if (!b.classList.contains('empty')) {
            const p = b.querySelector('.pocket-pressed');
            if (p) this.clearTear(p);
          }
        }
        if (e.target === this.lift) this.lift.classList.remove('pack-arrive', 'pack-slide');
      });
    }
  }
  window.BlistrPack = Object.freeze({
    shapes,
    colors,
    foils,
    shapeId,
    colorId,
    foilId,
    pillHTML,
    spec,
    packHTML,
    fitSize,
    shellDepth,
    fitTiltScale,
    rollFor,
    tiltMatrix,
    envelope,
    tearCount: tears.length,
    tearVariant,
    chooseTearVariant,
    tearMaskSVG,
    dragPose,
    PackController,
  });
})();
