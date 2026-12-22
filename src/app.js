import {
  localDay,
  nowDay,
  defaultSchedule,
  scheduleSnapshot,
  saveScheduleRevision,
  ensureSchedule,
  mins,
  scheduledSlots,
  slotLog,
  completedDose,
  slotDue,
  slotStatus,
  fromKey,
  addDays,
  mondayKey,
} from './medications/schedule.js';
import { uid, initialState } from './medications/samples.js';
import { associatePill } from './medications/confirm.js';
import { navigation } from './components/navigation.js';
import { translations } from './components/translations.js';
import { haptics } from './platform/haptics.js';
import { doseView } from './engine/doses.js';
import {
  PACK_LIMIT,
  packSizes,
  validSize,
  usedCount,
  doseIndex,
  resizePack,
  migratePacks,
} from './engine/pack-size.js';
import { reminderDefault, alertFor, resolveAlert, updateSchedule } from './engine/reminders.js';
import { encryptBackup, decryptBackup, checkHeader } from './engine/backup.js';
import { readDesign, acceptDesign } from './engine/collection-design.js';
import { openCollection } from './packs.js';
import { phoneTilt } from './engine/device-tilt.js';
import { skinTitle } from './engine/series.js';
import { dress, pose } from './engine/skin.js';
import {
  read,
  save as saveVault,
  normalize,
  art,
  all,
  assignDefaults,
  key as collectionKey,
} from './engine/vault.js';
import { profile, profileKey } from './engine/profile.js';
import { message } from './engine/messages.js';
import { moveScheduleRows, enableFavoriteScroll, foldCalendar, calendarPager } from './engine/ui-motion.js';
(() => {
  'use strict';
  const STORAGE_KEY = profileKey('blistr.prototype.v1');
  const $ = (id) => document.getElementById(id);
  const safe = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  let lastSaved = null,
    stale = false,
    readFailed = false;
  function load() {
    try {
      lastSaved = profile().getItem(STORAGE_KEY);
      const old = JSON.parse(lastSaved);
      if (old && Array.isArray(old.medicines) && Array.isArray(old.events)) {
        for (const med of old.medicines) {
          if (!Number.isInteger(med.count) || med.count < 1 || med.count > 50)
            throw new Error('Invalid medication count');
          med.plastic ||= 'crushed';
          med.taken ||= {};
          ensureSchedule(med);
          if (med.demo && med.name === 'Приклад: таблетки') {
            med.name = 'Sample tablets';
            med.strength = 'Demo pack';
          }
          if (med.demo && med.name === 'Приклад: капсули') {
            med.name = 'Sample capsules';
            med.strength = 'Demo pack';
          }
          if (med.demo && (med.name === 'Sample tablets' || med.name === 'Sample capsules')) {
            med.name = med.name === 'Sample tablets' ? 'Tablets' : 'Capsules';
            med.strength = '';
          }
        }
        for (const event of old.events) {
          if (event.name === 'Приклад: таблетки' || event.name === 'Sample tablets') event.name = 'Tablets';
          if (event.name === 'Приклад: капсули' || event.name === 'Sample capsules') event.name = 'Capsules';
        }
        if (!old.medicines.some((m) => m.id === old.activeId)) old.activeId = old.medicines[0]?.id || null;
        old.timeFormat = old.timeFormat === '24' ? '24' : '12';
        old.theme = ['light', 'dark', 'system'].includes(old.theme) ? old.theme : 'system';
        old.language = window.BlistrI18n?.languages?.includes(old.language) ? old.language : 'en';
        old.accessibility ||= { largeText: false, contrast: false, reduceMotion: false };
        if (typeof old.accessibility.haptics !== 'boolean') old.accessibility.haptics = true;
        if (typeof old.accessibility.tiltDepth !== 'boolean') old.accessibility.tiltDepth = false;
        return old;
      }
      if (lastSaved !== null) readFailed = true;
    } catch {
      readFailed = true;
    }
    return initialState();
  }
  const state = load();
  assignDefaults(state.medicines);
  state.archivedMedicines = Array.isArray(state.archivedMedicines) ? state.archivedMedicines : [];
  assignDefaults(state.archivedMedicines);
  for (const med of state.archivedMedicines) {
    med.taken ||= {};
    ensureSchedule(med);
  }
  const migrated = migratePacks(state);
  const currentLanguage = () => {
    const requested = state.language || 'en';
    return window.BlistrI18n?.languages.includes(requested) ? requested : 'en';
  };
  const localeTag = () =>
    ({ en: 'en-US', uk: 'uk-UA', pl: 'pl-PL', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT' })[
      currentLanguage()
    ] || 'en-US';
  const tr = (value) => window.BlistrI18n?.translate(value, currentLanguage()) || value;
  const msg = (k) => message(k, currentLanguage());
  const localizeUI = translations(currentLanguage, tr);
  const feedback = haptics(window);
  const haptic = (pattern = 12) => {
    if (state.accessibility?.haptics) feedback.play(pattern);
  };
  const active = () => state.medicines.find((m) => m.id === state.activeId) || null;
  let saveTimer = 0,
    saveStartedAt = 0,
    isPackBusy = () => false;
  const minuteStamp = () => Math.floor(Date.now() / 60000);
  // Compare before writes. Other tabs may save while a sheet is open.
  function conflict() {
    if (stale) return;
    stale = true;
    clearTimeout(saveTimer);
    saveTimer = 0;
    const dialog = $('stale');
    dialog.querySelector('p').textContent = msg('other');
    const btn = dialog.querySelector('button');
    btn.textContent = msg('refresh');
    btn.onclick = () => location.reload();
    dialog.oncancel = (e) => e.preventDefault();
    dialog.showModal();
  }
  function unchanged() {
    if (stale) return false;
    if (readFailed) {
      $('save-warning').hidden = false;
      return false;
    }
    try {
      if (profile().getItem(STORAGE_KEY) !== lastSaved) {
        conflict();
        return false;
      }
    } catch {
      $('save-warning').hidden = false;
      return false;
    }
    return true;
  }
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY || e.key === null) unchanged();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) unchanged();
  });
  function writeState(next) {
    const value = JSON.stringify(next);
    profile().setItem(STORAGE_KEY, value);
    lastSaved = value;
    $('save-warning').hidden = true;
  }
  function flushSave() {
    if (!saveTimer) return;
    clearTimeout(saveTimer);
    saveTimer = 0;
    saveStartedAt = 0;
    if (!unchanged()) return;
    try {
      writeState(state);
    } catch {
      $('save-warning').hidden = false;
    }
  }
  function saveRecord() {
    updateState();
    flushLocked();
  }
  function flushLocked() {
    if (navigator.locks?.request) return navigator.locks.request(STORAGE_KEY, flushSave).catch(flushSave);
    flushSave();
  }
  function saveWhenCalm() {
    if (isPackBusy() && performance.now() - saveStartedAt < 1200) {
      saveTimer = setTimeout(saveWhenCalm, 90);
      return;
    }
    flushLocked();
  }
  function save() {
    if (!saveTimer) {
      saveStartedAt = performance.now();
      saveTimer = setTimeout(saveWhenCalm, 85);
    }
  }
  window.addEventListener('pagehide', flushSave);
  if (migrated) save();
  const timeText = (r) => {
    if (state.timeFormat === '24')
      return `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`;
    const hh = r.hour % 12 || 12;
    return `${hh}:${String(r.minute).padStart(2, '0')} ${r.hour >= 12 ? 'PM' : 'AM'}`;
  };
  function allTodaySlots() {
    return plannedForDay(nowDay());
  }
  function recordPill(med, index, time, explicitSlot = null) {
    if (!med.foilTears || typeof med.foilTears !== 'object' || Array.isArray(med.foilTears))
      med.foilTears = {};
    med.foilTears[index] = BlistrPack.chooseTearVariant(med, index);
    med.taken[index] = time;
    index = doseIndex(med, index);
    const doseKey = associatePill(state.events, med, index, time, explicitSlot);
    state.events.push({
      id: uid(),
      medId: med.id,
      name: med.name,
      index,
      action: 'take',
      time,
      doseKey,
      packNumber: med.packNumber,
    });
    haptic(15);
  }
  function undoRecordedPill(med, index, time) {
    delete med.taken[index];
    index = doseIndex(med, index);
    for (const [key, log] of Object.entries(med.doseLogs || {})) {
      if (!log.pills?.some((p) => p.packNumber === med.packNumber && p.index === index)) continue;
      log.pills = log.pills.filter((p) => !(p.packNumber === med.packNumber && p.index === index));
      if (!log.pills.length) delete med.doseLogs[key];
      else log.time = log.pills.at(-1).time;
      break;
    }
    state.events.push({
      id: uid(),
      medId: med.id,
      name: med.name,
      index,
      action: 'undo',
      time,
      packNumber: med.packNumber,
    });
    haptic([9, 35, 9]);
  }
  const plannedForDay = (date) =>
    [...state.medicines, ...state.archivedMedicines]
      .flatMap((m) => scheduledSlots(m, date))
      .sort((a, b) => mins(a.time) - mins(b.time));
  // Index confirmed pills once per event-array change, not once per calendar
  // cell. Selecting a medicine or changing a theme does not invalidate it.
  let historyEvents = null,
    historyEventCount = -1,
    historyIndex = new Map();
  function ensureHistoryIndex() {
    if (historyEvents === state.events && historyEventCount === state.events.length) return;
    const activePills = new Map();
    historyIndex = new Map();
    for (const e of state.events) {
      if (!['take', 'undo'].includes(e.action)) continue;
      const id = `${e.medId}:${e.packNumber || 1}:${e.index}`;
      if (e.action === 'take') activePills.set(id, e);
      else activePills.delete(id);
    }
    for (const e of activePills.values()) {
      if (!e.time) continue;
      const day = localDay(e.time);
      if (!historyIndex.has(day)) historyIndex.set(day, []);
      historyIndex.get(day).push(e);
    }
    historyEvents = state.events;
    historyEventCount = state.events.length;
  }
  function unscheduledConfirmations(date, slots = plannedForDay(date)) {
    ensureHistoryIndex();
    const slotIds = new Set(slots.map((s) => `${s.med.id}:${s.key}`));
    // A confirmation after midnight can already belong to yesterday's slot.
    for (const e of historyIndex.get(date) || []) {
      if (typeof e.doseKey !== 'string' || e.doseKey.startsWith(date + '|')) continue;
      const m = [...state.medicines, ...state.archivedMedicines].find((m) => m.id === e.medId);
      if (m?.doseLogs?.[e.doseKey]?.pills?.some((p) => p.index === e.index && p.packNumber === e.packNumber))
        slotIds.add(`${e.medId}:${e.doseKey}`);
    }
    return (historyIndex.get(date) || [])
      .filter((e) => !e.doseKey || !slotIds.has(`${e.medId}:${e.doseKey}`))
      .sort((a, b) => new Date(a.time) - new Date(b.time));
  }
  function groupExtras(events) {
    const groups = new Map();
    for (const e of events) {
      const minute = Math.floor(Date.parse(e.time) / 60000),
        key = e.medId + ':' + (e.packNumber || 1) + ':' + minute;
      const found = groups.get(key);
      if (found) found.count++;
      else groups.set(key, { ...e, count: 1 });
    }
    return [...groups.values()];
  }
  function clockAt(time) {
    const d = new Date(time);
    return { hour: d.getHours(), minute: d.getMinutes() };
  }
  function doseAmount(n, shape) {
    const capsule = shape === 'capsule' || shape === 'softgel';
    const forms = {
      en: ['tablet', 'tablets', 'capsule', 'capsules'],
      uk: ['табл.', 'табл.', 'капс.', 'капс.'],
      pl: ['tabl.', 'tabl.', 'kaps.', 'kaps.'],
      de: ['Tablette', 'Tabletten', 'Kapsel', 'Kapseln'],
      fr: ['comprimé', 'comprimés', 'gélule', 'gélules'],
      es: ['pastilla', 'pastillas', 'cápsula', 'cápsulas'],
      it: ['compressa', 'compresse', 'capsula', 'capsule'],
    };
    return n + ' ' + forms[currentLanguage()][(capsule ? 2 : 0) + (n === 1 ? 0 : 1)];
  }
  function doseItem(slot) {
    const { med, quantity, date, time } = slot,
      log = slotLog(slot);
    const raw = slotStatus(slot),
      status = completedDose(raw) ? 'taken' : raw;
    const partial = ['upcoming', 'unconfirmed'].includes(status) && (log?.pills?.length || 0) > 0;
    const at = log?.time || log?.pills?.at(-1)?.time;
    const active = date === nowDay() && med.schedule.enabled && state.medicines.includes(med);
    const label =
      status === 'taken'
        ? Number.isFinite(Date.parse(at))
          ? tr('Taken at ' + timeText(clockAt(at)))
          : tr('Taken')
        : partial
          ? tr(log.pills.length + ' of ' + quantity + ' confirmed')
          : tr(
              {
                unconfirmed: active ? 'Did you take it?' : 'Not logged',
                upcoming: 'Upcoming',
                missed: 'Missed',
                skipped: 'Skipped',
              }[status],
            );
    return {
      key: med.id + ':' + slot.key,
      medId: med.id,
      name: med.name,
      minute: mins(time),
      time: timeText(time),
      amount: doseAmount(quantity, med.shape),
      partial,
      label,
      status: partial ? 'unconfirmed' : status,
      due: slotDue(slot),
    };
  }
  function planData(date, title) {
    const slots = plannedForDay(date),
      rows = slots.map(doseItem);
    const done = rows.filter((r) => r.status === 'taken').length;
    for (const e of groupExtras(unscheduledConfirmations(date, slots))) {
      const time = clockAt(e.time),
        med = [...state.medicines, ...state.archivedMedicines].find((m) => m.id === e.medId);
      rows.push({
        key: 'extra:' + e.id,
        medId: e.medId,
        extra: true,
        name: e.name,
        minute: mins(time),
        time: timeText(time),
        amount: doseAmount(e.count, med?.shape),
        status: 'taken',
        label: tr('Unscheduled'),
      });
    }
    return {
      date,
      title,
      now: date === nowDay() ? Date.now() : null,
      summary: slots.length ? tr(done + ' of ' + slots.length + ' taken') : '',
      rows: rows.sort((a, b) => a.minute - b.minute),
      empty: tr('No doses planned or confirmed for this day.'),
    };
  }
  function dayOverview(date) {
    const slots = plannedForDay(date),
      extras = unscheduledConfirmations(date, slots);
    if (!slots.length && !extras.length) return { tone: 'none', label: tr('No doses') };
    const statuses = slots.map(slotStatus),
      taken = statuses.filter(completedDose).length + extras.length;
    const unconfirmed = statuses.filter((s) => s === 'unconfirmed').length;
    const missed = statuses.filter((s) => s === 'missed').length;
    const skipped = statuses.filter((s) => s === 'skipped').length;
    const tone = missed
      ? 'missed'
      : unconfirmed
        ? 'unconfirmed'
        : slots.length && statuses.every(completedDose)
          ? 'taken'
          : taken
            ? 'partial'
            : skipped
              ? 'skipped'
              : 'planned';
    return {
      tone,
      label: `${taken} ${tr('Taken')}, ${unconfirmed} ${tr('Not logged')}, ${missed} ${tr('Missed')}, ${skipped} ${tr('Skipped')}`,
    };
  }
  function checkReminders() {
    if (currentAlert && !findSlot()) dismissAlert();
    if (
      stale ||
      readFailed ||
      refilling ||
      activeSheet ||
      currentAlert ||
      document.hidden ||
      $('closet').open ||
      $('secure').open
    )
      return;
    const today = nowDay(),
      yesterday = addDays(today, -1);
    for (const med of state.medicines) {
      const r = med.reminder;
      if (!r?.enabled || !med.schedule.enabled) continue;
      const slots = scheduledSlots(med, today);
      if (Object.keys(r.snoozes).some((k) => k.startsWith(yesterday + '|'))) {
        slots.unshift(...scheduledSlots(med, yesterday).filter((s) => r.snoozes[s.key]));
      }
      for (const slot of slots) {
        if (completedDose(slotStatus(slot)) || ['skipped', 'missed'].includes(slotStatus(slot))) continue;
        if (!$('reminder-alert').hidden) return;
        const snooze = r.snoozes?.[slot.key],
          due = snooze
            ? new Date(snooze).getTime()
            : new Date(`${today}T00:00:00`).setHours(slot.time.hour, slot.time.minute, 0, 0);
        const elapsed = Date.now() - due,
          fired = r.firedSlots?.[slot.key];
        if (elapsed >= 0 && elapsed <= 30 * 60 * 1000 && fired !== String(due)) {
          r.firedSlots[slot.key] = String(due);
          save();
          showReminder(med, slot);
        }
      }
    }
  }
  function showReminder(med, slot) {
    currentAlert = alertFor(slot);
    $('alert-title').textContent = state.accessibility.privateAlerts
      ? tr('Time for your medication')
      : `${tr('Time for your medication')}: ${med.name}`;
    const done = slotLog(slot)?.pills?.length || 0,
      left = slot.med.count - usedCount(slot.med),
      need = slot.quantity - done;
    const quantity = tr(slot.quantity + (slot.quantity === 1 ? ' pill' : ' pills'));
    $('alert-body').textContent = [
      timeText(slot.time),
      done ? done + ' / ' + slot.quantity : quantity,
      left < need ? tr(left + ' left') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    $('alert-take').textContent = !left
      ? tr('Open new blister')
      : left < need
        ? msg('log') + ' ' + left + ' / ' + slot.quantity
        : tr('Mark as taken');
    $('alert-take').dataset.amount = String(Math.max(0, Math.min(left, need)));
    $('reminder-alert').hidden = false;
  }
  let currentTab = 'home',
    activeSheet = null,
    returnFocus = null,
    refilling = false,
    medsEditing = false,
    editorDraft = null,
    editorDose = 0,
    styleDraft = null,
    removeId = null;
  const sheetParents = [];
  let selectedDate = nowDay(),
    monthExpanded = false,
    weekRenderKey = '',
    monthRenderKey = '',
    revision = 0;
  let toastTimer = 0,
    currentAlert = null,
    railSignature = '',
    planTimer = 0,
    planFrame = 0;
  const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)'),
    darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
  const contrastQuery = window.matchMedia?.('(prefers-contrast: more)');
  const motionReduced = () => !!(state.accessibility?.reduceMotion || reduceQuery?.matches);
  const { updateNavLens } = navigation(motionReduced);
  const visiblePlans = new Set();
  function observePlanFeedback() {
    if (!('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visiblePlans.add(entry.target);
          else visiblePlans.delete(entry.target);
        }
        const el = $('message-toast');
        el.classList.toggle('plan-visible', el.dataset.dose === 'true' && visiblePlans.size > 0);
      },
      { rootMargin: '0px 0px -90px 0px' },
    );
    for (const id of ['home-doses', 'history-day-statuses', 'refill-prompt']) observer.observe($(id));
  }
  function toast(message, dose = false) {
    const el = $('message-toast');
    el.dataset.dose = String(dose);
    el.classList.toggle('plan-visible', dose && visiblePlans.size > 0);
    el.textContent = message;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2100);
  }
  function updateState() {
    save();
    revision++;
    weekRenderKey = monthRenderKey = '';
  }
  const tiltKey = profileKey('blistr.phoneTilt');
  let tiltEnabled = false,
    previewController = null;
  try {
    tiltEnabled = profile().getItem(tiltKey) === 'on';
  } catch {}
  const tilt = phoneTilt(window, tiltEnabled, () => {
    try {
      if (tilt.enabled) profile().setItem(tiltKey, 'on');
      else profile().removeItem(tiltKey);
    } catch {}
    showTiltSetting();
    refreshMotion();
  });
  function showTiltSetting() {
    const toggle = $('phone-tilt'),
      note = $('tilt-status'),
      uk = currentLanguage() === 'uk';
    const reduced = motionReduced();
    toggle.disabled = !tilt.supported || reduced;
    toggle.checked = tilt.enabled && !reduced;
    const unavailable = !tilt.supported || tilt.status === 'unavailable';
    note.textContent = unavailable
      ? uk
        ? 'Датчик нахилу недоступний.'
        : 'Motion sensor unavailable.'
      : reduced
        ? uk
          ? 'Вимкни «Зменшити рух», щоб активувати нахил.'
          : 'Turn off Reduce motion to enable tilt.'
        : tilt.status === 'denied'
          ? uk
            ? 'Дозволь доступ до датчиків руху в браузері.'
            : 'Allow motion access in your browser.'
          : '';
    note.hidden = !note.textContent;
  }
  $('phone-tilt').onchange = async (e) => {
    e.target.disabled = true;
    await tilt.set(e.target.checked);
  };
  function refreshMotion() {
    const home = currentTab === 'home' && !activeSheet && pack.isVisible && pack.card ? pack : null;
    const visible = $('closet').open ? previewController : home;
    tilt.attach(motionReduced() ? null : visible);
    return tilt.enabled && !motionReduced();
  }
  function viewMotion(ctrl) {
    previewController = ctrl;
    return refreshMotion();
  }
  class LivePack extends BlistrPack.PackController {
    paint(force) {
      super.paint(force);
      pose(this, force);
    }
    visible(yes) {
      super.visible(yes);
      refreshMotion();
    }
  }
  const pack = new LivePack($('pack-stage'), {
    onToggle: togglePill,
    onSwipe: swipeMedicine,
    canSwipe: () => state.medicines.length > 1,
    reduceMotion: motionReduced,
    canInteract: () => currentTab === 'home' && !refilling && !activeSheet && !document.hidden,
  });
  isPackBusy = () => pack.isBusy();
  const timeWheel = new BlistrTime.TimeWheel($('time-wheel-shell'), {
    onChange(time) {
      if (!editorDraft || activeSheet?.id !== 'med-editor-sheet') return;
      editorDraft.schedule.times[editorDose] = { ...time };
      editorDraft.schedule.timeCustomized = true;
      const label = $('schedule-times').querySelector('[data-edit-time="' + editorDose + '"] strong');
      if (label) label.textContent = timeText(time);
    },
  });

  const medicineRail = $('medicine-strip');
  let railPointer = null,
    railUserScrolling = false,
    railSettleTimer = 0,
    railIgnoreClickUntil = 0;
  function settleRail() {
    if (!railUserScrolling || railPointer) return;
    railUserScrolling = false;
    if (currentTab !== 'home' || activeSheet || medicineRail.scrollWidth <= medicineRail.clientWidth + 3)
      return;
    const bounds = medicineRail.getBoundingClientRect(),
      center = bounds.left + bounds.width / 2;
    let nearest = null,
      distance = Infinity;
    for (const item of medicineRail.children) {
      const rect = item.getBoundingClientRect(),
        d = Math.abs(rect.left + rect.width / 2 - center);
      if (d < distance) {
        nearest = item;
        distance = d;
      }
    }
    const target = nearest?.dataset.selectMed;
    if (target && target !== state.activeId) {
      const from = state.medicines.findIndex((m) => m.id === state.activeId),
        to = state.medicines.findIndex((m) => m.id === target);
      swipeMedicine(to > from ? 1 : -1, target);
    }
  }
  function scheduleRailSelection() {
    if (!railUserScrolling) return;
    clearTimeout(railSettleTimer);
    railSettleTimer = setTimeout(settleRail, 155);
  }
  medicineRail.addEventListener('pointerdown', (e) => {
    railPointer = { id: e.pointerId, x: e.clientX, moved: false };
    clearTimeout(railSettleTimer);
  });
  medicineRail.addEventListener(
    'pointermove',
    (e) => {
      if (railPointer?.id === e.pointerId && Math.abs(e.clientX - railPointer.x) > 11) {
        railPointer.moved = true;
        railUserScrolling = true;
      }
    },
    { passive: true },
  );
  function endRailPointer(e) {
    if (railPointer?.id !== e.pointerId) return;
    if (railPointer.moved || railUserScrolling) {
      railIgnoreClickUntil = performance.now() + 340;
      railUserScrolling = true;
    }
    railPointer = null;
    scheduleRailSelection();
  }
  window.addEventListener('pointerup', endRailPointer);
  window.addEventListener('pointercancel', endRailPointer);
  medicineRail.addEventListener(
    'scroll',
    () => {
      if (railPointer) railUserScrolling = true;
      scheduleRailSelection();
    },
    { passive: true },
  );
  medicineRail.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaX) > 2 || e.shiftKey) {
        railUserScrolling = true;
        scheduleRailSelection();
      }
    },
    { passive: true },
  );
  function renderStrip() {
    const root = medicineRail,
      signature = JSON.stringify(state.medicines.map((m) => [m.id, m.name, m.shape, m.color]));
    if (signature !== railSignature) {
      root.innerHTML = state.medicines
        .map(
          (m) =>
            '<button type="button" class="medicine-chip" data-select-med="' +
            safe(m.id) +
            '"><span class="medicine-chip-icon">' +
            BlistrPack.pillHTML(m.shape, m.color) +
            '</span><span class="medicine-chip-text" data-no-i18n>' +
            safe(m.name) +
            '</span></button>',
        )
        .join('');
      railSignature = signature;
    }
    const chips = [...root.children];
    chips.forEach((b) => {
      const yes = b.dataset.selectMed === state.activeId;
      b.classList.toggle('selected', yes);
      b.setAttribute('aria-pressed', String(yes));
    });
    const selected = root.querySelector('.selected');
    if (selected && currentTab === 'home' && root.clientWidth && !railPointer && !railUserScrolling) {
      const r = root.getBoundingClientRect(),
        c = selected.getBoundingClientRect();
      if (c.left < r.left || c.right > r.right)
        root.scrollTo?.({
          left: Math.max(0, root.scrollLeft + c.left - r.left + (c.width - r.width) / 2),
          behavior: motionReduced() ? 'instant' : 'smooth',
        });
    }
    $('edit-pack').hidden = !state.medicines.length;
  }
  function renderPackProgress(med = active()) {
    if (pack.lift?.inert) return;
    const count = med?.count || 1,
      used = usedCount(med),
      remaining = Math.max(0, count - used);
    $('pack-footer').hidden = !med;
    $('pack-progress-label').textContent = med ? 'Pack ' + (med.packNumber || 1) : '';
    $('pack-remaining').textContent = med ? remaining + ' left' : '';
    $('pack-progress-track').setAttribute('aria-valuemax', String(count));
    $('pack-progress-track').setAttribute('aria-valuenow', String(used));
    $('pack-progress-bar').style.width = (100 * used) / count + '%';
    $('refill-prompt').hidden = !med || remaining !== 0;
    $('refill-pack').disabled = refilling;
  }
  function renderPackDetails() {
    $('pack-stage').parentElement.inert = $('edit-pack').inert = false;
    const med = active();
    $('current-name').textContent = med?.name || 'Your first blister';
    $('current-strength').textContent = med?.strength || '';
    $('edit-pack').disabled = !med;
    renderPackProgress(med);
  }
  function renderPack(animate = false, direction = 0) {
    const med = active();
    if (!med) {
      pack.mount(null);
      $('pack-stage').innerHTML =
        '<div class="empty-pack"><h2>Your first blister</h2><p>Add a medication to begin tracking your daily doses.</p><button type="button" class="primary-button" data-add>Add medication</button></div>';
    } else pack.mount(med, animate);
    dress(pack, direction, renderPackDetails);
    refreshMotion();
    // Keep medicine name, strength, progress, and artwork in the same frame.
    if (pack.lift?.inert) $('pack-stage').parentElement.inert = $('edit-pack').inert = true;
    else renderPackDetails();
  }
  const doseOptions = { safe, reduced: motionReduced };
  const todayView = doseView($('home-plan'), doseOptions);
  const calendarView = doseView($('calendar-plan'), { ...doseOptions, calendar: true });
  observePlanFeedback();
  function renderTodayDoses() {
    todayView(planData(nowDay(), tr('Doses today')));
  }
  function renderHome(animate = false) {
    $('today-date').textContent = new Date().toLocaleDateString(localeTag(), {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    });
    renderStrip();
    renderPack(animate);
    renderTodayDoses();
  }
  function refreshAfterDose() {
    if (!planFrame)
      planFrame = requestAnimationFrame(() => {
        planFrame = 0;
        if (currentTab === 'home') renderPackProgress();
      });
    clearTimeout(planTimer);
    const queued = performance.now();
    const refresh = () => {
      if (currentTab === 'home' && pack.isBusy() && performance.now() - queued < 450) {
        planTimer = setTimeout(refresh, 75);
        return;
      }
      if (currentTab === 'home') renderTodayDoses();
      if (currentTab === 'calendar') refreshCalendar();
    };
    planTimer = setTimeout(refresh, 85);
  }
  function togglePill({ id, packNumber, index }) {
    const med = active();
    if (
      currentTab !== 'home' ||
      refilling ||
      activeSheet ||
      !med ||
      !unchanged() ||
      med.id !== id ||
      med.packNumber !== packNumber ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= med.count
    )
      return;
    const now = new Date().toISOString(),
      wasTaken = !!med.taken[index];
    if (wasTaken) undoRecordedPill(med, index, now);
    else recordPill(med, index, now);
    saveRecord();
    pack.update(index, !wasTaken);
    refreshAfterDose();
    if (currentAlert) {
      const slot = findSlot();
      if (slot) showReminder(slot.med, slot);
      else dismissAlert();
    }
    const log = !wasTaken && med.doseLogs[state.events.at(-1).doseKey];
    toast(
      wasTaken
        ? 'Confirmation undone'
        : log && log.pills.length < log.plannedQuantity
          ? tr(log.pills.length + ' of ' + log.plannedQuantity + ' confirmed')
          : 'Dose marked as taken',
      true,
    );
  }
  function selectMedicine(id, animate = false, direction = null) {
    const next = state.medicines.findIndex((m) => m.id === id);
    if (next < 0 || refilling) return;
    const previous = state.medicines.findIndex((m) => m.id === state.activeId),
      changed = id !== state.activeId;
    state.activeId = id;
    if (changed) save();
    if (currentTab === 'home') {
      renderStrip();
      renderPack(false, animate && changed ? (direction ?? (next > previous ? 1 : -1)) : 0);
    }
  }
  function swipeMedicine(direction, targetId = null) {
    if (currentTab !== 'home' || activeSheet || refilling || state.medicines.length < 2) return;
    const index = state.medicines.findIndex((m) => m.id === state.activeId);
    if (index < 0) return;
    const target =
      targetId || state.medicines[(index + direction + state.medicines.length) % state.medicines.length].id;
    if (target === state.activeId) return;
    clearTimeout(railSettleTimer);
    railUserScrolling = false;
    selectMedicine(target, true, direction);
    haptic(8);
  }
  async function refillPack() {
    const med = active();
    if (refilling || !med || usedCount(med) < med.count || !unchanged()) return;
    refilling = true;
    renderPackProgress(med);
    pack.reset();
    try {
      if (!motionReduced() && pack.lift?.animate) {
        const exit = pack.lift.animate(
          [
            { opacity: 1, transform: 'translateY(0) scale(1)' },
            { opacity: 0, transform: 'translateY(-16px) scale(.975)' },
          ],
          { duration: 210, easing: 'cubic-bezier(.3,.62,.4,1)', fill: 'forwards' },
        );
        await exit.finished.catch(() => {});
        exit.cancel();
      }
      if (!unchanged() || usedCount(med) !== med.count) return;
      med.packHistory.push({
        packNumber: med.packNumber,
        slotIds: med.slotIds,
        completedAt: new Date().toISOString(),
        taken: { ...med.taken },
        foilTears: Object.fromEntries(
          Object.keys(med.taken).map((i) => [i, BlistrPack.tearVariant(med, +i)]),
        ),
      });
      med.packNumber++;
      delete med.slotIds;
      med.taken = {};
      med.foilTears = {};
      state.events.push({
        id: uid(),
        medId: med.id,
        name: med.name,
        action: 'refill',
        packNumber: med.packNumber,
        time: new Date().toISOString(),
      });
      saveRecord();
      if (currentTab === 'home') renderHome(true);
      haptic([12, 24, 16]);
      toast('New blister opened');
    } finally {
      refilling = false;
      if (currentTab === 'home') renderPackProgress();
    }
  }

  function scheduleDescription(med) {
    const s = med.schedule,
      days =
        s.days.length === 7
          ? tr('Daily at')
          : s.days
              .map((i) => new Date(2023, 0, i + 1).toLocaleDateString(localeTag(), { weekday: 'short' }))
              .join(', ');
    return days + ' ' + s.times.map(timeText).join(' · ');
  }
  function clockDisplay(time) {
    const value = timeText(time),
      match = /^(.*) (AM|PM)$/.exec(value);
    return (
      '<span class="clock-display" data-no-i18n><span class="clock-digits">' +
      safe(match ? match[1] : value) +
      '</span>' +
      (match ? ' <small class="clock-period">' + match[2] + '</small>' : '') +
      '</span>'
    );
  }
  const upIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 14 5-5 5 5"/></svg>';
  const downIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg>';
  function syncEditControls() {
    const edit = $('edit-meds');
    if (!state.medicines.length) medsEditing = false;
    edit.hidden = !state.medicines.length;
    const label = tr(medsEditing ? 'Done' : 'Edit');
    edit.setAttribute('aria-pressed', String(medsEditing));
    edit.setAttribute('aria-label', label);
    edit.title = label;
    for (const row of $('plan-overview').querySelectorAll('.med-list-row')) {
      row.classList.toggle('editing', medsEditing);
      row.querySelector('.list-remove').inert = !medsEditing;
      row.querySelector('.med-order-controls').inert = !medsEditing;
      row.querySelector('.med-schedule-switch').inert = medsEditing;
    }
  }
  function toggleMedsEditing() {
    if (!state.medicines.length) return;
    medsEditing = !medsEditing;
    moveScheduleRows($('plan-overview'), syncEditControls, motionReduced());
  }
  function renderPlanOverview() {
    $('plan-alert-note').hidden = !state.medicines.some((m) => m.schedule.enabled && m.reminder.enabled);
    const root = $('plan-overview');
    if (!state.medicines.length)
      root.innerHTML =
        '<div class="med-list-empty"><p>No medications yet.</p><button type="button" class="primary-button" data-add>Add medication</button></div>';
    else
      root.innerHTML = state.medicines
        .map((m, index) => {
          const s = m.schedule,
            enabled = !!s.enabled,
            times = s.times;
          const description =
            (s.days.length === 7
              ? tr('Every day')
              : s.days
                  .map((i) => new Date(2023, 0, i + 1).toLocaleDateString(localeTag(), { weekday: 'short' }))
                  .join(', ')) +
            ' · ' +
            tr(s.quantity + ' ' + (s.quantity === 1 ? 'pill' : 'pills'));
          const context = times.length ? description : tr('No schedule');
          const main =
            '<button type="button" class="med-list-main" data-plan-edit="' +
            safe(m.id) +
            '" aria-label="' +
            safe([m.name, m.strength, times.map(timeText).join(' · '), context].filter(Boolean).join(' · ')) +
            '"><span class="med-clock-list" data-times="' +
            times.length +
            '">' +
            (times.length
              ? times.map(clockDisplay).join('')
              : '<span class="clock-digits" aria-hidden="true">—</span>') +
            '</span><span class="med-list-text"><strong data-no-i18n>' +
            safe(m.name + (m.strength ? ' · ' + m.strength : '')) +
            '</strong></span><small class="med-list-description" data-no-i18n>' +
            safe(context) +
            '</small></button>';
          const toggle =
            '<label class="med-schedule-switch"><span class="ios-switch"><input type="checkbox" role="switch" data-schedule-toggle="' +
            safe(m.id) +
            '" aria-label="' +
            safe(tr('Enable medication schedule') + ': ' + m.name) +
            '" ' +
            (enabled ? 'checked' : '') +
            '><span></span></span></label>';
          const removal =
            '<button type="button" class="list-remove icon-button" data-remove-med="' +
            safe(m.id) +
            '" aria-label="' +
            safe(tr('Remove medication') + ': ' + m.name) +
            '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg></button>';
          const order =
            '<span class="med-order-controls"><button type="button" class="icon-button" data-move-med="' +
            safe(m.id) +
            '" data-direction="-1" aria-label="Move up" ' +
            (index === 0 ? 'disabled' : '') +
            '>' +
            upIcon +
            '</button><button type="button" class="icon-button" data-move-med="' +
            safe(m.id) +
            '" data-direction="1" aria-label="Move down" ' +
            (index === state.medicines.length - 1 ? 'disabled' : '') +
            '>' +
            downIcon +
            '</button></span>';
          return (
            '<article class="med-list-row' +
            (enabled ? ' is-on' : '') +
            '">' +
            removal +
            main +
            toggle +
            order +
            '</article>'
          );
        })
        .join('');
    syncEditControls();
  }
  function renderMeds() {
    renderPlanOverview();
  }
  function scheduleRevision(med) {
    if (currentAlert && !findSlot()) dismissAlert();
    med.reminder.hour = med.schedule.times[0].hour;
    med.reminder.minute = med.schedule.times[0].minute;
    saveScheduleRevision(med);
    updateState();
  }
  function toggleSchedule(id, enabled, control) {
    const med = state.medicines.find((m) => m.id === id);
    if (!med) return;
    med.schedule.enabled = !!enabled;
    med.schedule.timeCustomized = true;
    if (!enabled && currentAlert?.medId === id) {
      $('reminder-alert').hidden = true;
      currentAlert = null;
    }
    scheduleRevision(med);
    control?.closest('.med-list-row')?.classList.toggle('is-on', enabled);
    haptic(8);
  }
  function moveMedication(id, direction) {
    const i = state.medicines.findIndex((m) => m.id === id),
      next = i + direction;
    if (i < 0 || next < 0 || next >= state.medicines.length) return;
    [state.medicines[i], state.medicines[next]] = [state.medicines[next], state.medicines[i]];
    updateState();
    const root = $('plan-overview'),
      a = root.children[i],
      b = root.children[next];
    const rows = [a, b],
      offsets = rows.map((row) => row.getBoundingClientRect().top);
    const focused = document.activeElement;
    if (direction === 1) root.insertBefore(b, a);
    else root.insertBefore(a, b);
    for (const row of rows) {
      row.querySelector('[data-direction="-1"]').disabled = row === root.firstElementChild;
      row.querySelector('[data-direction="1"]').disabled = row === root.lastElementChild;
      row.getAnimations().forEach((anim) => anim.cancel());
    }
    if (!motionReduced() && a.animate) {
      const dy = rows.map((row, j) => offsets[j] - row.getBoundingClientRect().top);
      rows.forEach((row, j) =>
        row.animate([{ transform: 'translateY(' + dy[j] + 'px)' }, { transform: 'none' }], {
          duration: 270,
          easing: 'cubic-bezier(.2,.8,.24,1)',
        }),
      );
    }
    if (a.contains(focused))
      (focused.disabled ? a.querySelector('[data-direction]:enabled') : focused)?.focus({
        preventScroll: true,
      });
    haptic(6);
  }
  const appearanceFields = ['skinId', 'shape', 'color', 'customTint', 'foil', 'layout', 'count'];
  function applyAppearance(med, draft, editing = false) {
    for (const key of appearanceFields) if (key !== 'count') med[key] = draft[key];
    if (editing) med.count = draft.count;
    else if (med.count !== draft.count) resizePack(med, draft.count);
  }
  function editableStyle(med) {
    return {
      id: med.id,
      name: med.name,
      taken: med.taken || {},
      ...Object.fromEntries(appearanceFields.map((k) => [k, med[k]])),
    };
  }
  function editorFrom(med) {
    const original = med || {
      id: uid(),
      skinId: 20,
      name: '',
      strength: '',
      shape: 'round',
      color: 'ivory',
      foil: 'silver',
      layout: '3',
      count: 12,
      taken: {},
      schedule: defaultSchedule(),
      reminder: reminderDefault(),
    };
    return {
      ...editableStyle(original),
      name: original.name,
      strength: original.strength || '',
      schedule: {
        ...scheduleSnapshot(original.schedule),
        timeCustomized: !!original.schedule.timeCustomized,
      },
      reminder: { enabled: !!original.reminder?.enabled },
      isNew: !med,
    };
  }
  function rememberEditorFields() {
    if (!editorDraft) return;
    editorDraft.name = $('med-name').value.trim();
    editorDraft.strength = $('med-strength').value.trim();
    editorDraft.schedule.quantity = Number($('dose-quantity').value) || 1;
    editorDraft.schedule.start = $('schedule-start').value;
    editorDraft.schedule.end = $('schedule-end').value;
    editorDraft.reminder.enabled = $('reminder-enabled').checked;
    if (timeWheel.opened && editorDraft.schedule.times[editorDose]) {
      const time = timeWheel.value(true);
      editorDraft.schedule.times[editorDose] = time;
    }
  }
  function editorError(message = '') {
    $('editor-error').textContent = message;
    $('editor-error').hidden = !message;
    if (message)
      $('editor-error').scrollIntoView?.({
        block: 'nearest',
        behavior: motionReduced() ? 'instant' : 'smooth',
      });
  }
  function renderEditorTimes(openWheel = true) {
    const focus = document.activeElement?.dataset;
    const restore = focus?.doseCount
      ? '[data-dose-count="' + focus.doseCount + '"]'
      : focus?.editTime
        ? '[data-edit-time="' + focus.editTime + '"]'
        : null;
    if (!editorDraft) return;
    const s = editorDraft.schedule;
    $('dose-count-options').innerHTML = [1, 2, 3]
      .map(
        (n) =>
          '<button type="button" class="' +
          (s.times.length === n ? 'selected' : '') +
          '" data-dose-count="' +
          n +
          '" aria-pressed="' +
          (s.times.length === n) +
          '" aria-label="' +
          n +
          ' ' +
          tr(n === 1 ? 'dose per day' : 'doses per day') +
          '">' +
          n +
          '</button>',
      )
      .join('');
    const times = $('schedule-times');
    times.hidden = s.times.length === 1;
    times.innerHTML = s.times
      .map(
        (t, i) =>
          '<button type="button" data-edit-time="' +
          i +
          '" class="editor-dose-chip' +
          (editorDose === i ? ' selected' : '') +
          '" aria-pressed="' +
          (editorDose === i) +
          '"><small>' +
          tr('Dose') +
          ' ' +
          (i + 1) +
          '</small><strong data-no-i18n>' +
          safe(timeText(t)) +
          '</strong></button>',
      )
      .join('');
    if (openWheel) timeWheel.open(s.times[editorDose], state.timeFormat);
    if (restore) $('med-editor-sheet').querySelector(restore)?.focus({ preventScroll: true });
  }
  function renderEditorWeekdays() {
    const s = editorDraft.schedule;
    $('schedule-weekdays').innerHTML = Array.from({ length: 7 }, (_, i) => {
      const which = (i + 1) % 7,
        day = new Date(2023, 0, which + 1),
        yes = s.days.includes(which);
      return (
        '<button type="button" class="' +
        (yes ? 'selected' : '') +
        '" data-weekday="' +
        which +
        '" aria-pressed="' +
        yes +
        '" aria-label="' +
        safe(day.toLocaleDateString(localeTag(), { weekday: 'long' })) +
        '">' +
        safe(day.toLocaleDateString(localeTag(), { weekday: 'narrow' }).toLocaleUpperCase(localeTag())) +
        '</button>'
      );
    }).join('');
    $('repeat-summary').textContent =
      s.days.length === 7
        ? tr('Every day')
        : s.days
            .map((i) => new Date(2023, 0, i + 1).toLocaleDateString(localeTag(), { weekday: 'short' }))
            .join(', ');
  }
  function renderEditor() {
    const med = editorDraft;
    if (!med) return;
    const s = med.schedule;
    $('med-editor-title').textContent = med.isNew ? 'New medication' : 'Edit medication';
    $('editor-med-label').textContent = med.name;
    $('med-name').value = med.name;
    $('med-strength').value = med.strength || '';
    $('dose-quantity').value = String(s.quantity);
    $('schedule-start').value = s.start;
    $('schedule-end').value = s.end || '';
    $('reminder-enabled').checked = med.reminder.enabled;
    $('editor-pill-preview').innerHTML = BlistrPack.pillHTML(med.shape, med.color);
    $('editor-pack-info').textContent = tr(med.count + ' pills');
    $('remove-med').hidden = med.isNew;
    renderEditorWeekdays();
    renderEditorTimes();
    editorError();
  }
  function openDetail(id = null) {
    const med = id ? state.medicines.find((m) => m.id === id) : null;
    if ((id && !med) || refilling || !openSheet('med-editor-sheet')) return;
    editorDraft = editorFrom(med);
    editorDose = 0;
    medsEditing = false;
    $('repeat-details').open = false;
    $('med-editor-sheet').querySelector('.sheet-body').scrollTop = 0;
    renderEditor();
    $('cancel-med').focus({ preventScroll: true });
  }
  function chooseEditorDose(i) {
    if (!editorDraft || !editorDraft.schedule.times[i] || i === editorDose) return;
    rememberEditorFields();
    editorDose = i;
    renderEditorTimes();
  }
  function setDoseCount(count) {
    if (!editorDraft || count < 1 || count > 3) return;
    rememberEditorFields();
    const s = editorDraft.schedule,
      old = s.times.length;
    if (count === old) return;
    if (count > old) {
      while (s.times.length < count) s.times.push({ ...s.times.at(-1) });
      editorDose = count - 1;
    } else {
      s.times = s.times.slice(0, count);
      editorDose = Math.min(editorDose, count - 1);
    }
    s.timeCustomized = true;
    renderEditorTimes();
    editorError();
  }
  function saveEditor() {
    if (!editorDraft || activeSheet?.id !== 'med-editor-sheet') return;
    rememberEditorFields();
    const draft = editorDraft,
      s = draft.schedule;
    if (!draft.name) {
      editorError('Enter a medication name.');
      $('med-name').focus();
      return;
    }
    if (!s.start || (s.end && s.end < s.start)) {
      $('repeat-details').open = true;
      editorError('End date must be after the start date.');
      return;
    }
    const timeKeys = s.times.map((t) => mins(t));
    if (new Set(timeKeys).size !== timeKeys.length) {
      editorError('Choose a different time for each dose.');
      return;
    }
    let med = state.medicines.find((m) => m.id === draft.id);
    if (draft.isNew) {
      med = {
        id: draft.id,
        skinId: draft.skinId,
        name: draft.name,
        strength: draft.strength,
        shape: draft.shape,
        color: draft.color,
        customTint: draft.customTint,
        foil: draft.foil,
        layout: draft.layout,
        count: validSize(draft.count) ? draft.count : PACK_LIMIT,
        plastic: 'crushed',
        taken: {},
        foilTears: {},
        reminder: reminderDefault(),
        schedule: { ...s },
        doseLogs: {},
        packNumber: 1,
        packHistory: [],
        demo: false,
      };
      state.medicines.unshift(med);
      state.activeId = med.id;
    } else if (!med) {
      cancelEditor();
      return;
    } else {
      if (med.name !== draft.name) med.demo = false;
      med.name = draft.name;
      med.strength = draft.strength;
      applyAppearance(med, draft);
    }
    updateSchedule(med, s, draft);
    if (!med.scheduleHistory?.length)
      med.scheduleHistory = [{ from: med.schedule.start, snapshot: scheduleSnapshot(med.schedule) }];
    scheduleRevision(med);
    editorDraft = null;
    timeWheel.close();
    closeSheet(() => {
      if (currentTab === 'home') renderHome();
      else renderPlanOverview();
      toast(draft.isNew ? 'New blister created' : 'Medication saved');
    });
  }
  function cancelEditor() {
    editorDraft = null;
    timeWheel.close();
    closeSheet(() => {
      if (currentTab === 'reminders') renderPlanOverview();
    });
  }
  function requestRemove(id, child = false) {
    const med = state.medicines.find((m) => m.id === id);
    if (!med) return;
    if (child) {
      rememberEditorFields();
      timeWheel.close();
    }
    if (!openSheet('remove-med-sheet', child)) return;
    removeId = id;
    $('cancel-remove-med').focus({ preventScroll: true });
  }
  function archiveMedication() {
    const i = state.medicines.findIndex((m) => m.id === removeId);
    if (i < 0) {
      cancelRemoval();
      return;
    }
    const [med] = state.medicines.splice(i, 1);
    med.archivedOn = nowDay();
    med.schedule.enabled = false;
    med.reminder.enabled = false;
    saveScheduleRevision(med);
    state.archivedMedicines.push(med);
    if (state.activeId === med.id)
      state.activeId = state.medicines[Math.min(i, state.medicines.length - 1)]?.id || null;
    if (currentAlert?.medId === med.id) {
      $('reminder-alert').hidden = true;
      currentAlert = null;
    }
    editorDraft = null;
    removeId = null;
    timeWheel.close();
    updateState();
    closeSheet(() => {
      renderPlanOverview();
      if (currentTab === 'home') renderHome();
      toast('Medication removed. History kept.');
    }, true);
  }
  function cancelRemoval() {
    removeId = null;
    closeSheet(() => {
      if (editorDraft) renderEditor();
    });
  }
  const tabScroll = new Map();
  function setTab(tab) {
    if (!['home', 'reminders', 'calendar', 'settings'].includes(tab) || activeSheet) return;
    const changed = currentTab !== tab,
      from = currentTab;
    if (changed) tabScroll.set(from, window.scrollY);
    if (changed && currentTab === 'calendar') pager.finish();
    if (changed && calendarFold) finishCalendarFold();
    if (currentTab === 'home' && tab !== 'home') pack.visible(false);
    if (changed) medsEditing = false;
    currentTab = tab;
    for (const name of ['home', 'reminders', 'calendar', 'settings']) {
      const el = $('screen-' + name);
      el.hidden = name !== tab;
      if (changed && name === tab && !motionReduced()) el.classList.add('screen-enter');
    }
    document.body.classList.toggle('settings-open', tab === 'settings');
    document.querySelectorAll('.nav-item').forEach((btn) => {
      const yes = btn.dataset.tab === tab;
      btn.classList.toggle('active', yes);
      if (yes) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    updateNavLens(tab, changed);
    if (tab === 'home') {
      renderHome();
      pack.visible(true);
    } else if (tab === 'reminders') renderMeds();
    else if (tab === 'calendar') renderCalendar();
    else renderSettings();
    if (changed) {
      window.scrollTo(0, tabScroll.get(tab) || 0);
      if (tab === 'settings') $('settings-back').focus({ preventScroll: true });
      if (from === 'settings' && tab === 'home')
        document.querySelector('[data-tab=settings]').focus({ preventScroll: true });
    }
  }

  // Only the visible week or month and the requested neighbour are needed.
  function selectCalendarDate(key) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(+fromKey(key))) return;
    selectedDate = key;
    renderCalendar();
    haptic(6);
  }
  let calendarLocale, fullDate, shortDay;
  function dateButton(key, compact, focus, month = null) {
    if (calendarLocale !== localeTag()) {
      calendarLocale = localeTag();
      fullDate = new Intl.DateTimeFormat(calendarLocale, { weekday: 'long', month: 'long', day: 'numeric' });
      shortDay = new Intl.DateTimeFormat(calendarLocale, { weekday: 'short' });
    }
    const d = fromKey(key),
      overview = dayOverview(key),
      sel = key === focus,
      now = key === nowDay(),
      desc = fullDate.format(d) + ', ' + overview.label;
    const cls =
      (compact ? 'week-day' : 'calendar-day') +
      (sel ? ' selected' : '') +
      (now ? ' today' : '') +
      (!compact && month !== d.getMonth() ? ' outside' : '');
    return (
      '<button type="button" class="' +
      cls +
      '" data-calendar-date="' +
      key +
      '" ' +
      'aria-pressed="' +
      sel +
      '" tabindex="' +
      (sel ? 0 : -1) +
      '"' +
      (now ? ' aria-current="date"' : '') +
      ' aria-label="' +
      safe(desc) +
      '">' +
      (compact
        ? '<span class="weekday-name" aria-hidden="true">' +
          safe(shortDay.format(d).slice(0, 2)) +
          '</span><span class="day-number">' +
          d.getDate() +
          '</span>'
        : '<span>' + d.getDate() + '</span>') +
      (overview.tone !== 'none'
        ? '<i class="calendar-dot dot-' + overview.tone + '" aria-hidden="true"></i>'
        : '') +
      '</button>'
    );
  }
  function weekHTML(focus) {
    const anchor = mondayKey(focus);
    return Array.from({ length: 7 }, (_, i) => dateButton(addDays(anchor, i), true, focus)).join('');
  }
  function monthHTML(focus) {
    const d = fromKey(focus),
      year = d.getFullYear(),
      month = d.getMonth();
    const first = new Date(year, month, 1, 12),
      offset = (first.getDay() + 6) % 7,
      lastDay = new Date(year, month + 1, 0, 12).getDate(),
      cells = Math.ceil((offset + lastDay) / 7) * 7,
      start = localDay(first);
    return Array.from({ length: cells }, (_, i) =>
      dateButton(addDays(start, i - offset), false, focus, month),
    ).join('');
  }
  const calendarKey = () => [selectedDate, revision, minuteStamp(), state.language].join('|');
  function renderWeek() {
    const key = calendarKey();
    if (key === weekRenderKey) return;
    weekRenderKey = key;
    drum.innerHTML = '<div class="week-page">' + weekHTML(selectedDate) + '</div>';
  }
  function renderMonth() {
    const key = calendarKey();
    if (key === monthRenderKey) return;
    monthRenderKey = key;
    document.querySelector('.calendar-weekdays').innerHTML = Array.from(
      { length: 7 },
      (_, i) =>
        '<span>' +
        safe(
          new Date(2023, 0, i + 2)
            .toLocaleDateString(localeTag(), { weekday: 'narrow' })
            .toLocaleUpperCase(localeTag()),
        ) +
        '</span>',
    ).join('');
    $('calendar-grid').innerHTML = monthHTML(selectedDate);
  }
  let calendarFold = null;
  function calendarControls() {
    $('calendar-expand').setAttribute('aria-expanded', String(monthExpanded));
    $('calendar-prev').setAttribute('aria-label', monthExpanded ? 'Previous month' : 'Previous week');
    $('calendar-next').setAttribute('aria-label', monthExpanded ? 'Next month' : 'Next week');
  }
  function finishCalendarFold() {
    calendarFold?.cancel();
    calendarFold = null;
    const month = $('calendar-month-view');
    month.hidden = !monthExpanded;
    drum.hidden = monthExpanded;
    month.inert = drum.inert = false;
  }
  function renderCalendar() {
    pager.clear();
    if (calendarFold) finishCalendarFold();
    const restoreDayFocus = pages.contains(document.activeElement);
    const d = fromKey(selectedDate);
    $('calendar-month').textContent = d.toLocaleDateString(localeTag(), { month: 'long', year: 'numeric' });
    calendarControls();
    $('calendar-month-view').hidden = !monthExpanded;
    drum.hidden = monthExpanded;
    if (monthExpanded) renderMonth();
    else renderWeek();
    if (restoreDayFocus) currentPage()?.querySelector('.selected')?.focus({ preventScroll: true });
    calendarView(
      planData(
        selectedDate,
        d.toLocaleDateString(localeTag(), { weekday: 'long', day: 'numeric', month: 'short' }),
      ),
    );
  }
  function toggleCalendarMode() {
    pager.finish();
    monthExpanded = !monthExpanded;
    if (motionReduced()) {
      renderCalendar();
      return;
    }
    calendarControls();
    const month = $('calendar-month-view');
    month.inert = !monthExpanded;
    drum.inert = monthExpanded;
    if (calendarFold) {
      calendarFold.reverse();
      return;
    }
    drum.hidden = month.hidden = false;
    renderWeek();
    renderMonth();
    calendarFold = foldCalendar(drum, month, monthExpanded, finishCalendarFold);
    if (!calendarFold) finishCalendarFold();
  }
  window.addEventListener('resize', () => {
    if (calendarFold) finishCalendarFold();
  });
  function calendarNeighbor(direction) {
    if (!monthExpanded) return addDays(selectedDate, direction * 7);
    const d = fromKey(selectedDate),
      next = new Date(d.getFullYear(), d.getMonth() + direction, 1, 12);
    next.setDate(Math.min(d.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    return localDay(next);
  }
  function moveCalendar(direction) {
    pager.finish();
    selectCalendarDate(calendarNeighbor(direction));
  }
  const drum = $('week-drum');
  const pages = drum.parentElement;
  const currentPage = () => (monthExpanded ? $('calendar-grid') : drum.firstElementChild);
  const pager = calendarPager(pages, {
    current: currentPage,
    select: selectCalendarDate,
    reduce: motionReduced,
    before() {
      if (calendarFold) finishCalendarFold();
    },
    adjacent(direction) {
      const key = calendarNeighbor(direction);
      return {
        key,
        get html() {
          return monthExpanded ? monthHTML(key) : weekHTML(key);
        },
      };
    },
  });
  // A minute boundary or a queued dose refresh may occur during a swipe.
  // Keep the live page mounted until its drag and landing have finished.
  function refreshCalendar() {
    pager.whenIdle(() => {
      if (currentTab === 'calendar') renderCalendar();
    });
  }
  pages.addEventListener('keydown', (e) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!delta || e.altKey || e.ctrlKey || e.metaKey || !e.target.closest('[data-calendar-date]')) return;
    e.preventDefault();
    pager.finish();
    selectCalendarDate(addDays(selectedDate, delta));
    currentPage().querySelector('.selected')?.focus({ preventScroll: true });
  });

  const measureFavorites = enableFavoriteScroll($('favorite-list'));
  function renderSkinChoice() {
    const id = styleDraft.skinId,
      el = $('skins');
    el.querySelector('img').src = art(all.includes(id) ? id : 20);
    el.querySelector('b').textContent = tr('Skins');
    el.querySelector('small').textContent = skinTitle(id) || 'Hinode';
    for (const item of $('favorite-list').children) {
      item.setAttribute('aria-pressed', String(Number(item.dataset.favorite) === id));
    }
  }
  function renderFavoriteSkins() {
    if (!styleDraft) return;
    const list = $('favorite-list'),
      { stars, owned } = read();
    const favorites = stars
      .slice()
      .reverse()
      .sort((a, b) => Number(owned.includes(b)) - Number(owned.includes(a)));
    $('favorite-skins').hidden = !favorites.length;
    list.replaceChildren(
      ...favorites.map((id) => {
        const item = document.createElement('button'),
          img = document.createElement('img');
        item.type = 'button';
        item.dataset.favorite = String(id);
        item.disabled = !owned.includes(id);
        item.title = skinTitle(id) + (item.disabled ? ' · ' + tr('Locked') : '');
        item.setAttribute('aria-label', item.title);
        img.src = art(id);
        img.alt = '';
        img.draggable = false;
        img.loading = 'lazy';
        img.decoding = 'async';
        item.append(img);
        if (item.disabled) {
          item.insertAdjacentHTML(
            'beforeend',
            '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/></svg>',
          );
        } else {
          item.onclick = () => {
            if (!styleDraft || styleDraft.skinId === id) return;
            const current = read();
            if (!current.owned.includes(id) || !current.stars.includes(id)) return renderFavoriteSkins();
            styleDraft.skinId = id;
            renderSkinChoice();
            haptic(5);
          };
        }
        return item;
      }),
    );
    renderSkinChoice();
    const selected = list.querySelector('[aria-pressed="true"]');
    list.scrollLeft = selected
      ? Math.max(0, selected.offsetLeft - (list.clientWidth - selected.offsetWidth) / 2)
      : 0;
    measureFavorites();
  }
  const closet = $('closet'),
    root = $('wardrobe').attachShadow({ mode: 'open' });
  for (const name of ['vendor/focus-blister', 'skin', 'packs']) {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = './' + name + '.css';
    root.append(css);
  }
  let dispose;
  function browse(startInPacks = false) {
    if (closet.open) return;
    const child = !!styleDraft && sheetParents.length > 0;
    // The brush remains the entrance. A nested medication editor only
    // applies to its draft. On Today keep the existing Apply picker.
    const targets = child
      ? [styleDraft]
      : state.medicines.map((m) => (m.id === styleDraft?.id ? { ...m, ...styleDraft } : m));
    const uk = currentLanguage() === 'uk';
    function applySkin(med, id) {
      if (!med) {
        closet.close();
        return;
      }
      if (!all.includes(id) || !unchanged()) return;
      if (styleDraft && med.id === styleDraft.id) med = styleDraft;
      med.skinId = id;
      closet.close();
      if (styleDraft && med === styleDraft) {
        finishStyle(true);
        if (child) return;
      } else {
        // Switch to the selected blister unless this would discard a pending edit.
        const original = state.medicines.find((m) => m.id === styleDraft?.id);
        const dirty = original && appearanceFields.some((k) => original[k] !== styleDraft[k]);
        if (!dirty) {
          state.activeId = med.id;
          if (styleDraft) finishStyle(false);
          else setTab('home');
        }
        updateState();
      }
      flushSave();
      if (!$('save-warning').hidden || stale) return;
      haptic();
      toast((uk ? 'Застосовано · ' : 'Applied · ') + skinTitle(id));
    }
    const panel = $('panel').content.firstElementChild.cloneNode(true);
    root.append(panel);
    closet.showModal();
    pack.visible(false);
    dispose = openCollection(
      panel,
      targets,
      targets.find((m) => m.id === styleDraft?.id) || active(),
      uk,
      child,
      applySkin,
      haptic,
      motionReduced(),
      {
        onPreview: viewMotion,
        design: readDesign(),
        page: startInPacks === true ? 'shop' : undefined,
      },
    );
  }
  $('skins').onclick = () => browse();
  closet.oncancel = (e) => {
    e.preventDefault();
    if (!root.querySelector('.packs[inert]')) dispose?.back?.();
  };
  closet.onclose = () => {
    dispose?.();
    dispose = null;
    renderFavoriteSkins();
    if (!activeSheet && currentTab === 'home') pack.visible(true);
  };
  window.addEventListener('storage', (e) => {
    if (styleDraft && !closet.open && e.key === profileKey(collectionKey)) renderFavoriteSkins();
  });
  const feedbackSupported = feedback.supported;
  const options = {
    haptics: 'haptics',
    reduced: 'reduceMotion',
    'private-alert': 'privateAlerts',
    clock24: 'timeFormat',
  };
  for (const [id, key] of Object.entries(options))
    $(id).onchange = (e) => {
      const yes = e.target.checked;
      if (id === 'clock24') state.timeFormat = yes ? '24' : '12';
      else state.accessibility[key] = yes;
      if (id === 'reduced') pack.reset();
      if (id === 'private-alert' && yes && !$('reminder-alert').hidden)
        $('alert-title').textContent = tr('Time for your medication');
      if (id === 'haptics' && yes) haptic(20);
      updateState();
      flushSave();
      renderSettings();
    };
  function renderSettings() {
    $('local-info').textContent = msg('local');
    for (const [id, key] of Object.entries(options))
      $(id).checked = id === 'clock24' ? state.timeFormat === '24' : !!state.accessibility[key];
    $('haptics').disabled = !feedbackSupported;
    if (!feedbackSupported) $('haptics').checked = false;
    $('unsupported').hidden = feedbackSupported;
    $('reduced').disabled = !!reduceQuery?.matches;
    $('reduced').checked = motionReduced();
    showTiltSetting();
    refreshMotion();
    const dark = state.theme === 'dark' || (state.theme === 'system' && darkQuery?.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#f2f2f7');
    document.documentElement.classList.toggle('large-text', !!state.accessibility?.largeText);
    document.documentElement.classList.toggle(
      'high-contrast',
      !!state.accessibility?.contrast || !!contrastQuery?.matches,
    );
    document.documentElement.classList.toggle('reduce-motion', motionReduced());
    $('language-select').value = state.language || 'en';
    document.querySelectorAll('[data-theme-option]').forEach((b) => {
      const yes = b.dataset.themeOption === state.theme;
      b.classList.toggle('selected', yes);
      b.setAttribute('aria-pressed', String(yes));
    });
  }

  // One modal surface at a time. Child appearance/removal sheets suspend the
  // editor and preserve its draft until their explicit save/cancel action.
  function openSheet(id, child = false) {
    if (
      refilling ||
      (!child && activeSheet) ||
      (child && !activeSheet) ||
      activeSheet?.classList.contains('closing')
    )
      return false;
    if (child) {
      sheetParents.push({ overlay: activeSheet, focus: document.activeElement });
      activeSheet.hidden = true;
    } else {
      returnFocus = document.activeElement;
      document.body.style.overflow = 'hidden';
      const shell = document.querySelector('.mobile-shell');
      if ('inert' in shell) shell.inert = true;
      pack.visible(false);
    }
    activeSheet = $(id);
    activeSheet.hidden = false;
    activeSheet.classList.remove('closing');
    return true;
  }
  function closeSheet(onClosed, all = false) {
    const overlay = activeSheet;
    if (!overlay || overlay.classList.contains('closing')) return;
    const finish = () => {
      overlay.hidden = true;
      overlay.classList.remove('closing');
      if (sheetParents.length && !all) {
        const previous = sheetParents.pop();
        activeSheet = previous.overlay;
        activeSheet.hidden = false;
        if (onClosed) onClosed();
        if (previous.focus?.isConnected) previous.focus.focus({ preventScroll: true });
        return;
      }
      sheetParents.length = 0;
      activeSheet = null;
      document.body.style.overflow = '';
      const shell = document.querySelector('.mobile-shell');
      if ('inert' in shell) shell.inert = false;
      if (currentTab === 'home') pack.visible(true);
      if (returnFocus?.isConnected && !returnFocus.closest('[hidden]'))
        returnFocus.focus({ preventScroll: true });
      returnFocus = null;
      if (onClosed) onClosed();
      checkReminders();
    };
    if (motionReduced()) {
      finish();
      return;
    }
    overlay.classList.add('closing');
    setTimeout(finish, 250);
  }
  function cancelActiveSheet() {
    if (activeSheet?.id === 'med-editor-sheet') cancelEditor();
    else if (activeSheet?.id === 'style-overlay') cancelStyle();
    else if (activeSheet?.id === 'remove-med-sheet') cancelRemoval();
  }
  // The sheet header is the drag target. Scrolling inside forms and wheel
  // pickers is independent and can never dismiss the editor.
  for (const header of document.querySelectorAll('.sheet-header.round-sheet-header')) {
    const sheet = header.closest('.sheet'),
      overlay = sheet.parentElement;
    let drag = null;
    header.addEventListener('pointerdown', (e) => {
      if (
        !e.isPrimary ||
        e.button !== 0 ||
        e.target.closest('button,input,select,a') ||
        activeSheet !== overlay ||
        overlay.classList.contains('closing')
      )
        return;
      header.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, y: e.clientY, dy: 0 };
    });
    header.addEventListener('pointermove', (e) => {
      if (e.pointerId !== drag?.id) return;
      drag.dy = Math.max(0, e.clientY - drag.y);
      if (!motionReduced()) sheet.style.translate = '0 ' + drag.dy + 'px';
    });
    function settle(e) {
      if (e.pointerId !== drag?.id) return;
      const { dy } = drag;
      drag = null;
      const dismiss =
        e.type === 'pointerup' && dy >= Math.min(110, sheet.offsetHeight * 0.24) && activeSheet === overlay;
      sheet.style.removeProperty('translate');
      if (dy && !motionReduced() && sheet.animate)
        sheet.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], {
          duration: dismiss ? 235 : 190,
          easing: dismiss ? 'ease-in' : 'cubic-bezier(.2,.8,.25,1)',
        });
      if (dismiss) cancelActiveSheet();
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      header.addEventListener(event, settle);
  }
  function shapeButtons(selected, color) {
    return BlistrPack.shapes
      .map(
        (s) =>
          '<button type="button" class="shape-option ' +
          (s.id === selected ? 'selected' : '') +
          '" data-style-kind="shape" data-style-value="' +
          s.id +
          '" aria-pressed="' +
          (s.id === selected) +
          '">' +
          BlistrPack.pillHTML(s.id, color) +
          '<span>' +
          s.label +
          '</span></button>',
      )
      .join('');
  }
  function renderStyle() {
    const med = styleDraft;
    if (!med) return;
    $('style-med-name').textContent = med.name;
    $('shape-options').innerHTML = shapeButtons(BlistrPack.shapeId(med.shape), med.color);
    $('color-options').innerHTML = BlistrPack.colors
      .map(
        (c) =>
          '<button type="button" class="color-option ' +
          (BlistrPack.colorId(med.color) === c.id ? 'selected' : '') +
          '" data-style-kind="color" data-style-value="' +
          c.id +
          '" aria-label="' +
          c.label +
          '" title="' +
          c.label +
          '" aria-pressed="' +
          (BlistrPack.colorId(med.color) === c.id) +
          '" style="--chip-color:' +
          c.hex +
          '"><span></span></button>',
      )
      .join('');
    $('layout-options').innerHTML = [2, 3, 4, 5]
      .map(
        (n) =>
          '<button type="button" class="layout-option ' +
          (Number(med.layout) === n ? 'selected' : '') +
          '" data-style-kind="layout" data-style-value="' +
          n +
          '" aria-pressed="' +
          (Number(med.layout) === n) +
          '">' +
          n +
          ' columns</button>',
      )
      .join('');
    const select = $('style-count'),
      used = usedCount(med);
    // A previous custom value belongs only to its own medication.
    const choices = packSizes.filter((n) => n >= used);
    if (validSize(med.count) && !choices.includes(med.count)) choices.push(med.count);
    select.replaceChildren(
      ...choices
        .sort((a, b) => a - b)
        .map((n) => new Option(tr(n + ' ' + (n === 1 ? 'pill' : 'pills')), String(n))),
    );
    select.value = String(med.count);
    select.disabled = choices.length === 1;
  }
  function openStyle(fromEditor = false) {
    const med = fromEditor ? editorDraft : active();
    if (!med) return;
    if (fromEditor) {
      rememberEditorFields();
      timeWheel.close();
    }
    if (!openSheet('style-overlay', fromEditor)) return;
    styleDraft = editableStyle(med);
    renderStyle();
    renderFavoriteSkins();
    $('style-overlay').querySelector('.sheet-body').scrollTop = 0;
    $('cancel-style').focus({ preventScroll: true });
  }
  function setStyle(kind, value) {
    const med = styleDraft;
    if (!med) return;
    const allowed = {
      shape: BlistrPack.shapes.map((s) => s.id),
      color: BlistrPack.colors.map((c) => c.id),
      layout: ['2', '3', '4', '5'],
    };
    if (!allowed[kind]?.includes(value) || med[kind] === value) return;
    med[kind] = value;
    if (kind === 'color') med.customTint = true;
    renderStyle();
  }
  function finishStyle(saveDraft = false) {
    const draft = styleDraft,
      child = sheetParents.length > 0;
    if (saveDraft && draft) {
      const med = child ? editorDraft : state.medicines.find((m) => m.id === draft.id);
      if (med) {
        applyAppearance(med, draft, child);
        if (!child) updateState();
      }
    }
    styleDraft = null;
    closeSheet(() => {
      if (child) renderEditor();
      else if (currentTab === 'home') renderHome();
      else renderPlanOverview();
    });
  }
  function cancelStyle() {
    finishStyle(false);
  }
  function confirmDose(slot) {
    if (
      !slot ||
      completedDose(slotStatus(slot)) ||
      ['skipped', 'missed'].includes(slotStatus(slot)) ||
      refilling
    )
      return;
    const needed = slot.quantity - (slotLog(slot)?.pills?.length || 0),
      available = Array.from({ length: slot.med.count }, (_, i) => i).filter((i) => !slot.med.taken[i]);
    if (!unchanged()) return;
    const n = Math.min(needed, available.length);
    // Never log a different quantity from the one shown on the reminder.
    if (Number($('alert-take').dataset.amount) !== n) {
      showReminder(slot.med, slot);
      return;
    }
    if (n < needed) {
      selectMedicine(slot.med.id);
      if (currentTab !== 'home') setTab('home');
      if (!n) {
        refillPack();
        return;
      }
    }
    const time = new Date().toISOString();
    for (const i of available.slice(0, n)) recordPill(slot.med, i, time, slot);
    saveRecord();
    selectMedicine(slot.med.id);
    if (currentTab === 'home') renderHome();
    else if (currentTab === 'calendar') refreshCalendar();
    toast(
      n < needed
        ? tr(slotLog(slot).pills.length + ' of ' + slot.quantity + ' confirmed')
        : 'Dose marked as taken',
      true,
    );
    if (n < needed) $('refill-pack').scrollIntoView({ block: 'nearest' });
  }
  function findSlot() {
    return resolveAlert(currentAlert, state.medicines, scheduledSlots, slotStatus);
  }
  function dismissAlert() {
    $('reminder-alert').hidden = true;
    currentAlert = null;
  }
  const secure = $('secure'),
    secret = $('secret'),
    repeat = $('repeat');
  function passwordFor(create) {
    const uk = currentLanguage() === 'uk';
    const title = tr(create ? 'Encrypted backup' : 'Restore backup');
    $('secure-title').textContent = title;
    $('secure-ok').textContent = title;
    $('secure-tip').textContent = create
      ? uk
        ? 'Від 12 символів. Збережи пароль, без нього відновлення неможливе.'
        : 'Use at least 12 characters. Keep the password safe to restore your backup.'
      : uk
        ? 'Введи пароль резервної копії.'
        : 'Enter your backup password.';
    secret.autocomplete = create ? 'new-password' : 'current-password';
    secret.placeholder = uk ? 'Пароль' : 'Password';
    secret.minLength = create ? 12 : 1;
    repeat.hidden = !create;
    repeat.required = create;
    repeat.disabled = !create;
    repeat.setCustomValidity('');
    secure.returnValue = '';
    return new Promise((resolve) => {
      secure.onclose = () => {
        const value = secure.returnValue === 'ok' ? secret.value : null;
        $('secure-form').reset();
        secure.onclose = null;
        resolve(value);
      };
      secure.showModal();
      secret.focus();
    });
  }
  $('secure-cancel').onclick = () => secure.close('cancel');
  repeat.oninput = secret.oninput = () => repeat.setCustomValidity('');
  $('secure-form').onsubmit = (e) => {
    e.preventDefault();
    if (!repeat.hidden && secret.value !== repeat.value) {
      repeat.setCustomValidity(tr('Passwords did not match.'));
      repeat.reportValidity();
      return;
    }
    secure.close('ok');
  };
  $('export-data').onclick = async () => {
    if (!unchanged()) return;
    if (!window.crypto?.subtle) {
      toast('Secure backup is unavailable on this device.');
      return;
    }
    const pw = await passwordFor(true);
    if (!pw) return;
    $('export-data').disabled = true;
    try {
      const collection = read();
      if (collection.unreadable || !unchanged()) throw Error('Storage');
      const data = await encryptBackup(pw, { ...state, collection });
      const file = new Blob([JSON.stringify(data)], { type: 'application/json' });
      if (file.size > 12 * 1024 * 1024) throw Error('Size limit');
      const url = URL.createObjectURL(file),
        a = document.createElement('a');
      a.href = url;
      a.download = 'blistr-encrypted-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast('Encrypted backup ready');
    } catch {
      toast('Could not create the backup. Try again.');
    } finally {
      $('export-data').disabled = false;
    }
  };
  $('import-data').onclick = () => $('import-file').click();
  $('import-file').onchange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    $('import-data').disabled = true;
    try {
      if (file.size > 12 * 1024 * 1024) throw Error('Size limit');
      const incoming = JSON.parse(await file.text());
      checkHeader(incoming);
      const pw = await passwordFor(false);
      if (!pw) return;
      const restored = await decryptBackup(pw, incoming);
      const next = { ...state };
      for (const field of [
        'medicines',
        'events',
        'activeId',
        'flat',
        'timeFormat',
        'theme',
        'language',
        'accessibility',
      ]) {
        if (Object.hasOwn(restored, field)) next[field] = restored[field];
      }
      next.archivedMedicines = restored.archivedMedicines || [];
      assignDefaults([...next.medicines, ...next.archivedMedicines]);
      for (const med of [...next.medicines, ...next.archivedMedicines]) ensureSchedule(med);
      migratePacks(next);
      if (!next.medicines.some((m) => m.id === next.activeId)) next.activeId = next.medicines[0]?.id || null;
      next.theme = ['system', 'light', 'dark'].includes(next.theme) ? next.theme : 'system';
      next.language = window.BlistrI18n.languages.includes(next.language) ? next.language : 'en';
      next.timeFormat = next.timeFormat === '24' ? '24' : '12';
      next.accessibility = { haptics: true, ...next.accessibility };
      if (
        !window.confirm(
          tr('Restore this backup? It will replace the medication data currently on this device.'),
        )
      )
        return;
      await flushLocked();
      const restore = () => {
        if (!readFailed && !unchanged()) throw Error('Conflict');
        const last = profile().getItem(profileKey('blistr.collection.1'));
        if (restored.collection && !saveVault(normalize(restored.collection))) throw Error('Storage');
        try {
          writeState(next);
          readFailed = false;
        } catch (err) {
          if (restored.collection) {
            const key = profileKey('blistr.collection.1');
            if (last === null) profile().removeItem(key);
            else profile().setItem(key, last);
          }
          throw err;
        }
      };
      if (navigator.locks?.request)
        await navigator.locks.request(STORAGE_KEY, () =>
          navigator.locks.request('blistr-collection', restore),
        );
      else restore();
      Object.assign(state, next);
      currentAlert = null;
      $('reminder-alert').hidden = true;
      updateState();
      renderSettings();
      setTab('home');
      localizeUI();
      toast('Backup restored');
    } catch {
      toast('Could not restore. Check the file and password.');
    } finally {
      $('import-data').disabled = false;
    }
  };
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab) {
      if (tab.matches('.nav-item.active')) {
        window.scrollTo({ top: 0, behavior: motionReduced() ? 'instant' : 'smooth' });
      } else setTab(tab.dataset.tab);
      return;
    }
    if (e.target.closest('[data-add]')) {
      openDetail();
      return;
    }
    const med = e.target.closest('[data-select-med]');
    if (med) {
      if (e.detail === 0 || performance.now() >= railIgnoreClickUntil) {
        clearTimeout(railSettleTimer);
        railUserScrolling = false;
        selectMedicine(med.dataset.selectMed, true);
      }
      return;
    }
    const edit = e.target.closest('[data-plan-edit]');
    if (edit) {
      openDetail(edit.dataset.planEdit);
      return;
    }
    const time = e.target.closest('[data-edit-time]');
    if (time) {
      chooseEditorDose(Number(time.dataset.editTime));
      return;
    }
    const day = e.target.closest('[data-calendar-date]');
    if (day) {
      selectCalendarDate(day.dataset.calendarDate);
      return;
    }
    const theme = e.target.closest('[data-theme-option]');
    if (theme) {
      state.theme = theme.dataset.themeOption;
      updateState();
      renderSettings();
      return;
    }
    const style = e.target.closest('[data-style-kind]');
    if (style) {
      const { styleKind, styleValue } = style.dataset,
        restore = document.activeElement === style;
      setStyle(styleKind, styleValue);
      if (restore)
        $('style-overlay')
          .querySelector('[data-style-kind="' + styleKind + '"][data-style-value="' + styleValue + '"]')
          ?.focus({ preventScroll: true });
      return;
    }
    const count = e.target.closest('[data-dose-count]');
    if (count) {
      setDoseCount(Number(count.dataset.doseCount));
      return;
    }
    const remove = e.target.closest('[data-remove-med]');
    if (remove) {
      requestRemove(remove.dataset.removeMed);
      return;
    }
    const move = e.target.closest('[data-move-med]');
    if (move) {
      moveMedication(move.dataset.moveMed, Number(move.dataset.direction));
      return;
    }
    const weekday = e.target.closest('[data-weekday]');
    if (weekday && editorDraft) {
      const s = editorDraft.schedule,
        n = Number(weekday.dataset.weekday);
      if (s.days.includes(n)) {
        if (s.days.length === 1) {
          toast('Choose at least one weekday.');
          return;
        }
        s.days = s.days.filter((day) => day !== n);
      } else s.days = [...s.days, n].sort();
      renderEditorWeekdays();
      $('schedule-weekdays')
        .querySelector('[data-weekday="' + n + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.matches('[data-schedule-toggle]'))
      toggleSchedule(e.target.dataset.scheduleToggle, e.target.checked, e.target);
  });
  $('edit-meds').addEventListener('click', toggleMedsEditing);
  $('edit-pack').addEventListener('click', () => openStyle());
  $('med-appearance').addEventListener('click', () => openStyle(true));
  $('refill-pack').addEventListener('click', refillPack);
  $('calendar-today').addEventListener('click', () => selectCalendarDate(nowDay()));
  $('calendar-prev').addEventListener('click', () => moveCalendar(-1));
  $('calendar-next').addEventListener('click', () => moveCalendar(1));
  $('calendar-expand').addEventListener('click', toggleCalendarMode);
  $('close-style').addEventListener('click', () => finishStyle(true));
  $('cancel-style').addEventListener('click', cancelStyle);
  $('save-med').addEventListener('click', saveEditor);
  $('cancel-med').addEventListener('click', cancelEditor);
  $('remove-med').addEventListener('click', () => requestRemove(editorDraft?.id, true));
  $('confirm-remove-med').addEventListener('click', archiveMedication);
  $('cancel-remove-med').addEventListener('click', cancelRemoval);
  for (const id of ['style-overlay', 'med-editor-sheet', 'remove-med-sheet'])
    $(id).addEventListener('click', (e) => {
      if (e.target === $(id)) cancelActiveSheet();
    });
  document.addEventListener('keydown', (e) => {
    if ($('closet').open || $('secure').open || $('stale').open) return;
    if (!activeSheet) {
      if (e.key === 'Escape' && currentTab === 'settings') {
        e.preventDefault();
        setTab('home');
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelActiveSheet();
      return;
    }
    if (e.key === 'Tab') {
      const items = [
        ...activeSheet.querySelectorAll(
          'button:not([disabled]),input:not([disabled]),select:not([disabled]),summary,[tabindex="0"]',
        ),
      ].filter((el) => !el.closest('[hidden],[inert]') && el.getClientRects().length);
      if (
        items.length &&
        ((e.shiftKey && document.activeElement === items[0]) ||
          (!e.shiftKey && document.activeElement === items.at(-1)))
      ) {
        e.preventDefault();
        items[e.shiftKey ? items.length - 1 : 0].focus();
      }
    }
  });
  $('style-count').addEventListener('change', (e) => {
    const next = Number(e.target.value);
    if (!styleDraft || !validSize(next) || next < usedCount(styleDraft)) {
      renderStyle();
      return;
    }
    styleDraft.count = next;
    renderStyle();
  });
  $('med-name').addEventListener('input', (e) => {
    if (editorDraft) {
      editorDraft.name = e.target.value;
      $('editor-med-label').textContent = e.target.value;
    }
  });
  $('med-strength').addEventListener('input', (e) => {
    if (editorDraft) editorDraft.strength = e.target.value;
  });
  $('dose-quantity').addEventListener('change', (e) => {
    if (editorDraft) editorDraft.schedule.quantity = Number(e.target.value);
  });
  $('reminder-enabled').addEventListener('change', (e) => {
    if (editorDraft) editorDraft.reminder.enabled = e.target.checked;
  });
  for (const [id, key] of [
    ['schedule-start', 'start'],
    ['schedule-end', 'end'],
  ])
    $(id).addEventListener('change', (e) => {
      if (editorDraft) editorDraft.schedule[key] = e.target.value;
    });
  $('language-select').addEventListener('change', (e) => {
    const lang = e.target.value;
    if (!window.BlistrI18n?.languages.includes(lang)) return;
    state.language = lang;
    updateState();
    renderSettings();
    localizeUI();
  });
  contrastQuery?.addEventListener?.('change', renderSettings);
  darkQuery?.addEventListener?.('change', () => {
    if (state.theme === 'system') renderSettings();
  });
  reduceQuery?.addEventListener?.('change', () => {
    renderSettings();
    pack.reset();
    refreshMotion();
    updateNavLens(currentTab);
  });
  $('alert-dismiss').addEventListener('click', dismissAlert);
  $('alert-snooze').addEventListener('click', () => {
    if (currentAlert) {
      const slot = findSlot();
      if (slot) {
        slot.med.reminder.snoozes[slot.key] = new Date(Date.now() + 10 * 60000).toISOString();
        updateState();
        toast('Reminder snoozed for 10 minutes');
      }
    }
    $('reminder-alert').hidden = true;
    currentAlert = null;
  });
  $('alert-take').addEventListener('click', () => {
    const slot = currentAlert ? findSlot() : null;
    $('reminder-alert').hidden = true;
    currentAlert = null;
    confirmDose(slot);
  });
  document.querySelector('.mobile-main').addEventListener('animationend', (e) => {
    if (e.target.classList.contains('app-screen')) e.target.classList.remove('screen-enter');
  });
  if (
    'serviceWorker' in navigator &&
    window.isSecureContext &&
    ['https:', 'http:'].includes(location.protocol)
  ) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => {
      if (e.data?.type === 'OPEN_REMINDERS') setTab('reminders');
    });
  }
  if ('IntersectionObserver' in window)
    new IntersectionObserver(
      (entries) =>
        pack.visible(currentTab === 'home' && !activeSheet && !closet.open && !!entries[0]?.isIntersecting),
      { rootMargin: '40px' },
    ).observe($('pack-stage'));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      flushSave();
      pack.visible(false);
    } else {
      refreshDate();
      if (currentTab === 'home' && !activeSheet && !closet.open) {
        pack.visible(true);
        renderTodayDoses();
      }
      checkReminders();
    }
  });
  let lastMinute = minuteStamp(),
    lastDay = nowDay();
  function refreshDate() {
    const today = nowDay();
    if (lastDay === today) return;
    if (selectedDate === lastDay) selectedDate = today;
    lastDay = today;
    weekRenderKey = monthRenderKey = '';
    $('today-date').textContent = new Date().toLocaleDateString(localeTag(), {
      weekday: 'short',
      day: 'numeric',
      month: 'long',
    });
    if (currentTab === 'calendar') refreshCalendar();
  }
  setInterval(() => {
    if (document.hidden) return;
    refreshDate();
    checkReminders();
    const minute = minuteStamp();
    if (minute === lastMinute) return;
    lastMinute = minute;
    if (currentTab === 'home') renderTodayDoses();
    else if (currentTab === 'calendar') refreshCalendar();
  }, 15000);
  if (readFailed) {
    $('save-warning').hidden = false;
    $('save-warning').textContent = msg('readFail');
  }
  renderSettings();
  renderHome();
  updateNavLens(currentTab);
  localizeUI();
  checkReminders();
  const importWindow = () =>
    acceptDesign(currentLanguage() === 'uk', () => {
      if (!closet.open) browse();
      else dispose?.update(readDesign());
    });
  window.addEventListener('hashchange', importWindow);
  importWindow();
})();
