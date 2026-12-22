const bytesToBase64 = (bytes) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
};
const decode = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const versions = { 'blistr-encrypted-backup-v1': 250000, 'blistr-encrypted-backup-v2': 600000 };
const check = (ok) => {
  if (!ok) throw Error('Invalid backup');
};
const record = (v) => v && typeof v === 'object' && !Array.isArray(v);
const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const clock = (t) => record(t) && int(t.hour, 0, 23) && int(t.minute, 0, 59);
const date = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
function schedule(s) {
  check(record(s) && Array.isArray(s.times) && int(s.times.length, 1, 3) && s.times.every(clock));
  check(Array.isArray(s.days) && s.days.length <= 7 && s.days.every((n) => int(n, 0, 6)));
  check(int(s.quantity, 1, 6) && date(s.start) && (!s.end || date(s.end)) && typeof s.enabled === 'boolean');
}
export function validate(state, legacy = false) {
  check(record(state) && Array.isArray(state.medicines) && Array.isArray(state.events));
  const archive = state.archivedMedicines ?? [];
  check(Array.isArray(archive) && archive.length + state.medicines.length <= 250);
  const ids = new Set();
  for (const m of [...state.medicines, ...archive]) {
    check(record(m) && typeof m.id === 'string' && m.id.length && m.id.length <= 256 && !ids.has(m.id));
    ids.add(m.id);
    check(
      typeof m.name === 'string' &&
        m.name.length <= 512 &&
        typeof (m.strength ?? '') === 'string' &&
        int(m.count, 1, legacy ? 50 : 20) &&
        int(m.packNumber ?? 1, 1, 1e8),
    );
    if (m.slotIds !== undefined)
      check(
        m.count <= 20 &&
          Array.isArray(m.slotIds) &&
          m.slotIds.length === 20 &&
          new Set(m.slotIds).size === 20 &&
          m.slotIds.every((i) => int(i, 0, 49)),
      );
    check(
      record(m.taken ?? {}) &&
        record(m.reminder ?? {}) &&
        record(m.doseLogs ?? {}) &&
        record(m.foilTears ?? {}),
    );
    check(record(m.reminder?.snoozes ?? {}) && record(m.reminder?.firedSlots ?? {}));
    check(Array.isArray(m.packHistory ?? []) && Array.isArray(m.scheduleHistory ?? []));
    for (const entry of m.packHistory ?? []) {
      check(record(entry) && int(entry.packNumber, 1, 1e8) && record(entry.taken));
      if (entry.version == null) {
        if (entry.completedAt != null) check(Number.isFinite(Date.parse(entry.completedAt)));
        if (entry.foilTears != null) check(record(entry.foilTears));
        continue;
      }
      check(entry.version === 1);
      const a = entry.appearance;
      check(
        record(a) &&
          int(a.count, 1, 20) &&
          int(a.skinId, 0, 10000) &&
          typeof a.name === 'string' &&
          a.name.length <= 512,
      );
      check(
        int(entry.packNumber, 1, 1e8) &&
          Number.isFinite(Date.parse(entry.completedAt)) &&
          record(entry.taken) &&
          record(entry.foilTears),
      );
      if (entry.slotIds)
        check(
          Array.isArray(entry.slotIds) &&
            entry.slotIds.length === 20 &&
            new Set(entry.slotIds).size === 20 &&
            entry.slotIds.every((n) => int(n, 0, 49)),
        );
      for (let i = 0; i < a.count; i++) check(Number.isFinite(Date.parse(entry.taken[i])));
      for (const k of ['foil', 'shape', 'plastic', 'color', 'customTint', 'layout'])
        if (a[k] != null) check(/^[a-zA-Z0-9#-]{1,48}$/.test(String(a[k])));
    }
    if (m.schedule) schedule(m.schedule);
    for (const entry of m.scheduleHistory ?? []) {
      check(date(entry.from));
      schedule(entry.snapshot);
    }
    for (const log of Object.values(m.doseLogs ?? {})) {
      check(record(log) && Array.isArray(log.pills ?? log.pillIndexes ?? []));
      if (log.plannedTime) check(clock(log.plannedTime));
      if (log.plannedQuantity != null) check(int(log.plannedQuantity, 1, 6));
      for (const item of log.pills ?? []) {
        check(record(item) && int(item.index, 0, 49));
        if (item.packNumber != null) check(int(item.packNumber, 1, 1e8));
      }
    }
  }
  check(
    state.events.every((e) => record(e) && typeof e.time === 'string' && Number.isFinite(Date.parse(e.time))),
  );
  check(
    record(state.accessibility ?? {}) &&
      Object.values(state.accessibility ?? {}).every((v) => typeof v === 'boolean'),
  );
  return state;
}
async function key(password, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function encryptBackup(password, state) {
  check(password.length >= 12);
  const format = 'blistr-encrypted-backup-v2',
    iterations = versions[format];
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(
    JSON.stringify({ exportedAt: new Date().toISOString(), state: validate(state) }),
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await key(password, salt, iterations),
    data,
  );
  return {
    format,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  };
}
export function checkHeader(b) {
  check(
    record(b) &&
      Object.hasOwn(versions, b.format) &&
      b.kdf === 'PBKDF2-SHA256' &&
      b.iterations === versions[b.format],
  );
  check(
    typeof b.ciphertext === 'string' &&
      b.ciphertext.length <= 12 * 1024 * 1024 &&
      b.salt?.length === 24 &&
      b.iv?.length === 16,
  );
  check(decode(b.salt).length === 16 && decode(b.iv).length === 12);
}
export async function decryptBackup(password, b) {
  checkHeader(b);
  const buf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(b.iv) },
    await key(password, decode(b.salt), b.iterations),
    decode(b.ciphertext),
  );
  const parsed = JSON.parse(new TextDecoder().decode(buf), (k, v) => {
    check(!['__proto__', 'constructor', 'prototype'].includes(k));
    return v;
  });
  return validate(parsed.state, true);
}
