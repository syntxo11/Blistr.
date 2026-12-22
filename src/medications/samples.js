import { reminderDefault } from '../engine/reminders.js';
import { defaultSchedule, scheduleSnapshot } from './schedule.js';
const uid = () => globalThis.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2);
const demoMedicine = (name, strength, shape, color, foil, count, layout) => {
  const schedule = defaultSchedule();
  return {
    id: uid(),
    name,
    strength,
    shape,
    color,
    foil,
    count,
    layout,
    plastic: 'crushed',
    taken: {},
    reminder: reminderDefault(),
    schedule,
    scheduleHistory: [{ from: schedule.start, snapshot: scheduleSnapshot(schedule) }],
    doseLogs: {},
    packNumber: 1,
    packHistory: [],
    demo: true,
  };
};
const initialState = () => {
  const a = demoMedicine('Tablets', '', 'round', 'ivory', 'holo', 12, '3');
  const b = demoMedicine('Capsules', '', 'capsule', 'coral', 'pearl', 10, '2');
  // Sample packs have example schedules but never trigger reminders.
  for (const [med, hour, minute] of [
    [a, 10, 30],
    [b, 18, 0],
  ]) {
    med.schedule.enabled = true;
    med.schedule.times = [{ hour, minute }];
    med.schedule.timeCustomized = true;
    med.scheduleHistory = [{ from: med.schedule.start, snapshot: scheduleSnapshot(med.schedule) }];
  }
  return {
    medicines: [a, b],
    activeId: a.id,
    events: [],
    flat: false,
    timeFormat: '24',
    theme: 'system',
    language: 'en',
    accessibility: {
      largeText: false,
      contrast: false,
      reduceMotion: false,
      haptics: true,
      tiltDepth: false,
    },
  };
};

export { uid, initialState };
