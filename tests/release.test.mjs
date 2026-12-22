import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, encryptBackup, decryptBackup, checkHeader } from '../src/engine/backup.js';
import { series } from '../src/engine/series.js';
import { normalize, reserve, advancePulse, redeem } from '../src/engine/vault.js';
const snapshot = {
  medicines: [
    {
      id: 'sample1',
      name: 'Sample',
      count: 10,
      schedule: {
        days: [1, 3],
        enabled: true,
        start: '2026-03-08',
        quantity: 1,
        times: [{ hour: 8, minute: 0 }],
      },
    },
  ],
  events: [],
  accessibility: { haptics: true },
};
test('No credits needed on old profiles. Only committed draws grant a skin.', () => {
  let v = normalize({ shared: true, tickets: [0, 0, 0, 0] });
  for (const [i, s] of series.entries()) {
    const entry = reserve(v, i, false, () => true);
    assert.ok(entry);
    assert.ok(s.items.includes(entry.id));
    const size = v.owned.length;
    assert.equal(redeem(v, i, entry.id), null);
    if (i === 2) {
      for (let n = 0; n < 4; n++) v = advancePulse(v, entry.token, n).next;
    } else v = redeem(v, i, entry.id, entry.token);
    assert.equal(v.owned.length, size + 1);
    assert.deepEqual(v.tickets, [0, 0, 0, 0]);
    assert.equal(redeem(v, i, entry.id, entry.token), null);
  }
});
test('Existing balance and skins are preserved', () => {
  const v = normalize({ tickets: [0, 1, 2, 4], owned: [2, 4] });
  assert.deepEqual(v.tickets, [0, 1, 2, 4]);
  assert.deepEqual(normalize(v), v);
  assert.ok(v.owned.includes(4));
});
test('Encrypted backup roundtrip, confidentiality, wrong password, corrupted bytes and KDF bounds', async () => {
  const pw = 'temporary test value';
  const b = await encryptBackup(pw, snapshot);
  assert.ok(!JSON.stringify(b).includes('Sample'));
  assert.deepEqual(await decryptBackup(pw, b), snapshot);
  await assert.rejects(decryptBackup('incorrect', b));
  const ciphertext = (b.ciphertext[0] === 'A' ? 'B' : 'A') + b.ciphertext.slice(1);
  await assert.rejects(decryptBackup(pw, { ...b, ciphertext }));
  assert.throws(() => checkHeader({ ...b, iterations: 1000000000 }));
  assert.throws(() => checkHeader(snapshot));
});
test('Validation precedes replacement of data', () => {
  for (const bad of [
    { days: [8] },
    { times: [{ hour: 24, minute: 0 }] },
    { quantity: '2' },
    { start: '2026-02-30' },
  ]) {
    const s = structuredClone(snapshot);
    Object.assign(s.medicines[0].schedule, bad);
    assert.throws(() => validate(s));
  }
  assert.throws(() => validate({ ...snapshot, medicines: [...snapshot.medicines, ...snapshot.medicines] }));
});
test('Legacy encrypted v1 stays readable', async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12)),
    pw = 'demo-123';
  const enc = new TextEncoder(),
    b64 = (d) => Buffer.from(d).toString('base64');
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 250000, salt },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(JSON.stringify({ state: snapshot })),
  );
  assert.deepEqual(
    await decryptBackup(pw, {
      format: 'blistr-encrypted-backup-v1',
      kdf: 'PBKDF2-SHA256',
      iterations: 250000,
      salt: b64(salt),
      iv: b64(iv),
      ciphertext: b64(data),
    }),
    snapshot,
  );
});

test('legacy history, pack numbers and encrypted snapshot validation', () => {
  const state = structuredClone(snapshot),
    med = state.medicines[0];
  med.packHistory = [
    {
      packNumber: 1,
      completedAt: '2026-03-16T08:30:00Z',
      taken: { 0: '2026-03-16T08:00:00Z' },
      foilTears: {},
    },
  ];
  med.doseLogs = {
    slot: {
      plannedQuantity: 2,
      pills: [
        { packNumber: 1, index: 0 },
        { packNumber: 2, index: 0 },
      ],
    },
  };
  assert.equal(validate(state), state);
  med.doseLogs.slot.pills[1].packNumber = -2;
  assert.throws(() => validate(state));
  med.doseLogs.slot.pills[1].packNumber = 2;
  med.packHistory[0].version = 1;
  assert.throws(() => validate(state));
  med.packHistory[0].appearance = { count: 1, name: 'Sample', skinId: 20 };
  assert.equal(validate(state), state);
  med.packHistory[0].appearance.count = 2;
  assert.throws(() => validate(state));
});
