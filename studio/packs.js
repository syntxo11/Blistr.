import { wrapper } from './engine/wrappers.js';
import {
  seriesIndex,
  series,
  ids,
  draw,
  readAlbum,
  gesture,
  grade,
  grades,
  colors,
  weight,
} from './engine/series.js';
import { PRESETS, sanitizeStyle } from './engine/materials.js';
import { BlisterScene } from './engine/blister.js';
const $ = (id) => document.getElementById(id);
const key = 'blistr.demo.album.1';
let ignoreTap = false,
  prize,
  owned = [],
  index = seriesIndex(location.hash),
  current,
  progress = 0,
  steps = 0,
  drag = null,
  mode,
  scene,
  lock = false,
  serial = 0;
try {
  owned = readAlbum(localStorage.getItem(key));
} catch {}
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const sample = (id) => (PRESETS[id].art ? 'art/' + PRESETS[id].art : 'samples/' + id) + '.webp';
function impact(b) {
  if (reduce.matches) return;
  const r = b.querySelector('.ring');
  r.animate(
    [
      { opacity: 0.95, transform: 'scale(.55)' },
      { opacity: 0, transform: 'scale(1.38)' },
    ],
    { duration: 480, easing: 'ease-out' },
  );
  b.querySelector('.wrap').animate(
    [
      { scale: '.84', rotate: '-7deg' },
      { scale: '1.11', rotate: '4deg', offset: 0.46 },
      { scale: '1', rotate: '0deg' },
    ],
    { duration: 410, easing: 'ease-out' },
  );
}
const buttons = series.map((pack, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'packet';
  b.dataset.kind = pack.id;
  b.innerHTML = '<span class="wrap"><canvas></canvas><i class="strip"></i><i class="ring"></i></span>';
  b.foil = wrapper(b, pack.id);
  function point(e, held) {
    const r = b.getBoundingClientRect(),
      u = (e.clientX - r.left) / r.width,
      v = (e.clientY - r.top) / r.height;
    b.foil.touch(u, v, held ? 1 : 0);
    if (!reduce.matches && i !== 2) {
      b.style.setProperty('--rx', (v - 0.5) * -21 + 'deg');
      b.style.setProperty('--ry', (u - 0.5) * 29 + 'deg');
    }
  }
  function release() {
    b.foil.touch(0.5, 0.5, 0);
    b.style.removeProperty('--rx');
    b.style.removeProperty('--ry');
    b.classList.remove('held');
  }
  b.addEventListener('pointerdown', (e) => {
    if (drag || lock || !e.isPrimary || e.button !== 0) return;
    ignoreTap = false;
    const r = b.getBoundingClientRect();
    const canOpen = i === index;
    drag = {
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
      i,
      w: b.offsetWidth,
      h: b.offsetHeight,
      canOpen,
      seam: i === 0 && canOpen && e.clientY - r.top < r.height * 0.29,
    };
    b.setPointerCapture(e.pointerId);
    if (canOpen) {
      point(e, true);
      b.classList.add('held');
    }
  });
  b.onpointermove = (e) => {
    if (lock || i !== index) return;
    if (!drag) {
      if (e.pointerType === 'mouse') point(e, false);
      return;
    }
    if (drag.id !== e.pointerId || i !== drag.i) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.axis && Math.hypot(dx, dy) > 9)
      drag.axis = Math.abs(dx) > Math.abs(dy) * 1.3 && !(drag.seam && dx > 0) ? 'browse' : 'tear';
    if (drag.axis === 'browse') {
      release();
      return;
    }
    point(e, true);
    if (i !== 2 && drag.axis === 'tear' && (i !== 0 || drag.seam))
      advance(gesture(pack.id, dx, dy, drag.w, drag.h));
  };
  b.onpointerleave = () => {
    if (!drag && b.foil) release();
  };
  b.onpointerup = (e) => {
    if (drag?.id !== e.pointerId || i !== drag.i) return;
    const g = drag,
      dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    release();
    drag = null;
    ignoreTap = Math.hypot(dx, dy) > 9;
    if (!ignoreTap) return;
    const browse =
      g.axis === 'browse' || (!g.axis && Math.abs(dx) > 1.3 * Math.abs(dy) && !(g.seam && dx > 0));
    if (browse) {
      if (Math.abs(dx) >= Math.min(52, g.w * 0.32)) select(index + (dx < 0 ? 1 : -1));
      return;
    }
    if (!g.canOpen || i === 2) return;
    const distance = gesture(pack.id, dx, dy, g.w, g.h);
    if ((i !== 0 || g.seam) && Math.max(distance, progress) >= 0.79) openPack();
    else advance(0);
  };
  b.onpointercancel = b.onlostpointercapture = (e) => {
    if (drag?.id !== e.pointerId || drag.i !== i) return;
    release();
    drag = null;
    ignoreTap = true;
    if (!lock && i === index && i !== 2) advance(0);
  };
  b.onclick = (e) => {
    if (lock || (e.detail && ignoreTap)) return;
    if (i !== index) select(i);
    else if (i === 2 || e.detail === 0) openPack();
  };
  $('rack').append(b);
  return b;
});
// Swiping an empty part of the track also navigates, without an opening.
const rack = $('rack');
rack.onpointerdown = (e) => {
  if (e.target !== rack || !e.isPrimary || e.button !== 0 || drag || lock) return;
  drag = { i: -1, id: e.pointerId, x: e.clientX, y: e.clientY };
  rack.setPointerCapture(e.pointerId);
};
rack.onpointerup = (e) => {
  if (drag?.i !== -1 || e.pointerId !== drag.id) return;
  const x = e.clientX - drag.x,
    y = e.clientY - drag.y;
  drag = null;
  if (Math.abs(x) > 44 && Math.abs(x) > 1.3 * Math.abs(y)) select(index + (x < 0 ? 1 : -1));
};
rack.onpointercancel = rack.onlostpointercapture = (e) => {
  if (drag?.i === -1 && drag.id === e.pointerId) drag = null;
};
function show(page) {
  drag = null;
  mode = page;
  serial++;
  scene?.destroy();
  scene = null;
  for (const p of ['shop', 'library', 'reward']) $(p).hidden = p !== page;
  $('shelf').setAttribute('aria-pressed', String(page === 'shop'));
  $('album').setAttribute('aria-pressed', String(page === 'library'));
  $('count').textContent = owned.length + '/' + ids.length;
  scrollTo(0, 0);
}
function advance(p) {
  progress = p;
  const energy = Math.min(1, p * 1.6);
  $('shop').style.setProperty('--energy', energy);
  $('rarity').textContent = p >= 0.22 ? '✦ ' + grades[grade(prize)] + ' ✦' : '';
  $('rarity').style.opacity = p >= 0.22 ? '1' : '0';
  buttons[index].foil.progress(p);
  buttons[index].style.setProperty('--p', p);
  if (drag) return;
  $('steps').innerHTML = Array.from(
    { length: 4 },
    (_, i) => '<i class="' + ((index === 2 ? i < steps : i === index) ? 'on' : '') + '"></i>',
  ).join('');
}
function select(i) {
  if (lock) return;
  if (drag) ignoreTap = true;
  index = (i + 4) % 4;
  current = series[index];
  steps = 0;
  drag = null;
  show('shop');
  history.replaceState(null, '', '#' + current.id);
  document.body.style.setProperty('--accent', current.accent);
  $('title').textContent = current.title;
  $('series').textContent = '0' + (index + 1) + '  /  ' + current.type;
  $('hint').textContent = current.hint;
  $('open').textContent = index === 2 ? 'Торкнутись · 0/4' : 'Відкрити пак';
  $('contents').textContent =
    'Вміст пака · ' +
    current.items.filter((id) => owned.includes(id)).length +
    '/' +
    current.items.length +
    ' зібрано';
  buttons.forEach((b, j) => {
    const next = ['center', 'right', 'away', 'left'][(j - index + 4) % 4];
    const old = b.dataset.place;
    for (const a of b.getAnimations()) if (!a.transitionProperty) a.cancel();
    b.classList.toggle('edge-entry', old !== 'center' && next !== 'center');
    for (const node of b.querySelectorAll('.wrap,.ring'))
      for (const a of node.getAnimations()) if (!a.animationName) a.cancel();
    b.dataset.place = next;
    // Never send the hidden item through the middle of the stage on wraparound.
    if (!reduce.matches && old && old !== next && next !== 'center' && next !== 'away' && old !== 'center') {
      b.animate(
        [
          { opacity: 0, translate: (next === 'left' ? '-66%' : '-34%') + ' -50%' },
          { opacity: 0.54, translate: '-50% -50%' },
        ],
        { duration: 270, easing: 'ease-out' },
      );
    }
    b.foil.reset();
    b.classList.remove('held');
    b.style.removeProperty('--rx');
    b.style.removeProperty('--ry');
    b.tabIndex = b.dataset.place === 'away' ? -1 : 0;
    b.inert = b.tabIndex === -1;
    b.style.setProperty('--p', 0);
    b.setAttribute('aria-label', j === index ? current.hint : 'Вибрати ' + series[j].title);
  });
  prize = draw(current.items, owned);
  $('shop').style.setProperty('--loot', colors[grade(prize)]);
  buttons[index].foil.setPrize(sample(prize), colors[grade(prize)]);
  advance(0);
}
function remember(id) {
  if (owned.includes(id)) owned.splice(owned.indexOf(id), 1);
  owned.push(id);
  try {
    localStorage.setItem(key, JSON.stringify(owned));
  } catch {
    $('note').textContent = 'Сховище недоступне. Колекція діє до перезавантаження.';
  }
}
async function openPack() {
  if (lock || mode !== 'shop') return;
  if (index === 2) {
    impact(buttons[index]);
    steps++;
    advance(steps / 4);
    $('open').textContent = 'Торкнутись · ' + steps + '/4';
    if (steps < 4) return;
  }
  lock = true;
  advance(1);
  buttons[index].foil.burst();
  $('shop').classList.add('opening');
  $('shop').inert = true;
  const id = prize,
    fresh = !owned.includes(id);
  await new Promise((resolve) => setTimeout(resolve, reduce.matches ? 0 : 1000));
  remember(id);
  $('shop').inert = false;
  $('shop').classList.remove('opening');
  lock = false;
  preview(id, fresh ? 'Новий скін' : 'Уже в колекції');
}
function preview(id, label) {
  show('reward');
  const seq = serial,
    s = sanitizeStyle(PRESETS[id]);
  $('skin').textContent = s.name;
  $('badge').textContent = current.title + ' · ' + grades[grade(id)] + ' · ' + label;
  document.body.style.setProperty('--accent', colors[grade(id)]);
  $('description').textContent = s.description;
  $('wear').href = './?skin=' + encodeURIComponent(s.name) + '#blister';
  $('again').textContent =
    label === 'Перегляд' || label === 'Зібрано' ? '← Назад до списку' : 'Наступний пак';
  $('again').onclick = () =>
    label === 'Перегляд' || label === 'Зібрано' ? library(lastAlbum) : select(index);
  scene = new BlisterScene($('preview'), { onPose: () => {}, onFrame: () => {}, onInfo: () => {} });
  scene.testingBlocked = true;
  scene.setStyle(s);
  scene.init().then(() => {
    if (seq !== serial) return;
    scene.setPose(0, 0, true);
    if (!reduce.matches) {
      const start = performance.now();
      function tilt(t) {
        if (seq !== serial) return;
        const a = Math.min(1, (t - start) / 1250);
        scene.setPose(-8 * Math.sin(a * Math.PI), 18 * Math.sin(a * Math.PI * 2) * (1 - a), true);
        if (a < 1) requestAnimationFrame(tilt);
      }
      requestAnimationFrame(tilt);
    }
  });
  $('wear').focus({ preventScroll: true });
}
let lastAlbum = false;
function library(all) {
  if (lock) return;
  document.body.style.setProperty('--accent', current.accent);
  show('library');
  lastAlbum = all;
  const list = all ? [...ids].sort((a, b) => grade(b) - grade(a)) : current.items;
  $('category').textContent = all ? 'Колекція · ' + owned.length + ' / ' + ids.length : current.title;
  $('library-title').textContent = all ? 'Скіни блістера' : 'Вміст пака';
  $('items').replaceChildren(
    ...list.map((id) => {
      const p = PRESETS[id],
        b = document.createElement('button'),
        img = new Image(),
        title = document.createElement('b'),
        status = document.createElement('small');
      img.alt = '';
      img.src = './assets/' + (p.art ? 'art/' + p.art : 'samples/' + id) + '.webp';
      title.textContent = p.name.split(' · ').at((id >= 9 && id <= 11) || (id >= 15 && id <= 19) ? -1 : 0);
      status.textContent = owned.includes(id) ? '✓ Зібрано' : 'Перегляд';
      if (owned.includes(id)) status.className = 'got';
      const rank = document.createElement('small');
      rank.style.color = colors[grade(id)];
      const pool = series.find((s) => s.items.includes(id)).items;
      const missing = pool.filter((x) => !owned.includes(x)),
        available = missing.length ? missing : pool.filter((x) => x !== owned.at(-1));
      const odds = available.includes(id)
        ? (100 * weight(id)) / available.reduce((a, x) => a + weight(x), 0)
        : 0;
      rank.textContent = grades[grade(id)] + (all ? '' : ' · ' + odds.toFixed(1) + '%');
      b.append(img, title, rank, status);
      b.onclick = () => {
        index = series.findIndex((x) => x.items.includes(id));
        current = series[index];
        document.body.style.setProperty('--accent', current.accent);
        preview(id, status.textContent === 'Перегляд' ? 'Перегляд' : 'Зібрано');
      };
      return b;
    }),
  );
}
$('shuffle').onclick = () => {
  if (lock || drag) return;
  select((index + 1 + Math.floor(Math.random() * 3)) % 4);
  if (index === 2) steps = 3;
  openPack();
};
$('prev').onclick = () => select(index - 1);
$('next').onclick = () => select(index + 1);
$('open').onclick = openPack;
$('contents').onclick = () => library(false);
$('album').onclick = () => library(true);
$('shelf').onclick = $('return').onclick = () => select(index);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') select(index);
  if (mode === 'shop' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft'))
    select(index + (e.key === 'ArrowRight' ? 1 : -1));
});
select(index);
window.addEventListener('hashchange', () => select(seriesIndex(location.hash)));
