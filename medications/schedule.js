import { reminderDefault } from '../engine/reminders.js';
// A dose belongs to the local calendar day. Keep its original time after edits.
const localDay = (v) => new Date(v).toLocaleDateString('sv-SE');
const nowDay = () => localDay(Date.now());

const currentClock = () => ({ hour: new Date().getHours(), minute: new Date().getMinutes() });
const defaultSchedule = (reminder = reminderDefault()) => ({
  enabled: !!reminder.enabled,
  times: [reminder.enabled ? { hour: reminder.hour ?? 9, minute: reminder.minute ?? 0 } : currentClock()],
  days: [0, 1, 2, 3, 4, 5, 6],
  quantity: 1,
  start: nowDay(),
  end: '',
  timeCustomized: false,
});
const scheduleSnapshot = (s) => ({
  enabled: !!s.enabled,
  times: s.times.map((t) => ({ hour: t.hour, minute: t.minute })),
  days: [...s.days],
  quantity: s.quantity,
  start: s.start,
  end: s.end || '',
});
function saveScheduleRevision(med) {
  med.scheduleHistory ||= [];
  const from = nowDay(),
    snapshot = scheduleSnapshot(med.schedule);
  const index = med.scheduleHistory.findIndex((v) => v.from === from);
  if (index >= 0) med.scheduleHistory[index] = { from, snapshot };
  else med.scheduleHistory.push({ from, snapshot });
  med.scheduleHistory.sort((a, b) => a.from.localeCompare(b.from));
}
function ensureSchedule(med) {
  med.reminder ||= reminderDefault();
  med.schedule ||= defaultSchedule(med.reminder);
  med.schedule.times =
    Array.isArray(med.schedule.times) && med.schedule.times.length
      ? med.schedule.times.slice(0, 3)
      : [currentClock()];
  med.schedule.days = Array.isArray(med.schedule.days) ? med.schedule.days : [0, 1, 2, 3, 4, 5, 6];
  med.schedule.quantity = Math.min(6, Math.max(1, Number(med.schedule.quantity) || 1));
  med.schedule.start ||= nowDay();
  med.schedule.end ||= '';
  if (!Array.isArray(med.scheduleHistory) || !med.scheduleHistory.length)
    med.scheduleHistory = [{ from: med.schedule.start, snapshot: scheduleSnapshot(med.schedule) }];
  med.doseLogs ||= {};
  for (const log of Object.values(med.doseLogs)) {
    if (!Array.isArray(log.pills))
      log.pills = (log.pillIndexes || []).map((index) => ({
        packNumber: log.packNumber || med.packNumber || 1,
        index,
        time: log.time,
      }));
    delete log.pillIndexes;
  }
  med.packNumber ||= 1;
  med.packHistory ||= [];
  med.reminder.firedSlots ||= {};
  med.reminder.snoozes ||= {};
}
const slotKey = (date, index) => `${date}|${index}`;
const mins = (r) => Number(r.hour) * 60 + Number(r.minute);
function scheduledSlots(med, date) {
  const historic = date < nowDay();
  let revision = null;
  if (historic) {
    const history = med.scheduleHistory || [];
    for (let i = history.length - 1; i >= 0; i--) {
      if (history[i].from <= date) {
        revision = history[i];
        break;
      }
    }
  }
  const rule = historic ? revision?.snapshot : med.schedule,
    slots = new Map();
  const weekday = new Date(date + 'T12:00:00').getDay();
  if (rule?.enabled && date >= rule.start && (!rule.end || date <= rule.end) && rule.days.includes(weekday)) {
    rule.times.forEach((time, index) =>
      slots.set(index, { med, index, time, key: slotKey(date, index), date, quantity: rule.quantity }),
    );
  }
  // A log is tied to a date and its original planned dose, not to a later
  // edit of that clock time/quantity. Only the supported three keys are read.
  for (let index = 0; index < 3; index++) {
    const key = slotKey(date, index),
      log = med.doseLogs?.[key],
      existing = slots.get(index);
    if (!log || (!log.pills?.length && !['skipped', 'missed'].includes(log.status))) continue;
    const time = log.plannedTime || existing?.time;
    const quantity = Number(log.plannedQuantity) || existing?.quantity;
    if (time && quantity) slots.set(index, { med, index, time, key, date, quantity });
  }
  return [...slots.values()].sort((a, b) => mins(a.time) - mins(b.time));
}
const slotLog = (slot) => slot.med.doseLogs?.[slot.key];
const completedDose = (status) => ['taken', 'late', 'early'].includes(status);
const slotDue = (slot) => new Date(`${slot.date}T00:00:00`).setHours(slot.time.hour, slot.time.minute, 0, 0);
function slotStatus(slot) {
  const entry = slotLog(slot);
  if (['skipped', 'missed'].includes(entry?.status)) return entry.status;
  if ((entry?.pills?.length || 0) >= slot.quantity) {
    const at = Date.parse(entry?.time || entry.pills.at(-1)?.time || '');
    const offset = at - slotDue(slot);
    return Number.isFinite(offset) && offset > 60 * 60000
      ? 'late'
      : Number.isFinite(offset) && offset < -60 * 60000
        ? 'early'
        : 'taken';
  }
  return Date.now() >= slotDue(slot) ? 'unconfirmed' : 'upcoming';
}
const fromKey = (key) => new Date(key + 'T12:00:00');
function addDays(key, n) {
  const d = fromKey(key);
  d.setDate(d.getDate() + n);
  return localDay(d);
}
function mondayKey(key) {
  const d = fromKey(key);
  return addDays(key, -((d.getDay() + 6) % 7));
}

export {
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
};
