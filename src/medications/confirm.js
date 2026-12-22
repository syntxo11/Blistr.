import { scheduledSlots, slotDue, localDay, slotLog } from './schedule.js';
function continueAfterRefill(events, med, slots, now) {
  // Only the immediate continuation can override the nearest time. This
  // matters when another alarm starts while the new pack is opening.
  const refill = events.at(-1),
    last = events.at(-2);
  if (
    refill?.action !== 'refill' ||
    refill.medId !== med.id ||
    med.packNumber !== refill.packNumber ||
    last?.action !== 'take' ||
    last.medId !== med.id ||
    last.packNumber !== med.packNumber - 1 ||
    !last.doseKey ||
    now - Date.parse(last.time) > 5 * 60000 ||
    now < Date.parse(last.time)
  )
    return null;
  return slots.find((slot) => slot.key === last.doseKey);
}
function associatePill(events, med, index, time, explicitSlot = null) {
  const takenAt = Date.parse(time),
    yesterday = new Date(takenAt);
  yesterday.setDate(yesterday.getDate() - 1);
  const recentYesterday = scheduledSlots(med, localDay(yesterday)).filter(
    (slot) => takenAt >= slotDue(slot) && takenAt - slotDue(slot) <= 4 * 60 * 60000,
  );
  const available = [...scheduledSlots(med, localDay(takenAt)), ...recentYesterday].filter((slot) => {
    const log = slotLog(slot);
    return !['skipped', 'missed'].includes(log?.status) && (log?.pills?.length || 0) < slot.quantity;
  });
  const candidate =
    explicitSlot ||
    continueAfterRefill(events, med, available, takenAt) ||
    available.sort((a, b) => Math.abs(takenAt - slotDue(a)) - Math.abs(takenAt - slotDue(b)))[0];
  if (!candidate) return null;
  const log = med.doseLogs[candidate.key] || {
    status: 'taken',
    pills: [],
    time,
    plannedTime: candidate.time,
    plannedQuantity: candidate.quantity,
  };
  log.pills.push({ packNumber: med.packNumber, index, time });
  log.time = time;
  log.status = 'taken';
  med.doseLogs[candidate.key] = log;
  return candidate.key;
}

export { associatePill };
