import test from 'node:test';
import assert from 'node:assert/strict';
import { initialState } from '../src/medications/samples.js';
import { associatePill } from '../src/medications/confirm.js';
import {
  scheduledSlots,
  nowDay,
  slotStatus,
  addDays,
  saveScheduleRevision,
} from '../src/medications/schedule.js';
import { haptics } from '../src/platform/haptics.js';

test('Sample dates are local, separate and silent', () => {
  const first = initialState(),
    second = initialState();
  assert.notEqual(first.activeId, second.activeId);
  for (const med of first.medicines) {
    assert.equal(scheduledSlots(med, nowDay()).length, 1);
    assert.equal(med.reminder.enabled, false);
    assert.equal(scheduledSlots(med, addDays(nowDay(), -1)).length, 0);
  }
});
test('Finish the same dose across a refill even when a closer time becomes available', () => {
  const med = initialState().medicines[0];
  med.schedule.quantity = 2;
  med.schedule.times = [
    { hour: 10, minute: 30 },
    { hour: 10, minute: 32 },
  ];
  const today = nowDay(),
    take = today + 'T10:30:30',
    finish = today + 'T10:32:00';
  const key = associatePill([], med, 11, take);
  med.packNumber++;
  const events = [
    { action: 'take', medId: med.id, packNumber: 1, doseKey: key, time: take },
    { action: 'refill', medId: med.id, packNumber: 2 },
  ];
  assert.equal(associatePill(events, med, 0, finish), key);
  assert.deepEqual(
    med.doseLogs[key].pills.map((p) => [p.packNumber, p.index]),
    [
      [1, 11],
      [2, 0],
    ],
  );
  assert.equal(slotStatus(scheduledSlots(med, today)[0]), 'taken');
  assert.equal(Object.keys(med.doseLogs).length, 1);
});
test('An edit cannot change a confirmed amount or its original planned time', () => {
  const med = initialState().medicines[0],
    today = nowDay();
  associatePill([], med, 0, today + 'T10:30:00');
  med.schedule.times = [{ hour: 19, minute: 5 }];
  med.schedule.quantity = 3;
  saveScheduleRevision(med);
  saveScheduleRevision(med);
  const [first] = scheduledSlots(med, today);
  assert.equal(first.time.hour, 10);
  assert.equal(first.quantity, 1);
  assert.equal(med.scheduleHistory.length, 1);
  assert.equal(scheduledSlots(med, addDays(today, 1))[0].quantity, 3);
});
test('Native feedback sends a single impact and respects the fallback path', () => {
  const web = [],
    ios = [];
  const host = { navigator: { vibrate: (p) => web.push(p) } };
  const native = haptics(
    host,
    { isNativePlatform: () => true, isPluginAvailable: () => true },
    { impact: async (o) => ios.push(o.style) },
  );
  native.play(5);
  native.play(15);
  native.play([12, 40, 22]);
  assert.deepEqual(ios, ['LIGHT', 'MEDIUM', 'HEAVY']);
  assert.deepEqual(web, []);
  haptics(host, { isNativePlatform: () => false }).play(15);
  assert.deepEqual(web, [15]);
  const disabled = haptics({}, { isNativePlatform: () => false });
  assert.equal(disabled.supported, false);
  assert.doesNotThrow(() => disabled.play(5));
});
