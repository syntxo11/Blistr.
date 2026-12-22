// Display and confirm the same scheduled occurrence even across midnight.
export function reminderDefault() {
  return { enabled: false, hour: 9, minute: 0, lastFired: null, firedSlots: {}, snoozes: {} };
}
export function alertFor(slot) {
  return {
    medId: slot.med.id,
    index: slot.index,
    date: slot.date,
    hour: slot.time.hour,
    minute: slot.time.minute,
    quantity: slot.quantity,
  };
}
export function resolveAlert(alert, medicines, slots, status) {
  if (!alert) return null;
  const med = medicines.find((m) => m.id === alert.medId);
  if (!med?.schedule?.enabled || !med.reminder?.enabled) return null;
  return (
    slots(med, alert.date).find(
      (s) =>
        s.index === alert.index &&
        s.time.hour === alert.hour &&
        s.time.minute === alert.minute &&
        s.quantity === alert.quantity &&
        ['upcoming', 'unconfirmed'].includes(status(s)),
    ) || null
  );
}
export function updateSchedule(med, s, draft) {
  const enabled = draft.isNew || s.enabled || (draft.reminder.enabled && !med.reminder.enabled);
  const r = med.reminder;
  for (const [i, t] of (med.schedule?.times || []).entries()) {
    if (s.times[i]?.hour === t.hour && s.times[i]?.minute === t.minute) continue;
    for (const key of Object.keys(r.snoozes || {})) if (key.endsWith('|' + i)) delete r.snoozes[key];
  }
  med.schedule = {
    ...s,
    enabled,
    times: s.times.map((t) => ({ ...t })),
    days: [...s.days],
    timeCustomized: true,
  };
  r.enabled = draft.reminder.enabled;
}
