import { families, forms, colorNames, selection, fromPrevious } from './pill-set.js';
import { master, stamp } from './pill-optics.js';
import { coats, breaks, paint, clamp } from './pill-surface.js';
import { domeNormals, shadeDome } from './pocket-optics.js';
import { viewVector } from './materials.js';
const $ = (id) => document.getElementById(id);
const pack = window.BlistrPack;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const storage = 'blistr.study.forms.2';
function restore() {
  try {
    const data = JSON.parse(localStorage.getItem(storage));
    if (data) return selection(data);
    const old = JSON.parse(localStorage.getItem('blistr.study.silhouettes.1'));
    if (old) return fromPrevious(old);
    const legacy = JSON.parse(localStorage.getItem('blistr.study.pocket.1'));
    return selection({ skin: legacy?.skin, tear: legacy?.tear, depth: legacy?.depth });
  } catch {
    return selection();
  }
}
const current = restore();
const request = new URLSearchParams(location.search).get('pill');
const preview = forms.findIndex((f) => f.id === request);
if (preview >= 0) {
  current.model = preview;
  current.detailed = false;
}
function save() {
  try {
    localStorage.setItem(storage, JSON.stringify({ ...current, id: selected().id }));
    // An entry link preselects one sample only until the user chooses their own.
    if (request) {
      const url = new URL(location.href);
      if (url.searchParams.has('pill')) {
        url.searchParams.delete('pill');
        history.replaceState(null, '', url);
      }
    }
  } catch {}
}
let scene = null,
  lab = false,
  macro = true,
  slot = 0,
  frame = 0,
  progress = 0,
  run = null,
  tilt = [0, 0],
  previous = '',
  nodes = [],
  activeCard = null,
  paintKey = '';
const originalSeats = new Map();
const playTimes = [610, 460, 890, 550];
const nowOpen = () => !!scene?.med.taken[slot];
const selected = () => forms[current.model];
function states(group, i) {
  Array.from($(group).querySelectorAll('button')).forEach((el, k) =>
    el.setAttribute('aria-pressed', String(i === k)),
  );
}
const pigment = (f) => pack.colors.find((c) => c.id === current.colors[forms.indexOf(f)]);
function tablet(f, n = 112) {
  const color = pigment(f);
  // Keep the original three dry forms unchanged.
  let pill;
  if (f.profile === 'original') {
    const template = document.createElement('template');
    template.innerHTML = pack.pillHTML(f.seat, color.id, 'pocket-pill sample-tablet');
    pill = template.content.firstElementChild;
  } else {
    pill = document.createElement('span');
    pill.className = 'pocket-pill sample-tablet sculpt';
    pill.setAttribute('aria-hidden', 'true');
    const art = document.createElement('canvas');
    art.width = n;
    art.height = Math.round((n * f.width) / f.length);
    stamp(art, master(f, color.hex, null, n));
    pill.append(art);
  }
  pill.dataset.form = f.id;
  pill.style.setProperty('--across', f.width);
  pill.style.setProperty('--along', f.length);
  return pill;
}
function makeGallery() {
  if ($('samples').childElementCount) return;
  const grid = $('samples');
  const heading = document.createElement('div');
  heading.className = 'set-header';
  heading.innerHTML = '<span>Тип</span><strong>База</strong><span>А</span><span>Б</span><span>В</span>';
  grid.append(heading);
  families.forEach(({ name }, family) => {
    const row = document.createElement('div');
    row.className = 'set-row';
    const label = document.createElement('span');
    label.textContent = name;
    row.append(label);
    forms.forEach((f, i) => {
      if (f.family !== family) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', name + ' · ' + f.label);
      b.title = f.label;
      b.append(tablet(f));
      b.onclick = () => choose(i);
      row.append(b);
    });
    grid.append(row);
  });
  for (const { id, hex } of pack.colors) {
    const b = document.createElement('button');
    b.type = 'button';
    b.title = colorNames[id];
    b.setAttribute('aria-label', b.title);
    b.style.setProperty('--color', hex);
    b.onclick = () => {
      if (!scene) return;
      current.colors[current.model] = id;
      grid.querySelectorAll('button')[current.model].replaceChildren(tablet(selected()));
      choose(current.model);
    };
    $('colors').append(b);
  }
}
function labels() {
  const f = selected(),
    tint = current.colors[current.model];
  states('samples', current.model);
  states('coats', current.skin);
  states('rupture', current.tear);
  states(
    'colors',
    pack.colors.findIndex((c) => c.id === tint),
  );
  $('color-name').textContent = colorNames[tint];
  $('form-name').textContent = f.name;
  $('form-label').textContent = f.label;
  $('press-pill').textContent = nowOpen() ? 'Відновити' : 'Витиснути';
  $('macro-hit').setAttribute('aria-label', nowOpen() ? 'Відновити таблетку' : 'Витиснути таблетку');
  $('press-index').textContent = 'Комірка ' + (slot + 1) + ' / ' + scene.med.count;
  $('well-depth').value = current.depth;
  $('depth-label').textContent = current.depth + '%';
  $('lens-canvas').style.setProperty('--ratio', f.aspect);
  $('lens-canvas').style.aspectRatio = String(f.aspect);
  $('effects-toggle').setAttribute('aria-checked', String(current.detailed));
  $('effects').hidden = !current.detailed;
  $('classic-colors').hidden = current.detailed;
  $('lens-pocket').hidden = current.detailed;
  $('lens-canvas').hidden = !current.detailed;
}
function applyForm() {
  const f = selected(),
    card = scene.card,
    key = [f.id, current.colors[current.model], current.detailed].join('/');
  if (activeCard === card && key === paintKey) return;
  activeCard = card;
  paintKey = key;
  card.classList.toggle('study-pockets', current.detailed);
  card.classList.toggle('sample-pack', !current.detailed);
  if (current.detailed) {
    nodes = scene.controller.pockets.map(({ button }) => {
      let c = button.querySelector('.well-surface');
      if (!c) {
        c = document.createElement('canvas');
        c.width = c.height = 160;
        c.className = 'well-surface';
        c.setAttribute('aria-hidden', 'true');
        button.append(c);
      }
      return c;
    });
    return;
  }
  nodes = [];
  const lens = $('lens-pocket');
  lens.className = 'pack-pocket pocket-' + f.seat;
  for (const { button } of [...scene.controller.pockets, { button: lens }]) {
    const old = button.querySelector('.sample-tablet'),
      pill = tablet(f, button === lens ? 420 : 156);
    if (old) old.replaceWith(pill);
    else button.append(pill);
    if (button !== lens && f.profile !== 'original') nodes.push(pill.firstElementChild);
  }
}
function reflectPocket(animate) {
  const lens = $('lens-pocket'),
    source = scene.controller.pockets[slot];
  if (!source || current.detailed) return;
  lens.style.setProperty('--fold-angle', source.button.style.getPropertyValue('--fold-angle'));
  if (source.pressed.firstElementChild) {
    lens.querySelector('.pocket-pressed').replaceChildren(source.pressed.firstElementChild.cloneNode(true));
  } else if (!animate) lens.querySelector('.pocket-pressed').replaceChildren();
  lens.classList.toggle('empty', nowOpen());
  lens.classList.remove('just-pressed', 'just-restored');
  if (animate && macro && !reduced.matches) lens.classList.add(nowOpen() ? 'just-pressed' : 'just-restored');
}
let field;
function illuminate(x, y) {
  const f = selected();
  if (f.profile === 'original' || (!macro && !nodes.length)) return;
  const horizontal = macro || f.seat === 'round' || scene.card.classList.contains('horizontal-pockets');
  // The pocket is rotated in the lens, transposed on vertical sheets.
  const [tx, ty] =
    macro && f.seat !== 'round'
      ? [0.899 * x - 0.438 * y, 0.438 * x + 0.899 * y]
      : horizontal
        ? [x, y]
        : [-y, -x];
  const source = master(f, pigment(f).hex, null, macro ? 420 : 156, tx, ty);
  if (macro) stamp($('lens-pocket').querySelector('.sample-tablet canvas'), source);
  else for (const art of nodes) stamp(art, source);
}
function drawClassic(x, y) {
  const lens = $('lens-pocket'),
    f = selected(),
    film = $('lens-film');
  const angle = f.seat === 'round' ? 0 : -26;
  lens.style.transform =
    'perspective(1050px) rotateY(' + x * 25 + 'deg) rotateX(' + y * 21 + 'deg) rotateZ(' + angle + 'deg)';
  const ctx = film.getContext('2d'),
    n = film.width;
  if (!ctx) return;
  if (field?.seat !== f.seat)
    field = { seat: f.seat, normals: domeNormals(n, f.seat, 1 / f.aspect), image: ctx.createImageData(n, n) };
  const [vx, vy, vz] = viewVector(y * 21, x * 25);
  const light = angle ? [0.899 * vx - 0.438 * vy, 0.438 * vx + 0.899 * vy, vz] : [vx, vy, vz];
  shadeDome(field.normals, light, scene.style.object, field.image.data);
  ctx.putImageData(field.image, 0, 0);
}
function invalidate() {
  if (!frame) frame = requestAnimationFrame(draw);
}
function draw(time) {
  frame = 0;
  if (!lab || !scene || scene.destroyed) return;
  if (!current.detailed) {
    illuminate(...tilt);
    if (macro) drawClassic(...tilt);
    return;
  }
  const m = selected().model,
    skin = current.skin,
    depth = current.depth / 100;
  if (run) {
    const u = clamp((time - run.start) / run.ms);
    progress = run.a + (run.b - run.a) * u * u * (3 - 2 * u);
    if (u === 1) run = null;
    else invalidate();
  }
  const lens = lab && macro;
  const [x, y] = tilt;
  if (lens) {
    const c = $('lens-canvas');
    c.style.transform = 'perspective(920px) rotateY(' + x * 25 + 'deg) rotateX(' + y * 21 + 'deg)';
    paint(c, m, skin, current.tear, slot, progress, x, y, false, true, depth, selected());
  } else {
    const horizontal = scene.card.classList.contains('horizontal-pockets') && selected().aspect !== 1;
    let filled;
    for (let i = 0; i < nodes.length; i++) {
      const c = nodes[i],
        t = i === slot ? progress : +!!scene.med.taken[i];
      if (t === 0 && filled) {
        const g = c.getContext('2d');
        g.resetTransform();
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(filled, 0, 0);
        continue;
      }
      paint(c, m, skin, current.tear, i, t, x, y, horizontal, false, depth, selected());
      if (t === 0) filled = c;
    }
  }
  if (lab) {
    $('phase').value = Math.round(progress * 100);
    $('phase-label').textContent = Math.round(progress * 100) + '%';
  }
}
function transition(target, from = progress) {
  run = null;
  if (reduced.matches || from === target) progress = target;
  else run = { start: performance.now(), ms: target ? playTimes[current.tear] : 310, a: from, b: target };
  invalidate();
}
function resetFrame() {
  run = null;
  progress = +nowOpen();
  previous = JSON.stringify(scene.med.taken);
  applyForm();
  reflectPocket(false);
  labels();
  invalidate();
}
function sync(instance) {
  if (!lab || instance.destroyed) return;
  const med = instance.med,
    card = instance.card;
  if (selected().seat !== med.shape) current.model = forms.findIndex((f) => f.seat === med.shape);
  if (macro) instance.engine?.setPaused(true);
  if (scene !== instance || activeCard !== card) {
    scene = instance;
    slot = 0;
    if (!macro) tilt = [instance.pose.y / 26, instance.pose.x / 23];
    resetFrame();
    return;
  }
  const next = JSON.stringify(med.taken);
  if (next !== previous) {
    const before = JSON.parse(previous),
      changed = instance.controller.pockets.map((_, i) => i).filter((i) => !!before[i] !== !!med.taken[i]);
    previous = next;
    if (changed.length === 1) {
      const i = changed[0],
        from = i === slot ? progress : +!!before[i];
      slot = i;
      if (current.detailed) transition(+nowOpen(), from);
      else reflectPocket(true);
    } else resetFrame();
  }
  labels();
  invalidate();
}
function view(lens) {
  macro = lens;
  const yes = macro && lab;
  $('macro-hit').hidden = !yes;
  $('stage').inert = yes;
  document.body.classList.toggle('magnify', yes);
  states('lab-view', macro ? 0 : 1);
  if (scene) {
    scene.engine?.setPaused(yes || scene.baseline);
    if (!yes) tilt = [scene.pose.y / 26, scene.pose.x / 23];
    invalidate();
  }
}
function choose(index, preview = true) {
  if (!scene || scene.destroyed) return;
  current.model = index;
  if (preview && nowOpen()) {
    const full = scene.controller.pockets.findIndex((_, i) => !scene.med.taken[i]);
    if (full === -1) scene.clear();
    else slot = full;
  }
  if (!originalSeats.has(scene.med)) originalSeats.set(scene.med, scene.med.shape);
  scene.setSampleShape(selected().seat);
  if (macro) scene.engine?.setPaused(true);
  resetFrame();
  if (preview) save();
}
function action() {
  if (scene && !scene.destroyed) scene.toggle(slot);
}
export function createLab(getScene) {
  const make = (key, list, prop, markup) => {
    $(key).replaceChildren(
      ...list.map((item, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = markup(item, i);
        b.onclick = () => {
          if (!scene) return;
          current[prop] = i;
          save();
          labels();
          invalidate();
        };
        return b;
      }),
    );
  };
  $('effects-toggle').onclick = () => {
    if (!scene) return;
    current.detailed = !current.detailed;
    save();
    resetFrame();
    const panel = $('inspector');
    if (current.detailed)
      panel.scrollTop += $('effects-toggle').getBoundingClientRect().top - panel.getBoundingClientRect().top;
    else panel.scrollTop = 0;
  };
  make(
    'coats',
    coats,
    'skin',
    ([title, a, b]) =>
      '<i style="background:linear-gradient(130deg,#fff,' + a + ' 28%,' + b + ')"></i>' + title,
  );
  make(
    'rupture',
    breaks,
    'tear',
    (title, i) =>
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
      [
        'M12 2v20M3 7l18 10M3 17 21 7',
        'M4 3l6 8 4 1 6 9',
        'M4 20V4h16v6L10 20H4m6 0V10h10',
        'M3 5l8 6-4 3 12 6-4-7 6-5-9 2-1-7',
      ][i] +
      '"/></svg>' +
      title,
  );
  $('well-depth').oninput = (e) => {
    current.depth = +e.target.value;
    labels();
    save();
    invalidate();
  };
  $('phase').oninput = (e) => {
    run = null;
    progress = +e.target.value / 100;
    invalidate();
  };
  $('phase').onchange = () => {
    if (scene && (progress === 0 || progress === 1) && progress !== +nowOpen()) {
      scene.toggle(slot);
      resetFrame();
    }
  };
  $('press-pill').onclick = action;
  $('reset-study').onclick = () => {
    scene.clear();
    resetFrame();
  };
  $('repeat-study').onclick = () => {
    if (!nowOpen()) scene.toggle(slot);
    transition(1, 0);
  };
  $('lens-view').onclick = () => view(true);
  $('sheet-view').onclick = () => view(false);
  const hit = $('macro-hit');
  let touch;
  hit.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    touch = { id: e.pointerId, x: e.clientX, y: e.clientY, a: tilt[0], b: tilt[1], moved: false };
    hit.setPointerCapture(e.pointerId);
  };
  hit.onpointermove = (e) => {
    if (!touch || touch.id !== e.pointerId) return;
    const dx = e.clientX - touch.x,
      dy = e.clientY - touch.y;
    if (Math.hypot(dx, dy) > 6) touch.moved = true;
    if (touch.moved) {
      const d = Math.max(84, hit.clientHeight * 0.31);
      tilt = [Math.min(1, Math.max(-1, touch.a + dx / d)), Math.min(1, Math.max(-1, touch.b - dy / d))];
      invalidate();
    }
  };
  hit.onpointerup = (e) => {
    if (touch?.id === e.pointerId) {
      if (!touch.moved) action();
      touch = null;
    }
  };
  hit.onpointercancel = hit.onlostpointercapture = () => (touch = null);
  hit.onclick = (e) => {
    if (e.detail === 0) action();
  };
  $('front-study').onclick = () => {
    tilt = [0, 0];
    scene.setPose(0, 0, true);
    invalidate();
  };
  return {
    sync,
    pose(x, y) {
      if (lab && scene && !macro && (current.detailed || selected().profile !== 'original')) {
        tilt = [y / 26, x / 23];
        invalidate();
      }
    },
    mode(on) {
      const next = getScene();
      lab = on;
      if (scene?.destroyed) {
        scene = null;
        activeCard = null;
        nodes = [];
        run = null;
      }
      document.body.classList.toggle('pill-lab', on);
      $('mode-pills').classList.toggle('active', on);
      $('mode-pills').setAttribute('aria-pressed', String(on));
      $('mode-blister').classList.toggle('active', !on && !!next?.med);
      $('mode-blister').setAttribute('aria-pressed', String(!on && !!next?.med));
      if (on) {
        makeGallery();
        scene = next;
        slot = 0;
        const model = current.model;
        if (next.baseline) next.setBaseline(false);
        choose(model, false);
        $('inspector').scrollTop = 0;
      }
      view(macro);
      if (!on) {
        for (const [med, shape] of originalSeats) {
          if (scene?.med === med) scene.setSampleShape(shape);
          else med.shape = shape;
        }
        scene?.drawGel();
        originalSeats.clear();
        scene = null;
        activeCard = null;
        nodes = [];
        run = null;
        paintKey = '';
      }
    },
  };
}
