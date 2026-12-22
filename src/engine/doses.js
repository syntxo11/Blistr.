// The list is chronological. Keep separated occurrences of one medicine
// separated when another medicine is scheduled between them.
export function groupDoses(rows) {
  const groups = [];
  for (const row of rows) {
    if (!groups.length || groups.at(-1)[0].medId !== row.medId) groups.push([]);
    groups.at(-1).push(row);
  }
  return groups;
}
export function frontDose(rows, now) {
  const plan = rows.filter((r) => !r.extra);
  const pending = plan.filter((r) => r.status === 'unconfirmed' || r.status === 'upcoming');
  // Match a tap on the blister. Equal distances keep the earlier slot.
  const nearest =
    now == null
      ? pending[0]
      : pending.reduce(
          (best, row) => (!best || Math.abs(row.due - now) < Math.abs(best.due - now) ? row : best),
          null,
        );
  return pending.find((r) => r.partial) || nearest || plan.at(-1) || rows.at(-1);
}

const marks = {
  taken: '<path d="m6.6 12 3.6 3.6 7.3-7.4"/>',
  unconfirmed:
    '<circle cx="12" cy="12" r="10.5"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.3c-1.1.7-1.6 1-1.6 2.3M12 17v.1"/>',
  upcoming: '<circle cx="12" cy="12" r="10.5"/><path d="M12 5.8V12l4 2.5"/>',
  missed: '<circle cx="12" cy="12" r="10.5"/><path d="m9 9 6 6m0-6-6 6"/>',
  skipped: '<circle cx="12" cy="12" r="10.5"/><path d="M8 12h8"/>',
};
const svg = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24">' + path + '</svg>';

export function doseView(root, { calendar = false, safe, reduced }) {
  let expanded = calendar,
    previous,
    model,
    signature;
  const titleId = calendar ? 'selected-day-title' : 'home-plan-title';
  const countId = calendar ? 'selected-day-summary' : 'home-plan-count';
  const listId = calendar ? 'history-day-statuses' : 'home-doses';
  root.setAttribute('data-no-i18n', '');
  root.innerHTML =
    '<div class="dose-heading"><h2 id="' +
    titleId +
    '"></h2><span id="' +
    countId +
    '" aria-live="polite"></span>' +
    '<button type="button" class="dose-toggle" aria-controls="' +
    listId +
    '" aria-labelledby="' +
    titleId +
    ' ' +
    countId +
    '">' +
    svg('<path d="m5 9 7 7 7-7"/>') +
    '</button></div>' +
    '<div class="dose-body" id="' +
    listId +
    '"></div>';
  const [header, body] = root.children,
    [heading, count, toggle] = header.children;
  function rowHTML(row) {
    const [digits, period] = row.time.split(' ');
    const mark = svg(marks[row.status]);
    return (
      '<div class="dose-row is-' +
      row.status +
      '" data-entry="' +
      safe(row.key) +
      '">' +
      '<time>' +
      safe(digits) +
      (period ? '<small>' + safe(period) + '</small>' : '') +
      '</time>' +
      '<div class="dose-copy"><div><strong>' +
      safe(row.name) +
      '</strong> <span>· ' +
      safe(row.amount) +
      '</span></div>' +
      '<div class="dose-detail">' +
      safe(row.label) +
      '</div></div><div class="dose-mark">' +
      mark +
      '</div></div>'
    );
  }
  function card(rows) {
    return '<div class="dose-card">' + rows.map(rowHTML).join('') + '</div>';
  }
  toggle.onclick = () => {
    expanded = !expanded;
    draw();
  };
  body.onclick = () => {
    if (!toggle.hidden && !expanded) toggle.click();
  };
  function draw() {
    const { date, title, summary, rows, empty } = model;
    const multi = rows.length > 1,
      compact = multi && !expanded,
      front = frontDose(rows, model.now);
    const html = !rows.length
      ? '<p class="empty-list">' + safe(empty) + '</p>'
      : compact
        ? '<div class="dose-stack" data-depth="' +
          Math.min(2, rows.length - 1) +
          '">' +
          card([front]) +
          '</div>'
        : '<div class="dose-list">' + groupDoses(rows).map(card).join('') + '</div>';
    const next = [date, title, summary, html].join('\n');
    if (next === signature) return;
    signature = next;
    const old = body.firstElementChild,
      animate = !!old && !!body.offsetWidth && !reduced() && !!body.animate;
    const oldHeight = animate ? body.getBoundingClientRect().height : 0;
    const sameDay = previous?.date === date;
    const fold = sameDay && previous.compact !== compact;
    const changed = previous?.key !== front?.key;
    const receipt = rows.find((r) => r.key === previous?.key && r.status === 'taken');
    const advance = compact && sameDay && !fold && changed && receipt;
    const counterChanged = count.textContent !== summary;
    const oldRows = new Map(
      [...(old?.querySelectorAll('.dose-row') || [])].map((el) => [el.dataset.entry, el.className]),
    );
    body.getAnimations?.({ subtree: true }).forEach((a) => a.cancel());
    heading.textContent = title;
    count.textContent = summary;
    count.hidden = !summary;
    toggle.hidden = !multi;
    toggle.setAttribute('aria-expanded', String(!compact));
    body.innerHTML = html;
    previous = { date, key: front?.key, compact };
    if (!animate) return;
    const play = (el, frames, duration, delay = 0) =>
      el.animate(frames, { duration, delay, fill: 'backwards', easing: 'cubic-bezier(.2,.8,.24,1)' });
    const height = body.offsetHeight;
    if (Math.abs(height - oldHeight) > 1)
      play(body, [{ height: oldHeight + 'px' }, { height: height + 'px' }], fold ? 300 : 235);
    if (counterChanged && sameDay)
      play(
        count,
        [
          { opacity: 0.42, transform: 'translateY(3px)' },
          { opacity: 1, transform: 'none' },
        ],
        210,
      );
    if (fold && compact && old.classList.contains('dose-list')) {
      old.classList.add('dose-departing');
      old.inert = true;
      body.append(old);
      const exit = play(
        old,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-8px) scale(.96)' },
        ],
        180,
      );
      exit.finished.then(
        () => old.remove(),
        () => old.remove(),
      );
    }
    if (advance) {
      // Show the actual logged time briefly before the next card comes forward.
      const ghost = document.createElement('div');
      ghost.inert = true;
      ghost.className = 'dose-receipt';
      ghost.innerHTML = card([receipt]);
      body.append(ghost);
      play(
        ghost.querySelector('.dose-mark'),
        [{ transform: 'scale(.55)' }, { transform: 'scale(1.12)', offset: 0.65 }, { transform: 'none' }],
        230,
      );
      const exit = play(
        ghost,
        [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-28px) scale(.97)' },
        ],
        240,
        300,
      );
      exit.finished.then(
        () => ghost.remove(),
        () => ghost.remove(),
      );
      play(
        body.querySelector('.dose-stack .dose-card'),
        [
          { opacity: 0, transform: 'translateY(13px) scale(.935)' },
          { opacity: 1, transform: 'none' },
        ],
        315,
        320,
      );
    } else if (fold || changed || !sameDay) {
      [...body.querySelectorAll('.dose-card')].slice(0, 9).forEach((el, i) => {
        play(
          el,
          [
            { opacity: 0.28, transform: 'translateY(' + (compact ? 10 : -10) + 'px) scale(.975)' },
            { opacity: 1, transform: 'none' },
          ],
          245,
          Math.min(i * 32, 128),
        );
      });
    } else {
      for (const row of body.querySelectorAll('.dose-row')) {
        if (oldRows.get(row.dataset.entry) !== row.className) {
          play(
            row.querySelector('.dose-mark'),
            [{ transform: 'scale(.5)' }, { transform: 'scale(1.1)', offset: 0.7 }, { transform: 'none' }],
            250,
          );
          play(
            row.querySelector('.dose-detail'),
            [
              { opacity: 0, transform: 'translateY(5px)' },
              { opacity: 1, transform: 'none' },
            ],
            220,
          );
        }
      }
    }
  }
  return (data) => {
    if (model?.date !== data.date) expanded = calendar;
    model = data;
    draw();
  };
}
