import test from 'node:test';
import assert from 'node:assert/strict';
import { reminderDefault, alertFor, resolveAlert, updateSchedule } from '../src/engine/reminders.js';
const schedule = { enabled: false, times: [{ hour: 23, minute: 58 }], quantity: 1, days: [1, 3] };
function example() {
  const med = { id: 'fixture', reminder: reminderDefault() };
  updateSchedule(med, schedule, { isNew: true, reminder: { enabled: true } });
  return med;
}
test('New medication can fire and snooze immediately without a reload', () => {
  const med = example(),
    second = example();
  assert.equal(med.schedule.enabled, true);
  assert.equal(med.reminder.enabled, true);
  med.reminder.firedSlots['2026-12-14|0'] = '1';
  med.reminder.snoozes['2026-12-14|0'] = '2026-12-15T00:08:00';
  assert.deepEqual(second.reminder, { ...reminderDefault(), enabled: true });
});
test('An intentionally paused schedule stays off on rename, enabling reminders explicitly starts it', () => {
  const med = example();
  med.schedule.enabled = false;
  updateSchedule(med, schedule, { isNew: false, reminder: { enabled: true } });
  assert.equal(med.schedule.enabled, false);
  med.reminder.enabled = false;
  updateSchedule(med, schedule, { isNew: false, reminder: { enabled: true } });
  assert.equal(med.schedule.enabled, true);
});
test('After midnight a pending notification can only resolve to its original slot', () => {
  const med = example(),
    date = '2026-12-14';
  const slot = { date, med, quantity: 1, time: schedule.times[0], index: 0 };
  const alert = alertFor(slot);
  const resolve = (s = slot, status = 'unconfirmed') =>
    resolveAlert(
      alert,
      [med],
      (_, d) => {
        assert.equal(d, date);
        return [s];
      },
      () => status,
    );
  assert.equal(resolve(), slot);
  assert.equal(resolve(slot, 'late'), null);
  assert.equal(resolve({ ...slot, quantity: 2 }), null);
  assert.equal(resolve({ ...slot, time: { hour: 9, minute: 0 } }), null);
  med.reminder.enabled = false;
  assert.equal(resolve(), null);
});
test('Rescheduling invalidates the old snooze and leaves other indexes alone', () => {
  const m = example();
  m.reminder.snoozes = { '2026-12-14|0': 'a', '2026-12-14|1': 'b' };
  updateSchedule(
    m,
    { ...schedule, times: [{ hour: 22, minute: 58 }] },
    { isNew: false, reminder: { enabled: true } },
  );
  assert.deepEqual(m.reminder.snoozes, { '2026-12-14|1': 'b' });
});
