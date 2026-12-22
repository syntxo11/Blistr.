import { read, save, reserve, redeem, advancePulse, art, all as catalogue } from './collection/vault.js';
import { wrapper } from './collection/wrappers.js';
import {
  series as pools,
  commitPoint,
  gesture,
  grade,
  colors,
  weight,
  skinTitle,
} from './collection/series.js';
import { PRESETS, sanitizeStyle, visibleStyle } from './collection/materials.js';
import { BlisterScene } from './collection/blister.js';
import { applyDesign, contrast } from './collection/collection-design.js';
export function openCollection(
  panel,
  meds,
  initial,
  uk,
  child,
  done,
  haptic = () => {},
  limited = false,
  options = {},
) {
  const loadState = options.store?.read ?? read,
    persist = options.store?.save ?? save;
  let design = applyDesign(panel, options.design);
  const $ = (id) => panel.querySelector('#' + id),
    t = (en, ua) => (uk ? ua : en);
  const grades = uk
    ? ['Базовий', 'Особливий', 'Рідкісний', 'Епічний', 'Легендарний']
    : ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
  const series = pools.map((s) => ({ ...s }));
  let v = loadState(),
    filter = 0,
    target = initial,
    previewId = null,
    disposed = false;
  const medName = (m) => m?.name?.trim() || t('New blister', 'Новий блістер');
  let previewList = false,
    lastAlbum = false,
    savedList = null,
    sort = 'default',
    returnToPack = false;
  const sortButton = $('sort-skins'),
    picker = $('apply-picker'),
    menu = $('med-options'),
    wear = $('wear');
  menu.hidden = true;
  menu.setAttribute('aria-label', t('Apply to', 'Застосувати до'));
  const sorts = [
    ['default', t('Owned first', 'Спочатку мої')],
    ['desc', t('Rarest first', 'Спочатку найрідкісніші')],
    ['asc', t('Common first', 'Спочатку найпоширеніші')],
    ['name', t('Name (A–Z)', 'Назва (A–Z)')],
  ];
  function showSort() {
    const label =
      sort === 'default' && !lastAlbum
        ? t('Pack order', 'Порядок у паку')
        : sorts.find(([key]) => key === sort)[1];
    sortButton.dataset.sort = sort;
    sortButton.title = t('Sort skins', 'Сортувати скіни') + ' · ' + label;
    sortButton.setAttribute('aria-label', sortButton.title);
  }
  let menuEvents;
  function positionMenu() {
    if (menu.hidden) return;
    const rect = picker.getBoundingClientRect();
    const bounds = panel.getBoundingClientRect();
    const bottom = Math.min(bounds.bottom, $('deck').getBoundingClientRect().bottom);
    const top = panel.querySelector('header').getBoundingClientRect().bottom;
    const below = bottom - rect.bottom - 6 - parseFloat(getComputedStyle(picker.parentElement).paddingBottom);
    const above = rect.top - top - 14;
    const up = below < Math.min(menu.scrollHeight + 2, 222) && above > below;
    menu.dataset.side = up ? 'above' : 'below';
    menu.style.setProperty('--room', Math.floor(Math.max(0, up ? above : below)) + 'px');
  }
  function closeMeds(restore = false) {
    if (menu.hidden) return;
    menuEvents.abort();
    menu.hidden = true;
    wear.setAttribute('aria-expanded', 'false');
    if (restore) wear.focus({ preventScroll: true });
  }
  function focusMed(i) {
    const count = menu.children.length;
    const row = menu.children[(i + count) % count];
    row.focus({ preventScroll: true });
    if (row.offsetTop < menu.scrollTop) menu.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > menu.scrollTop + menu.clientHeight)
      menu.scrollTop = row.offsetTop + row.offsetHeight - menu.clientHeight;
  }
  function openMeds(last = false) {
    if (!menu.hidden || disposed || mode !== 'reward' || meds.length < 2) return;
    const skin = previewId;
    menu.replaceChildren(
      ...meds.map((med, i) => {
        const row = document.createElement('button'),
          name = document.createElement('span');
        const same = meds.some(
          (other) => other !== med && medName(other) === medName(med) && other.strength === med.strength,
        );
        name.textContent = medName(med) + (same ? ' · ' + (i + 1) : '');
        row.type = 'button';
        row.tabIndex = -1;
        row.setAttribute('role', 'menuitem');
        row.append(name);
        if (med.strength) {
          const strength = document.createElement('small');
          strength.textContent = med.strength;
          row.append(strength);
        }
        if (med.skinId === skin) {
          row.dataset.applied = 'true';
          row.setAttribute(
            'aria-label',
            [name.textContent, med.strength, t('Applied', 'Застосовано')].filter(Boolean).join(' · '),
          );
        }
        row.onclick = () => {
          if (menu.hidden || disposed || mode !== 'reward' || skin !== previewId) return;
          closeMeds();
          done(med, skin);
        };
        return row;
      }),
    );
    menu.hidden = false;
    wear.setAttribute('aria-expanded', 'true');
    positionMenu();
    menu.scrollTop = 0;
    menuEvents = new AbortController();
    const { signal } = menuEvents;
    const outside = (e) => {
      if (!e.composedPath().includes(picker)) closeMeds();
    };
    document.addEventListener('pointerdown', outside, { capture: true, signal });
    document.addEventListener('focusin', outside, { capture: true, signal });
    window.addEventListener('resize', positionMenu, { passive: true, signal });
    panel.addEventListener('scroll', positionMenu, { passive: true, signal });
    focusMed(last ? -1 : 0);
  }
  picker.onkeydown = (e) => {
    if (wear.getAttribute('aria-haspopup') !== 'menu') return;
    if (menu.hidden) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openMeds(e.key === 'ArrowUp');
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMeds(true);
      return;
    }
    const i = Array.from(menu.children).indexOf(e.target);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
    if (Number.isInteger(next)) {
      e.preventDefault();
      focusMed(next);
    }
  };
  sortButton.onclick = () => {
    if (lock || disposed || mode !== 'library') return;
    sort = sorts[(sorts.findIndex(([key]) => key === sort) + 1) % sorts.length][0];
    showSort();
    reorderTiles();
    haptic(5);
  };
  function applyLabel() {
    const unlocked = owned.includes(previewId);
    const b = wear;
    b.textContent = !unlocked
      ? t('View pack · ', 'До пака · ') + current.title
      : !meds.length
        ? t('Add a medication first', 'Спочатку додай препарат')
        : t('Apply', 'Застосувати');
    b.disabled = unlocked && !meds.length;
    if (unlocked && meds.length > 1) {
      b.setAttribute('aria-haspopup', 'menu');
      b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-controls', 'med-options');
    } else {
      for (const key of ['aria-haspopup', 'aria-expanded', 'aria-controls']) b.removeAttribute(key);
    }
    b.onclick = () => {
      if (lock || disposed || mode !== 'reward') return;
      if (!unlocked) {
        returnToPack = true;
        select(index);
        return;
      }
      if (!meds.length) return;
      if (meds.length === 1) {
        done(meds[0], previewId);
        return;
      }
      if (menu.hidden) openMeds();
      else closeMeds(true);
    };
  }
  function back() {
    if (rules.open) {
      rules.close();
      return;
    }
    if (lock || disposed) return;
    if (!menu.hidden) {
      closeMeds(true);
      return;
    }
    if (mode === 'reward') {
      if (previewList && savedList) {
        restoreList();
        return;
      }
      select(index);
      buttons[index].focus({ preventScroll: true });
      return;
    }
    if (mode === 'library' && !lastAlbum) {
      select(index);
      $('contents').focus({ preventScroll: true });
      return;
    }
    if (mode === 'shop' && returnToPack && savedList) {
      restoreList();
      return;
    }
    done();
  }
  $('quit').onclick = back;
  const proceed = $('continue-pack');
  proceed.textContent = t('Continue', 'Продовжити');
  proceed.onclick = () => {
    if (mode !== 'reward' || lock || disposed || previewList) return;
    closeMeds();
    back();
  };
  panel.lang = uk ? 'uk' : 'en';
  if (!uk) {
    $('prev').setAttribute('aria-label', 'Previous pack');
    $('next').setAttribute('aria-label', 'Next pack');
    $('album').firstChild.textContent = 'Skins ';
    $('shelf').textContent = 'Packs';

    series.forEach((s, i) => {
      s.hint = [
        'Swipe right along the seam',
        'Pull upwards to reveal',
        'Tap the star',
        'Peel down from the corner',
      ][i];
      s.type = ['Technical', 'Illustration', 'Prism', 'Blistr'][i];
    });
  }
  const info = $('pack-info'),
    rules = $('pack-rules');
  info.setAttribute('aria-label', t('How packs work', 'Як працюють паки'));
  $('rules-title').textContent = info.getAttribute('aria-label');
  $('rules-close').setAttribute('aria-label', t('Close', 'Закрити'));
  $('rules-choose').textContent = t(
    'Each pack gives you one skin. Open as many as you like.',
    'В одному паку — один скін. Кількість відкриттів необмежена.',
  );
  $('rules-apply').textContent = t(
    'Choose Apply to use the skin or Continue to return to the packs.',
    'Натисни «Застосувати», щоб змінити скін, або «Продовжити», щоб повернутися до паків.',
  );
  const instructions = [
    t('Slide right along the top seam.', 'Проведи вправо вздовж верхнього шва.'),
    t('Pull the pack upwards.', 'Потягни пак угору.'),
    t(
      'Tap the star four times. Its rarity can increase.',
      'Торкнися зірки чотири рази. Рідкість може зрости.',
    ),
    t('Peel down from the corner.', 'Потягни плівку від кутика вниз.'),
  ];
  for (const [i, item] of series.entries()) {
    const row = document.createElement('li'),
      title = document.createElement('b');
    title.textContent = item.title;
    row.append(title, document.createTextNode(instructions[i]));
    $('rules-steps').append(row);
  }
  info.onclick = () => {
    if (disposed || lock || drag || mode !== 'shop' || rules.open) return;
    Array.from($('rules-steps').children).forEach((row, i) =>
      row.toggleAttribute('data-current', i === index),
    );
    rules.showModal();
  };
  rules.addEventListener('close', () => {
    if (!disposed && !info.hidden) info.focus({ preventScroll: true });
  });
  rules.addEventListener('click', (e) => {
    if (e.target !== rules) return;
    const r = rules.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) rules.close();
  });
  const rank = grade;

  let ignoreTap = false,
    prize,
    reservation,
    owned = [],
    index = 3,
    current,
    progress = 0,
    drag = null,
    mode,
    scene,
    lock = false,
    serial = 0;
  owned = v.owned;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = {
    get matches() {
      return limited || media.matches;
    },
  };
  panel.classList.toggle('limited', reduce.matches);
  const tabs = series.map((item, i) => {
    const b = document.createElement('button');
    b.textContent = item.title;
    b.onclick = () => {
      if (index !== i) {
        haptic(7);
        select(i);
      }
    };
    $('series-list').append(b);
    return b;
  });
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
    b.innerHTML =
      '<span class="wrap"><canvas></canvas><i class="strip" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 12h16M13 5l7 7-7 7"/></svg></i><i class="ring"></i></span>';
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
      const canOpen = i === index && !!reservation;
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
    function pull(e, end) {
      const g = drag;
      if (!g || g.id !== e.pointerId || i !== g.i || lock) return;
      const dx = e.clientX - g.x,
        dy = e.clientY - g.y;
      if (!g.axis && Math.hypot(dx, dy) > 5) {
        const inSeam = g.seam && dx > 0;
        g.axis = Math.abs(dx) > Math.abs(dy) * 1.3 && !inSeam ? 'browse' : 'tear';
      }
      if (g.axis === 'browse') {
        release();
        if (end) {
          drag = null;
          ignoreTap = true;
          if (Math.abs(dx) >= Math.min(52, g.w * 0.32)) select(index + (dx < 0 ? 1 : -1));
        }
        return;
      }
      const canPull = g.canOpen && i !== 2 && (i !== 0 || g.seam);
      if (g.canOpen && !end) point(e, true);
      if (canPull && g.axis === 'tear') {
        const fraction = gesture(pack.id, dx, dy, g.w, g.h);
        advance(Math.min(commitPoint, fraction), true);
        if (fraction >= commitPoint) {
          release();
          drag = null;
          ignoreTap = true;
          openPack();
          return;
        }
      }
      if (end) {
        release();
        drag = null;
        ignoreTap = !!g.axis || canPull;
        if (canPull && progress > 0) advance(0);
      }
    }
    b.onpointermove = (e) => {
      if (!drag) {
        if (!lock && i === index && reservation && e.pointerType === 'mouse') point(e, false);
        return;
      }
      pull(e, false);
    };
    b.onpointerleave = () => {
      if (!drag && b.foil) release();
    };
    b.onpointerup = (e) => pull(e, true);
    b.onpointercancel = b.onlostpointercapture = (e) => {
      if (drag?.id !== e.pointerId || drag.i !== i) return;
      release();
      drag = null;
      ignoreTap = true;
      if (!lock && i === index && i !== 2) advance(0);
    };
    b.onclick = (e) => {
      if (lock || (e.detail && ignoreTap)) return;
      if (i !== index) {
        select(i);
        return;
      }
      // Real pointers must pull. Keyboard and assistive activation have no drag.
      if (i === 2 || (!e.detail && !e.pointerType)) openPack();
      else if (reservation && !reduce.matches)
        b.querySelector('.strip svg')?.animate([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], {
          duration: 280,
        });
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
  function refreshReservation() {
    if (!disposed && !lock && !drag && mode === 'shop' && !document.hidden) select(index);
  }
  function report() {
    options.onState?.({ page: mode, index, focused: lock, id: previewId });
  }
  function paintSeries() {
    const color = design[current.id];
    panel.style.setProperty('--accent', color);
    panel.style.setProperty('--on-accent', contrast(color));
  }
  function updateDesign(input) {
    design = applyDesign(panel, input);
    if (mode !== 'reward') paintSeries();
  }
  // Follow the real button widths, including the collection count and locale.
  const highlight = document.createElement('span');
  highlight.className = 'collection-indicator';
  highlight.setAttribute('aria-hidden', 'true');
  let currentTab = null,
    travel = null,
    arrival = null;
  function switchCollectionTab(inAlbum, page) {
    const next = inAlbum ? $('album') : $('shelf');
    $('shelf').setAttribute('aria-pressed', String(!inAlbum));
    $('album').setAttribute('aria-pressed', String(inAlbum));
    if (currentTab === next) return;
    const animate = currentTab && !reduce.matches && highlight.animate && highlight.isConnected;
    const from = animate && highlight.getBoundingClientRect();
    travel?.cancel();
    arrival?.cancel();
    next.append(highlight);
    currentTab = next;
    if (!animate) return;
    const to = highlight.getBoundingClientRect();
    if (to.width && from.width) {
      const dx = from.left - to.left,
        ratio = from.width / to.width;
      travel = highlight.animate(
        [
          { transform: 'translateX(' + dx + 'px) scaleX(' + ratio + ')' },
          { transform: 'translateX(0) scaleX(1)' },
        ],
        { duration: 270, easing: 'cubic-bezier(.22,.85,.25,1.055)' },
      );
    }
    if (page !== 'reward')
      arrival = $(page).animate(
        [
          { transform: 'translateX(' + (inAlbum ? 18 : -18) + 'px)', opacity: 0.28 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 218, easing: 'cubic-bezier(.2,.72,.24,1)' },
      );
  }
  function show(page) {
    closeMeds();
    if (page !== mode) arrival?.cancel();
    panel.dataset.page = page;
    $('note').hidden = true;
    sortButton.hidden = page !== 'library';
    info.hidden = page !== 'shop';
    if (info.hidden && rules.open) rules.close();
    $('quit').setAttribute('aria-label', t('Back', 'Назад'));
    options.onPreview?.(null);
    drag = null;
    mode = page;
    serial++;
    scene?.destroy();
    scene = null;
    $('preview').onpointerdown = $('preview').onpointermove = $('preview').onlostpointercapture = null;
    $('preview').replaceChildren();
    $('wear').onclick = null;
    drag = null;
    for (const p of ['shop', 'library', 'reward']) $(p).hidden = p !== page;
    const inAlbum = lastAlbum && (page === 'library' || (page === 'reward' && previewList));
    $('count').textContent = owned.length + '/' + catalogue.length;
    switchCollectionTab(inAlbum, page);
    panel.scrollTop = 0;
  }
  function advance(p, manual = false) {
    progress = p;
    const reveal = index === 2 ? p > 0 : $('shop').classList.contains('opening');
    const visible = reveal && prize != null;
    $('shop').style.setProperty('--energy', visible ? Math.min(1, p * 1.6) : 0);
    const label = visible ? '✦ ' + grades[grade(prize)] + ' ✦' : '';
    if ($('rarity').textContent !== label) $('rarity').textContent = label;
    $('rarity').style.opacity = visible ? '1' : '0';
    buttons[index].foil.progress(p, manual);
    buttons[index].style.setProperty('--p', p);
  }
  function indicators(taps = 0) {
    $('shop').dataset.pulse = String(taps > 0);
    Array.from($('steps').children).forEach((el, j) =>
      el.classList.toggle('on', taps ? j < taps : j === index),
    );
  }
  // Four independent presses. A return to this series restores the same
  // reservation, its strongest tier and its completed beats.
  function syncPulse() {
    const taps = reservation.taps ?? 0;
    const tone = taps ? colors[grade(prize)] : design.pulse;
    const hint = taps
      ? current.hint + ' · ' + taps + '/4'
      : t('Tap the star 4 times', 'Торкнися зірки 4 рази');
    $('shop').style.setProperty('--loot', tone);
    $('hint').textContent = hint;
    buttons[index].setAttribute('aria-label', hint);
    buttons[index].foil.tint(tone);
    advance(taps / 4);
    indicators(taps);
  }
  function select(i) {
    if (lock || disposed) return;
    if (drag) ignoreTap = true;
    v = loadState();
    owned = v.owned;
    // Resume a pre-rollback draw in its original series. The new carousel has
    // no exclusive screen. Keep the saved reward, token, tickets and collection.
    if (v.opening != null) {
      const legacy = { ...v, opening: null };
      if (persist(legacy)) v = legacy;
    }
    index = (i + 4) % 4;
    current = series[index];
    drag = null;
    show('shop');
    paintSeries();
    $('title').textContent = current.title;
    $('series').textContent = '0' + (index + 1) + '  /  ' + current.type;
    $('hint').textContent = current.hint;
    tabs.forEach((b, j) => b.setAttribute('aria-pressed', String(j === index)));
    $('contents').textContent =
      t('Contents · ', 'Вміст пака · ') +
      current.items.filter((id) => owned.includes(id)).length +
      '/' +
      current.items.length +
      t(' owned', ' зібрано');
    buttons.forEach((b, j) => {
      b.foil ??= wrapper(b, series[j].id, reduce);
      const next = ['center', 'right', 'away', 'left'][(j - index + 4) % 4];
      const old = b.dataset.place;
      for (const a of b.getAnimations()) if (!a.transitionProperty) a.cancel();
      b.classList.toggle('edge-entry', old !== 'center' && next !== 'center');
      for (const node of b.querySelectorAll('.wrap,.ring'))
        for (const a of node.getAnimations()) if (!a.animationName) a.cancel();
      b.dataset.place = next;
      // Never send the hidden item through the middle of the stage on wraparound.
      if (
        !reduce.matches &&
        old &&
        old !== next &&
        next !== 'center' &&
        next !== 'away' &&
        old !== 'center'
      ) {
        b.animate(
          [
            { opacity: 0, translate: (next === 'left' ? '-66%' : '-34%') + ' -50%' },
            { opacity: design.sideOpacity / 100, translate: '-50% -50%' },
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
      b.setAttribute(
        'aria-label',
        j === index ? $('hint').textContent : t('Select ', 'Вибрати ') + series[j].title,
      );
    });
    if (v.unreadable)
      $('hint').textContent = t('Cannot read the collection.', 'Не вдалося прочитати колекцію.');
    reservation = reserve(v, index, false, persist);
    if (!reservation && !v.unreadable) {
      $('hint').textContent = t(
        'Cannot save. Check browser storage.',
        'Не вдалося зберегти. Перевір сховище браузера.',
      );
    }
    prize = reservation?.id;
    $('shop').dataset.locked = String(!reservation);
    $('shop').style.setProperty('--loot', current.accent);
    buttons.forEach((b, j) => b.setAttribute('aria-disabled', String(j === index && !reservation)));
    if (!reservation)
      buttons[index].setAttribute('aria-label', current.title + ' · ' + $('hint').textContent);
    const pulse = index === 2 && !!reservation;
    if (pulse) syncPulse();
    else {
      advance(0);
      indicators();
    }
    report();
  }
  async function openPack() {
    if (lock || disposed || mode !== 'shop' || !reservation) return;
    lock = true;
    panel.inert = true;
    report();
    const chosen = index,
      token = reservation.token,
      previous = prize;
    let id = prize;
    const commit = () => {
      if (disposed) return 'changed';
      const latest = loadState();
      const step = chosen === 2 ? advancePulse(latest, token, reservation.taps ?? 0) : null;
      const next = chosen === 2 ? step?.next : redeem(latest, chosen, id, token);
      if (!next) return 'changed';
      if (!persist(next)) return 'error';
      if (step) {
        reservation = step.entry;
        id = prize = step.entry.id;
      }
      v = next;
      return 'ok';
    };
    let result;
    try {
      result =
        navigator.locks && !options.store
          ? await navigator.locks.request('blistr-collection', commit)
          : commit();
    } catch {
      result = 'error';
    }
    if (disposed) return;
    if (result !== 'ok') {
      lock = false;
      panel.inert = false;
      select(index);
      $('hint').textContent =
        result === 'changed'
          ? t('Collection updated. Try again.', 'Колекцію оновлено. Спробуй ще раз.')
          : t('Cannot save. Check browser storage.', 'Не вдалося зберегти. Перевір сховище браузера.');
      return;
    }
    if (chosen === 2) {
      syncPulse();
      impact(buttons[chosen]);
      if (reservation.taps < 4) {
        lock = panel.inert = false;
        report();
        buttons[chosen].focus({ preventScroll: true });
        haptic(grade(id) > grade(previous) ? [12, 28, 21] : 6 + reservation.taps * 3);
        return;
      }
    }
    const fresh = !owned.includes(id);
    owned = v.owned;
    // Only a committed draw can display the actual skin.
    $('shop').style.setProperty('--loot', colors[grade(id)]);
    if (chosen !== 2) buttons[chosen].foil.setPrize(sample(id), colors[grade(id)]);
    $('shop').classList.add('opening');
    buttons[index].foil.burst();
    haptic([14, 42, 24]);
    const start = performance.now(),
      from = progress;
    await new Promise((resolve) => {
      function pull(now) {
        if (disposed || reduce.matches) {
          resolve();
          return;
        }
        const age = now - start,
          f = Math.min(1, Math.max(0, age / 490));
        if (chosen !== 2 && f < 1) advance(from + (1 - from) * f * f * (3 - 2 * f));
        else if (progress !== 1) advance(1);
        if (age < 1010) requestAnimationFrame(pull);
        else resolve();
      }
      requestAnimationFrame(pull);
    });
    if (disposed) return;
    panel.inert = false;
    $('shop').classList.remove('opening');
    lock = false;
    preview(id, fresh ? t('New skin', 'Новий скін') : t('Collected', 'Уже в колекції'));
  }
  function preview(id, label, fromList = false) {
    previewList = fromList;
    show('reward');
    proceed.hidden = fromList;
    const seq = serial,
      s = visibleStyle(sanitizeStyle(PRESETS[id]));
    $('skin').textContent = skinTitle(id);
    $('badge').textContent = current.title + ' · ' + grades[rank(id)] + ' · ' + label;
    panel.style.setProperty('--accent', colors[rank(id)]);
    panel.style.setProperty('--on-accent', contrast(colors[rank(id)]));
    $('description').textContent = design.showBadge ? '' : current.title + '  /  ' + grades[rank(id)];
    previewId = id;
    applyLabel();
    report();
    scene = new BlisterScene($('preview'), {
      specimen: target ? { ...target, taken: { ...target.taken }, foilTears: { ...target.foilTears } } : null,
      onPose: () => {},
      onFrame: () => {},
      onInfo: () => {},
    });
    scene.controller.paint(true);
    scene.inner.inert = true;
    scene.testingBlocked = true;
    scene.setStyle(s);
    scene.init().then(() => {
      if (seq !== serial) return;
      scene.setPose(0, 0, true);
      let manual = false;
      const area = $('preview');
      let origin;
      const ctrl = scene.controller;
      area.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0 || serial !== seq) return;
        manual = true;
        ctrl.holdPose();
        ctrl.previewDrag = e.pointerType || true;
        origin = { x: e.clientX, y: e.clientY, pose: { ...ctrl.pose }, id: e.pointerId };
        area.setPointerCapture(e.pointerId);
      };
      area.onpointermove = (e) => {
        if (origin?.id !== e.pointerId || serial !== seq) return;
        const next = window.BlistrPack.dragPose(
          origin.pose,
          e.clientX - origin.x,
          e.clientY - origin.y,
          ctrl.size,
          e.pointerType === 'touch',
        );
        ctrl.targetPose(next.x, next.y);
      };
      area.onlostpointercapture = (e) => {
        if (serial !== seq || origin?.id !== e.pointerId) return;
        origin = null;
        ctrl.previewDrag = false;
        ctrl.targetPose(0, 0, true);
      };
      const usingTilt = options.onPreview?.(ctrl);
      if (!reduce.matches && !usingTilt) {
        const start = performance.now();
        function tilt(t) {
          if (manual || reduce.matches) return;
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
  const listSignature = (state) => JSON.stringify([state.owned, state.stars]);
  function restoreList() {
    returnToPack = false;
    const { offset, focus, seriesIndex, signature } = savedList;
    index = seriesIndex;
    current = series[index];
    // A locked preview can lead to a pack, and a new reward can change both
    // the grid order and which entries belong in the selected filter.
    if (signature !== listSignature(loadState())) library(lastAlbum);
    else {
      paintSeries();
      show('library');
      report();
    }
    panel.scrollTop = offset;
    const restore = focus?.isConnected
      ? focus
      : $('items').querySelector('[data-skin="' + focus?.dataset.skin + '"]');
    (restore ?? $('quit')).focus({ preventScroll: true });
  }
  function orderedSkins(all) {
    const list = (all ? catalogue : current.items).filter(
      (id) => !all || [true, v.stars.includes(id), owned.includes(id), !owned.includes(id)][filter],
    );
    const byName = (a, b) => skinTitle(a).localeCompare(skinTitle(b), 'en');
    if (sort === 'name') list.sort(byName);
    else if (sort !== 'default')
      list.sort((a, b) => (sort === 'desc' ? -1 : 1) * (rank(a) - rank(b)) || byName(a, b));
    else if (all)
      list.sort(
        (a, b) =>
          Number(b === target?.skinId) - Number(a === target?.skinId) ||
          Number(owned.includes(b)) - Number(owned.includes(a)) ||
          rank(b) - rank(a),
      );
    return list;
  }
  function reorderTiles() {
    // Keep the existing images, favorites and scroll position on a quick cycle.
    const grid = $('items'),
      tiles = Array.from(grid.children);
    if (tiles.length < 2) return;
    const byId = new Map(tiles.map((el) => [+el.firstElementChild.dataset.skin, el]));
    const order = orderedSkins(lastAlbum).map((id) => byId.get(id));
    if (order.every((el, i) => el === tiles[i])) return;
    const motion = !reduce.matches && typeof grid.animate === 'function';
    const offset = panel.scrollTop;
    const before = motion ? new Map(tiles.map((el) => [el, el.getBoundingClientRect()])) : null;
    for (const el of tiles) for (const animation of el.getAnimations()) animation.cancel();
    grid.replaceChildren(...order);
    panel.scrollTop = offset;
    if (!motion) return;
    const bounds = panel.getBoundingClientRect();
    const after = order.map((el) => el.getBoundingClientRect());
    order.forEach((el, i) => {
      const to = after[i],
        from = before.get(el);
      if (to.bottom <= bounds.top || to.top >= bounds.bottom) return;
      const dx = from.left - to.left,
        dy = from.top - to.top;
      if (!dx && !dy) return;
      // Distant arrivals enter locally instead of flying across the whole screen.
      const nearby = Math.abs(dy) < to.height * 1.6 && Math.abs(dx) < to.width * 2.4;
      const start = nearby
        ? { transform: 'translate(' + dx + 'px,' + dy + 'px)', opacity: 0.78 }
        : { transform: 'translateY(' + Math.sign(dy) * 12 + 'px) scale(.97)', opacity: 0.2 };
      el.animate([start, { transform: 'none', opacity: 1 }], {
        duration: 245,
        easing: 'cubic-bezier(.2,.72,.24,1)',
      });
    });
  }
  function library(all, keepPosition = false) {
    if (lock || disposed) return;
    const offset = keepPosition ? panel.scrollTop : 0;
    lastAlbum = all;
    returnToPack = false;
    savedList = null;
    v = loadState();
    owned = v.owned;
    paintSeries();
    show('library');
    showSort();
    report();
    const list = orderedSkins(all);
    $('library-title').textContent = all ? t('Collection', 'Колекція') : current.title;
    $('items').dataset.empty = [
      t('No skins', 'Немає скінів'),
      t('No favorites yet', 'Поки немає обраних'),
      t('No skins yet', 'Поки немає скінів'),
      t('All skins unlocked', 'Усі скіни відкрито'),
    ][filter];
    const chips = uk ? ['Усі', 'Обрані', 'Мої', 'Закриті'] : ['All', 'Favorites', 'Owned', 'Locked'];
    $('filters').hidden = !all;
    $('filters').replaceChildren(
      ...(all
        ? chips.map((name, i) => {
            const b = document.createElement('button');
            b.textContent = name;
            b.setAttribute('aria-pressed', String(i === filter));
            b.onclick = () => {
              if (i !== filter) {
                filter = i;
                library(true);
              }
            };
            return b;
          })
        : []),
    );
    $('items').replaceChildren(
      ...list.map((id) => {
        const b = document.createElement('button'),
          img = new Image(),
          title = document.createElement('b'),
          status = document.createElement('small');
        img.alt = '';
        img.loading = 'lazy';
        img.decoding = 'async';
        img.src = art(id);
        title.textContent = skinTitle(id);
        status.textContent =
          id === target?.skinId
            ? t('✓ Applied', '✓ Застосовано')
            : owned.includes(id)
              ? t('✓ Owned', '✓ Зібрано')
              : t('Locked', 'Закрито');
        if (owned.includes(id)) status.className = 'got';
        const label = document.createElement('small');
        label.style.color = 'var(--grade-' + rank(id) + ',' + colors[rank(id)] + ')';
        const idx = series.findIndex((s) => s.items.includes(id)),
          pool = series[idx].items;
        const missing = pool.filter((x) => !owned.includes(x)),
          available = missing.length ? missing : pool.filter((x) => x !== owned.at(-1));
        const odds = available.includes(id)
          ? (100 * weight(id)) / available.reduce((a, x) => a + weight(x), 0)
          : 0;
        label.textContent = grades[rank(id)] + (all ? '' : ' · ' + odds.toFixed(1) + '%');
        b.dataset.skin = String(id);
        b.append(img, title, label, status);
        b.onclick = () => {
          savedList = { offset: panel.scrollTop, focus: b, seriesIndex: index, signature: listSignature(v) };
          index = idx;
          current = series[idx];
          preview(id, status.textContent, true);
        };
        const box = document.createElement('div'),
          fav = document.createElement('button');
        fav.type = 'button';
        fav.className = 'heart';
        fav.setAttribute('aria-pressed', String(v.stars.includes(id)));
        fav.setAttribute('aria-label', t('Favorite ', 'Обране ') + skinTitle(id));
        fav.innerHTML =
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.25C10.8 19.46 2.5 13.95 2.5 8.53A5.13 5.13 0 0 1 7.72 3.4C9.73 3.4 11.12 4.45 12 5.78 12.88 4.45 14.27 3.4 16.28 3.4A5.13 5.13 0 0 1 21.5 8.53C21.5 13.95 13.2 19.46 12 20.25Z"/></svg>';
        const icon = fav.firstElementChild;
        let beat;
        fav.onclick = () => {
          v = loadState();
          const error = () => {
            $('note').hidden = false;
            $('note').textContent = t('Could not save favorite', 'Не вдалося зберегти обране');
          };
          if (v.unreadable) {
            error();
            return;
          }
          v.stars = v.stars.includes(id) ? v.stars.filter((x) => x !== id) : [...v.stars, id];
          if (!persist(v)) {
            v = loadState();
            error();
            return;
          }
          const liked = v.stars.includes(id);
          fav.setAttribute('aria-pressed', String(liked));
          beat?.cancel();
          beat = null;
          if (!reduce.matches && icon.animate) {
            beat = icon.animate(
              (liked ? [0.78, 1.22, 0.96, 1] : [1, 0.76, 1]).map((k) => ({ transform: 'scale(' + k + ')' })),
              { duration: liked ? 330 : 185, easing: 'ease-out' },
            );
          }
          if (all && filter === 1 && !liked) {
            const remove = () => {
              if (
                !disposed &&
                fav.isConnected &&
                filter === 1 &&
                lastAlbum &&
                !$('library').hidden &&
                fav.getAttribute('aria-pressed') === 'false'
              )
                library(true, true);
            };
            if (beat) beat.onfinish = remove;
            else remove();
          }
        };
        box.append(b, fav);
        return box;
      }),
    );
    panel.scrollTop = offset;
  }

  $('prev').onclick = () => select(index - 1);
  $('next').onclick = () => select(index + 1);
  $('contents').onclick = () => library(false);
  $('album').onclick = () => {
    if (lock || disposed) return;
    if (lastAlbum && savedList && (returnToPack || (mode === 'reward' && previewList))) restoreList();
    else if (mode !== 'library' || !lastAlbum) library(true);
  };
  $('shelf').onclick = () => {
    if (mode !== 'shop') {
      returnToPack = false;
      select(index);
    }
  };
  panel.addEventListener('keydown', (e) => {
    if (lock || rules.open || !menu.hidden) return;
    if (mode === 'shop' && !drag && (e.key === 'ArrowRight' || e.key === 'ArrowLeft'))
      select(index + (e.key === 'ArrowRight' ? 1 : -1));
  });
  function resync(event) {
    if (event.key === 'blistr.collection.1') refreshReservation();
  }
  const watch = !options.store && typeof window !== 'undefined';
  if (watch) window.addEventListener('storage', resync);
  document.addEventListener('visibilitychange', refreshReservation);
  if (v.opening != null) index = v.opening;
  else if (series[options.series]) index = options.series;
  else if (v.pending[2]?.taps && options.page !== 'reward') index = 2;
  else if (options.page === 'reward' && catalogue.includes(options.skin))
    index = series.findIndex((s) => s.items.includes(options.skin));
  current = series[index];
  if (v.opening != null || options.page === 'shop') select(index);
  else if (options.page === 'reward' && catalogue.includes(options.skin))
    preview(options.skin, owned.includes(options.skin) ? t('Owned', 'Мій') : t('Locked', 'Закрито'), true);
  else library(true);
  const dispose = () => {
    disposed = true;
    if (rules.open) rules.close();
    serial++;
    options.onPreview?.(null);
    closeMeds();
    document.removeEventListener('visibilitychange', refreshReservation);
    if (watch) window.removeEventListener('storage', resync);
    $('shop').hidden = true;
    scene?.destroy();
    panel.remove();
  };
  dispose.update = updateDesign;
  dispose.back = back;
  return dispose;
}
