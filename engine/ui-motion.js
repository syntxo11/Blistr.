// Measure only the visible rows. The final layout is set once so container
// queries don't have to resize every clock on every animation frame.
export function moveScheduleRows(root, change, reduced) {
  if (reduced || !root.animate) {
    change();
    return;
  }
  const items = [];
  for (const row of root.children) {
    const rect = row.getBoundingClientRect();
    if (rect.top > window.innerHeight + rect.height || rect.bottom < -rect.height) continue;
    for (const node of row.querySelectorAll('.med-clock-list,.med-list-text,.med-list-description')) {
      items.push({
        node,
        from: node.getBoundingClientRect(),
        clock: node.classList.contains('med-clock-list'),
      });
    }
  }
  for (const { node } of items) node.getAnimations().forEach((animation) => animation.cancel());
  change();
  for (const item of items) item.to = item.node.getBoundingClientRect();
  for (const { node, from, to, clock } of items) {
    if (!to.width || !to.height) continue;
    const dx = from.x - to.x,
      dy = from.y - to.y;
    const k = clock ? Math.min(1.48, Math.max(0.7, from.height / to.height)) : 1;
    if (!dx && !dy && k === 1) continue;
    node.animate(
      [{ transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + k + ')' }, { transform: 'none' }],
      { duration: 305, easing: 'cubic-bezier(.2,.88,.25,1.045)' },
    );
  }
}

// Touch and trackpad panning stay native. Mouse dragging must not apply
// a skin when the pointer is released over a thumbnail.
export function enableFavoriteScroll(list) {
  const rail = list.nextElementSibling,
    thumb = rail.firstElementChild;
  let max = 0,
    travel = 0;
  function update() {
    if (!max) return;
    const position = Math.max(0, Math.min(list.scrollLeft / max, 1));
    thumb.style.transform = 'translateX(' + (travel * position).toFixed(2) + 'px)';
  }
  function measure() {
    const width = list.clientWidth;
    max = width ? Math.max(0, list.scrollWidth - width) : 0;
    rail.hidden = max < 2;
    if (rail.hidden) return;
    const size = rail.clientWidth,
      span = Math.max(12, (size * width) / (width + max));
    travel = size - span;
    thumb.style.width = span.toFixed(2) + 'px';
    update();
  }
  list.addEventListener('scroll', update, { passive: true });
  if (typeof ResizeObserver === 'function') new ResizeObserver(measure).observe(list);
  else window.addEventListener('resize', measure);
  let drag = null,
    skipClick = false;
  list.addEventListener('pointerdown', (e) => {
    skipClick = false;
    if (e.pointerType !== 'mouse' || e.button !== 0 || list.scrollWidth <= list.clientWidth) return;
    drag = { id: e.pointerId, x: e.clientX, scroll: list.scrollLeft };
  });
  list.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    if (!skipClick) {
      if (Math.abs(dx) < 5) return;
      skipClick = true;
      list.setPointerCapture(e.pointerId);
      list.classList.add('dragging');
    }
    list.scrollLeft = drag.scroll - dx;
  });
  const end = (e) => {
    if (drag?.id !== e.pointerId) return;
    drag = null;
    list.classList.remove('dragging');
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  list.addEventListener('lostpointercapture', end);
  list.addEventListener(
    'click',
    (e) => {
      if (!skipClick || !e.detail) return;
      e.stopPropagation();
      e.preventDefault();
      skipClick = false;
    },
    true,
  );
  list.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.shiftKey || e.deltaX || !e.deltaY || list.scrollWidth <= list.clientWidth) return;
      const amount = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientWidth : 1);
      if (amount < 0 ? list.scrollLeft <= 0 : list.scrollLeft + list.clientWidth >= list.scrollWidth - 1)
        return;
      e.preventDefault();
      list.scrollLeft += amount;
    },
    { passive: false },
  );
  list.addEventListener('keydown', (e) => {
    const choices = Array.from(list.querySelectorAll('button:enabled')),
      i = choices.indexOf(e.target);
    if (i < 0 || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: choices.length - 1 }[e.key];
    choices[next]?.focus();
  });
  return measure;
}

// One gesture for weeks and months. Keep vertical page scrolling native.
// Only mount the adjacent dates once a horizontal drag is intentional.
export function calendarPager(root, { current, adjacent, select, reduce, before }) {
  let drag = null,
    landing = null,
    suppress = false,
    afterGesture = null;
  const translate = (x) => 'translate3d(' + x + 'px,0,0)';
  function clear() {
    const g = drag;
    drag = null;
    if (!g) return;
    if (root.hasPointerCapture?.(g.id)) root.releasePointerCapture(g.id);
    g.page.style.removeProperty('transform');
    g.neighbor?.remove();
    root.classList.remove('paging');
    landing?.forEach((a) => a.cancel());
    landing = null;
    if (afterGesture) {
      queueMicrotask(afterGesture);
      afterGesture = null;
    }
  }
  function finish() {
    const key = drag?.commit;
    clear();
    if (key) select(key);
  }
  function reveal(g, x) {
    const direction = x < 0 ? 1 : -1;
    if (!g.neighbor || direction !== g.direction) {
      g.neighbor?.remove();
      const { key, html } = adjacent(direction);
      g.key = key;
      g.direction = direction;
      const node = document.createElement('div');
      node.className = g.page.className + ' adjacent-page';
      node.inert = true;
      node.setAttribute('aria-hidden', 'true');
      node.style.top = g.page.offsetTop + 'px';
      node.innerHTML = html;
      root.append(node);
      g.neighbor = node;
    }
    g.x = Math.sign(x) * Math.min(Math.abs(x), g.stride);
    g.page.style.transform = translate(g.x);
    g.neighbor.style.transform = translate(g.x + direction * g.stride);
  }
  root.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    finish();
    before();
    suppress = false;
    const page = current();
    if (!page) return;
    drag = {
      id: e.pointerId,
      page,
      start: e.clientX,
      top: e.clientY,
      time: e.timeStamp,
      stride: page.offsetWidth + 12,
    };
  });
  root.addEventListener(
    'pointermove',
    (e) => {
      const g = drag;
      if (!g || g.id !== e.pointerId || landing) return;
      const x = e.clientX - g.start,
        y = e.clientY - g.top;
      if (!g.moved) {
        if (Math.max(Math.abs(x), Math.abs(y)) < 7) return;
        if (Math.abs(x) < Math.abs(y) * 1.12) {
          clear();
          return;
        }
        g.moved = suppress = true;
        try {
          root.setPointerCapture(e.pointerId);
        } catch {}
        if (!reduce()) root.classList.add('paging');
      }
      if (!reduce()) reveal(g, x);
    },
    { passive: true },
  );
  function release(e) {
    const g = drag;
    if (!g || g.id !== e.pointerId || landing) return;
    if (e.type === 'lostpointercapture' && e.target !== root) return;
    const x = e.clientX - g.start,
      dx = Math.abs(x);
    if (!g.moved) {
      // Some touch browsers coalesce the entire flick into the up event.
      if (e.type !== 'pointerup' || dx < 21 || dx < Math.abs(e.clientY - g.top) * 1.12) {
        clear();
        return;
      }
      suppress = true;
    }
    const commit =
      e.type === 'pointerup' &&
      (dx >= Math.min(62, g.stride * 0.18) || (dx > 20 && dx / (e.timeStamp - g.time + 1) > 0.46));
    if (reduce() || !g.neighbor || !root.animate) {
      if (commit) g.commit = adjacent(x < 0 ? 1 : -1).key;
      finish();
      return;
    }
    if (commit && Math.sign(x) !== Math.sign(g.x)) reveal(g, x);
    if (commit) g.commit = g.key;
    const distance = g.direction * g.stride,
      end = commit ? -distance : 0;
    const options = {
      duration: Math.round(115 + (100 * Math.abs(g.x - end)) / g.stride),
      easing: 'cubic-bezier(.2,.72,.24,1)',
      fill: 'both',
    };
    const slide = (el, offset) =>
      el.animate([{ transform: translate(g.x + offset) }, { transform: translate(end + offset) }], options);
    const h = root.offsetHeight,
      delta = g.neighbor.offsetHeight - g.page.offsetHeight;
    landing = [slide(g.page, 0), slide(g.neighbor, distance)];
    if (commit && delta)
      landing.push(root.animate([{ height: h + 'px' }, { height: h + delta + 'px' }], options));
    landing[0].onfinish = () => {
      if (drag === g) finish();
    };
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(name, release);
  root.addEventListener(
    'click',
    (e) => {
      if (suppress && e.detail) {
        e.preventDefault();
        e.stopPropagation();
        suppress = false;
      }
    },
    true,
  );
  // Keep the trackpad gesture available when the week scroll port is removed.
  let wheel = 0,
    wheelAt = -Infinity,
    paged = false;
  root.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY) || drag) return;
      e.preventDefault();
      if (e.timeStamp - wheelAt > 155) {
        wheel = 0;
        paged = false;
      }
      wheelAt = e.timeStamp;
      wheel += e.deltaX * (e.deltaMode === 1 ? 16 : 1);
      if (!paged && Math.abs(wheel) > 36) {
        paged = true;
        before();
        select(adjacent(Math.sign(wheel)).key);
      }
    },
    { passive: false },
  );
  window.addEventListener('resize', finish);
  return {
    clear,
    finish,
    whenIdle(callback) {
      if (drag) afterGesture = callback;
      else callback();
    },
  };
}

// Keep one selected date above both calendars. Animating a week button
// directly would make the horizontal scroll port clip its vertical path.
export function foldCalendar(week, month, expand, settle) {
  const pages = week.parentElement;
  const short = week.querySelector('.week-day.selected'),
    long = month.querySelector('.calendar-day.selected');
  if (!short || !long || !pages.animate) return null;
  pages.classList.add('folding');
  const bounds = pages.getBoundingClientRect();
  const w = week.getBoundingClientRect(),
    m = month.getBoundingClientRect();
  if (!w.height || !m.height) {
    pages.classList.remove('folding');
    return null;
  }
  const marker = document.createElement('span');
  marker.className = 'moving-day selected';
  marker.setAttribute('aria-hidden', 'true');
  const label = short.querySelector('.weekday-name'),
    number = short.querySelector('.day-number');
  const name = label.cloneNode(true),
    digit = number.cloneNode(true);
  marker.append(name, digit);
  const dot = short.querySelector('.calendar-dot');
  if (dot) marker.append(dot.cloneNode(true));
  const pose = (day, radius) => {
    const r = day.getBoundingClientRect();
    return {
      transform: 'translate(' + (r.x - bounds.x) + 'px,' + (r.y - bounds.y) + 'px)',
      width: r.width + 'px',
      height: r.height + 'px',
      borderRadius: radius,
    };
  };
  const text = (node, day) => {
    const r = node.getBoundingClientRect(),
      style = getComputedStyle(node);
    return {
      top: r.top + r.height / 2 - day.getBoundingClientRect().top + 'px',
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
    };
  };
  // The month hit area stays a whole cell; land the floating background
  // on the visible disk and keep the label and status pin in place.
  const rect = long.getBoundingClientRect();
  const diameter = Math.min(
    rect.width,
    rect.height,
    parseFloat(getComputedStyle(long, '::before').width) || 38,
  );
  const endY = (rect.height - diameter) / 2;
  const trajectory = [
    pose(short, getComputedStyle(short).borderTopLeftRadius),
    {
      transform:
        'translate(' +
        (rect.x - bounds.x + (rect.width - diameter) / 2) +
        'px,' +
        (rect.y - bounds.y + endY) +
        'px)',
      width: diameter + 'px',
      height: diameter + 'px',
      borderRadius: diameter / 2 + 'px',
    },
  ];
  const monthNumber = long.querySelector('span');
  const digits = [text(number, short), text(monthNumber, long)];
  digits[1].top = parseFloat(digits[1].top) - endY + 'px';
  const middle = (node) => {
    const r = node.getBoundingClientRect();
    return r.top + r.height / 2;
  };
  const dy = middle(monthNumber) - middle(number);
  // Keep the six neighbours legible throughout the fold. A crossfade of
  // two grids would show duplicate digits and dots in the middle frames.
  const cells = new Map(
    Array.from(month.querySelectorAll('.calendar-day'), (day) => [day.dataset.calendarDate, day]),
  );
  const peers = [];
  for (const day of short.parentElement.children) {
    const cell = cells.get(day.dataset.calendarDate);
    if (day === short || !cell) continue;
    const a = day.getBoundingClientRect(),
      b = cell.getBoundingClientRect();
    const dx = b.left + b.width / 2 - a.left - a.width / 2;
    const n = day.querySelector('.day-number'),
      target = getComputedStyle(cell);
    const scale = parseFloat(target.fontSize) / parseFloat(getComputedStyle(n).fontSize);
    const pin = day.querySelector('.calendar-dot'),
      endPin = cell.querySelector('.calendar-dot');
    const shift = pin && endPin ? middle(endPin) - middle(pin) - dy : 0;
    peers.push({
      cell,
      n,
      dx,
      scale,
      pin,
      shift,
      label: day.querySelector('.weekday-name'),
      color: target.color,
      opacity: target.opacity,
    });
  }
  name.style.top = text(label, short).top;
  pages.append(marker);
  const group = [];
  function run(node, frames) {
    // Same ease-out in either direction, including WAAPI's reversed timeline.
    const easing = expand ? 'cubic-bezier(.22,.75,.24,1)' : 'cubic-bezier(.76,0,.78,.25)';
    const a = node.animate(frames, {
      duration: 310,
      easing,
      direction: expand ? 'normal' : 'reverse',
      fill: 'both',
    });
    group.push(a);
    return a;
  }
  const size = run(pages, [{ height: w.height + 'px' }, { height: m.height + 'px' }]);
  run(week, [{ transform: 'none' }, { transform: 'translateY(' + dy + 'px)' }]);
  run(month, [
    { opacity: 0, transform: 'translateY(' + -dy + 'px)' },
    { offset: 0.23, opacity: 0 },
    { offset: 0.74, opacity: 1 },
    { opacity: 1, transform: 'none' },
  ]);
  const fadeLabel = (initial) => [{ opacity: initial }, { offset: 0.23, opacity: 0 }, { opacity: 0 }];
  for (const { cell, n, dx, scale, pin, shift, label, color, opacity } of peers) {
    cell.classList.add('carried-day');
    run(label, fadeLabel(1));
    run(n, [
      { transform: 'none', opacity: 1 },
      { transform: 'translateX(' + dx + 'px) scale(' + scale + ')', color, opacity },
    ]);
    if (pin) run(pin, [{ transform: 'none' }, { transform: 'translate(' + dx + 'px,' + shift + 'px)' }]);
  }
  const movingPin = marker.querySelector('.calendar-dot'),
    finalPin = long.querySelector('.calendar-dot');
  if (movingPin && finalPin)
    run(movingPin, [
      { bottom: getComputedStyle(dot).bottom },
      { bottom: parseFloat(getComputedStyle(finalPin).bottom) - endY + 'px' },
    ]);
  run(marker, trajectory);
  run(digit, digits);
  run(name, fadeLabel(0.91));
  size.onfinish = () => {
    if (size.playState === 'finished') settle();
  };
  return {
    reverse() {
      group.forEach((a) => a.reverse());
    },
    cancel() {
      size.onfinish = null;
      group.forEach((a) => a.cancel());
      for (const { cell } of peers) cell.classList.remove('carried-day');
      marker.remove();
      pages.classList.remove('folding');
    },
  };
}
