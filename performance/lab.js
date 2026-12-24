import { Sample, skins, specimen, title } from './sample.js?v=return1';
import { measure, duration, warmup } from './metrics.js';
import { phoneTilt } from '../engine/device-tilt.js';

const $ = (id) => document.getElementById(id);
const modes = [...document.querySelectorAll('[data-mode]')],
  swatches = [...document.querySelectorAll('[data-id]')];
const stage = $('stage'),
  play = $('play'),
  sheet = $('results'),
  hint = $('hint'),
  info = $('info'),
  tilt = $('tilt');
const startHint = hint.textContent;
const query = new URLSearchParams(location.search);
const requested = Number(query.get('skin'));
const med = specimen();
let current = null,
  run = null,
  busy = false,
  result = null,
  limited = false,
  broken = false;
const unavailableGPU = new Set();
const availableModes = () => (limited ? ['A'] : ['A', 'B', 'C'].filter((k) => !unavailableGPU.has(k)));
let mode = ['A', 'B', 'C'].includes(query.get('mode')) ? query.get('mode') : 'C';
let skin = skins.includes(requested) ? requested : 20;
const sensor = phoneTilt(window, false, () => {
  tilt.setAttribute('aria-pressed', String(sensor.enabled));
  if (!run && !busy)
    hint.textContent = sensor.status
      ? 'Датчик недоступний. Блістер можна крутити пальцем.'
      : sensor.enabled
        ? 'Нахил телефона змінює світло. Поворот залишається під пальцем.'
        : startHint;
});
tilt.hidden = !sensor.supported || matchMedia('(prefers-reduced-motion: reduce)').matches;
tilt.onclick = () => sensor.set(!sensor.enabled);

function idleHint() {
  if (limited) return 'WebGL 2 недоступний. Працює лише програмний режим A.';
  if (unavailableGPU.size) return 'Цей браузер підтримує режими ' + availableModes().join(' і ') + '.';
  return startHint;
}
function controls() {
  document.body.classList.toggle('running', !!run);
  document.querySelector('.viewer').dataset.skin = skin;
  for (const b of modes) {
    const unavailable = !availableModes().includes(b.dataset.mode);
    b.classList.toggle('unavailable', unavailable);
    b.disabled = busy || !!run || unavailable;
    b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }
  for (const b of swatches) {
    b.disabled = busy || !!run;
    b.setAttribute('aria-pressed', String(Number(b.dataset.id) === skin));
  }
  tilt.disabled = info.disabled = busy || !!run || broken;
  play.disabled = !run && busy;
  $('all').disabled = limited || broken;
  $('all').hidden = limited;
  $('spinner').hidden = !busy;
  if (!run) {
    $('bar').style.transform = 'scaleX(0)';
    $('playtext').textContent = broken
      ? 'Спробувати ще раз'
      : availableModes().length === 1
        ? 'Перевірити A'
        : 'Порівняти ' + availableModes().join(' · ');
  }
  if (current) {
    current.scene.testingBlocked = busy || !!run || broken;
    stage.inert = busy || !!run || broken;
  }
}
function lost() {
  broken = true;
  run?.abort();
  hint.textContent = 'Графічний контекст втрачено. Спробуй ще раз.';
  controls();
}
async function load(m, id, pack) {
  busy = true;
  broken = false;
  sensor.attach(null);
  current?.destroy();
  current = null;
  mode = m;
  skin = id;
  stage.setAttribute('aria-busy', 'true');
  controls();
  try {
    const s = new Sample(stage, m, id, pack, lost);
    current = s;
    await s.init();
    if (s.software) limited = true;
    if (!run) {
      sensor.attach(s.ctrl);
      hint.textContent = idleHint();
    }
    if (s.partial) hint.textContent = 'Частина арту перейшла на CSS. Повтори тест після перезавантаження.';
  } catch (err) {
    current?.destroy();
    current = null;
    if (err.message === 'WebGL 2 unavailable' && m !== 'A') unavailableGPU.add(m);
    else console.error('Blistr', m, id, err);
    if (!run && m !== 'A') {
      await load('A', id, pack);
      if (!limited && !broken && !unavailableGPU.has(m))
        hint.textContent = 'Варіант ' + m + ' не завантажився. Відкрито оригінал.';
      return;
    }
    broken = true;
    stage.removeAttribute('aria-busy');
    hint.textContent = 'Не вдалося завантажити матеріал. Перевір з’єднання й повтори спробу.';
    if (run) throw err;
  } finally {
    busy = false;
    controls();
  }
}
function change(m, id) {
  if (!run && !busy && (m !== mode || id !== skin || broken)) load(m, id, med);
}
modes.forEach((b) => (b.onclick = () => change(b.dataset.mode, skin)));
swatches.forEach((b) => (b.onclick = () => change(mode, Number(b.dataset.id))));

function showReport() {
  const rows = result?.rows ?? [];
  const size = rows[0]?.cssSize ?? [current.ctrl.size.w, current.ctrl.size.h];
  $('meta').textContent = [
    rows[0]?.backend ?? current.backend,
    Math.round(size[0]) + ' × ' + Math.round(size[1]) + ' CSS px',
    'DPR ' + (rows.length ? result.pixelRatio : devicePixelRatio),
  ].join(' · ');
  const report = $('report');
  report.replaceChildren();
  if (!rows.length) {
    report.append(
      el('h3', title(skin) + ' · ' + mode),
      el(
        'p',
        'Запуск ' +
          Math.round(current.startMs) +
          ' мс. ' +
          (limited
            ? 'Доступний програмний режим A.'
            : 'Запусти порівняння, щоб побачити час кадру, частоту оновлення матеріалу та пропуски.'),
      ),
    );
  } else {
    for (const id of new Set(rows.map((r) => r.skin))) {
      const group = rows.filter((r) => r.skin === id).sort((a, b) => a.mode.localeCompare(b.mode));
      report.append(el('h3', title(id)));
      const table = el('table'),
        head = table.createTHead().insertRow(),
        body = table.createTBody();
      for (const name of ['', 'FPS', 'Оптика/с', 'p95, мс', 'Пропуски']) head.append(el('th', name));
      for (const r of group) {
        const row = body.insertRow();
        for (const field of [r.mode, fmt(r.fps), fmt(r.opticalFps), fmt(r.p95Ms), r.missedAt60])
          row.append(el('td', field));
      }
      report.append(table);
      const times = el('details');
      times.append(el('summary', 'Запуск і час обчислень'));
      for (const r of group) {
        times.append(
          el(
            'p',
            r.mode +
              ' · ' +
              r.backend +
              ' · полотен ' +
              r.outputs +
              ' · запуск ' +
              Math.round(r.loadMs) +
              ' мс · JS p95 ' +
              fmt(r.jsP95) +
              ' мс · ' +
              (r.gpuSamples
                ? 'GPU p50 ' + fmt(r.gpuP50) + ' мс (' + r.gpuSamples + ' замірів)'
                : 'таймер GPU недоступний'),
          ),
        );
      }
      report.append(times);
    }
    const msg = result.complete
      ? 'Пропуски оцінені відносно 60 FPS.'
      : 'Тест зупинено. Показані тільки завершені проходи.';
    report.append(el('p', msg, 'fine'));
  }
  $('save').hidden = !rows.length;
  $('note').textContent = rows.length
    ? 'Файл JSON містить лише технічні виміри. Він залишається на пристрої, доки ти ним не поділишся.'
    : 'Тут лише демонстраційні таблетки. Дані профілю не використовуються.';
  sheet.showModal();
  sheet.scrollTop = 0;
}
function el(tag, txt = '', cls = '') {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = txt;
  return e;
}
const fmt = (n) => (n == null ? '—' : n.toFixed(1).replace('.', ','));
async function share() {
  const file = new File(
    [JSON.stringify(result, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), 2)],
    'Blistr-Performance.json',
    { type: 'application/json' },
  );
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title: 'Blistr Performance', files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = el('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  sheet.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
function cancel() {
  if (run) {
    run.abort();
    $('playtext').textContent = 'Зупиняю…';
    play.disabled = true;
  }
}
async function compare(ids) {
  if (busy || run || broken) return;
  const token = (run = new AbortController());
  const initial = [mode, skin];
  const rows = [];
  const plan = ids.flatMap((id, n) =>
    [...['ABC', 'BCA', 'CAB'][n]].filter((k) => availableModes().includes(k)).map((m) => [m, id]),
  );
  const report = {
    schema: 1,
    startedAt: new Date().toISOString(),
    durationMs: duration,
    warmupMs: warmup,
    screenCSS: [innerWidth, innerHeight],
    pixelRatio: devicePixelRatio,
    rows,
    complete: false,
  };
  let failure = false;
  controls();
  try {
    for (const [i, [m, id]] of plan.entries()) {
      if (token.signal.aborted) break;
      hint.textContent = title(id) + ' · ' + m + ' · ' + (i + 1) + ' з ' + plan.length + ' · підготовка';
      $('playtext').textContent = 'Зупинити тест';
      await load(m, id, specimen());
      if (token.signal.aborted) break;
      if ((current.software && plan.length > 1) || current.partial) throw Error('Backend changed');
      hint.textContent = title(id) + ' · ' + m + ' · прохід ' + (i + 1) + ' з ' + plan.length;
      const data = await measure(current, token.signal, (f) => {
        $('bar').style.transform = 'scaleX(' + (i + f) / plan.length + ')';
      });
      rows.push({ ...data, name: title(id) });
    }
    report.complete = rows.length === plan.length;
  } catch (error) {
    if (!token.signal.aborted) {
      console.error(error);
      failure = true;
    }
  } finally {
    if (rows.length) result = report;
    if (report.complete) hint.textContent = 'Готую результати…';
    const [m, id] = initial;
    run = null;
    // Restore exactly the test subject that was being inspected before the run.
    if (
      !document.hidden &&
      !broken &&
      current?.mode === m &&
      skin === id &&
      !Object.keys(med.taken).length
    ) {
      current.scene.med = current.ctrl.med = med;
      sensor.attach(current.ctrl);
      controls();
    } else if (!document.hidden) await load(m, id, med);
    else {
      current?.destroy();
      current = null;
      busy = false;
      mode = m;
      skin = id;
      broken = true;
      controls();
    }
    if (!broken)
      hint.textContent = report.complete
        ? idleHint()
        : failure
          ? 'Прохід перервано. Відкрий вкладку повторно й спробуй ще раз.'
          : 'Тест зупинено. Можна запустити знову.';
    if ((report.complete || (failure && rows.length)) && !document.hidden && !broken) showReport();
  }
}
info.onclick = showReport;
$('close').onclick = () => sheet.close();
sheet.onclick = (e) => {
  if (e.target === sheet) sheet.close();
};
$('save').onclick = share;
$('all').onclick = () => {
  sheet.close();
  compare(skins);
};
play.onclick = () => (run ? cancel() : broken ? load(mode, skin, med) : compare([skin]));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancel();
    current?.ctrl.holdPose();
  } else if (!run && !busy) {
    if (broken || !current) load(mode, skin, med);
    else current.ctrl.reset();
  }
});
window.addEventListener('resize', () => {
  if (run) cancel();
});
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && run) cancel();
});
load(mode, skin, med);
