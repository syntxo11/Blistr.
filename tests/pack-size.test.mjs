import test from 'node:test';
import assert from 'node:assert/strict';
import { resizePack, usedCount, doseIndex, migratePacks } from '../src/engine/pack-size.js';
import { validate } from '../src/engine/backup.js';
const stamp = (i) => new Date(1760000000000 + 1000 * i).toISOString();
const pack = (count, keys) => ({
  id: 'm1',
  name: 'Test',
  packNumber: 2,
  count,
  layout: '2',
  packHistory: [],
  taken: Object.fromEntries(keys.map((i) => [i, stamp(i)])),
  foilTears: Object.fromEntries(keys.map((i) => [i, i % 4])),
});
test('Legacy packs of 21–50 retain their original dose keys and backup, including archived medication', () => {
  for (let count = 21; count <= 50; count++)
    for (let n = 0; n <= count; n++) {
      const med = pack(
        count,
        Array.from({ length: n }, (_, i) => count - i - 1),
      );
      const state = { medicines: [], archivedMedicines: [med], events: [] };
      const source = structuredClone(med);
      assert.throws(() => validate(state));
      assert.equal(migratePacks(validate(state, true)), true);
      assert.equal(med.count, 20);
      assert.equal(usedCount(med), n < 20 ? n : Math.max(0, 20 - (count - n)));
      assert.deepEqual(med.packHistory[0].taken, source.taken);
      assert.equal(med.packNumber, source.packNumber);
      assert.deepEqual(state.events, []);
      for (let i = 0; i < 20; i++) assert.equal(med.taken[i], source.taken[doseIndex(med, i)]);
      assert.equal(migratePacks(validate(state)), false);
    }
});
test('Resizing a partially used pack keeps undo history and foil intact', () => {
  const med = pack(50, [1, 7, 49]);
  migratePacks({ medicines: [med] });
  for (const n of [16, 8, 6, 12, 20, 10]) {
    assert.ok(resizePack(med, n));
    assert.equal(usedCount(med), 3);
    assert.equal(new Set(med.slotIds).size, 20);
    for (const [i, t] of Object.entries(med.taken)) {
      assert.ok(+i < n);
      assert.equal(t, stamp(doseIndex(med, +i)));
      assert.equal(med.foilTears[i], doseIndex(med, +i) % 4);
    }
  }
  for (const n of [0, 2, 21, 50, NaN]) assert.equal(resizePack(med, n), false);
});
test('Normal packs remain unchanged until edited, no collisions on expansion', () => {
  const med = pack(20, [0, 3, 7, 14, 18, 19]),
    original = structuredClone(med);
  assert.equal(migratePacks({ medicines: [med] }), false);
  assert.deepEqual(med, original);
  assert.ok(resizePack(med, 6));
  assert.equal(usedCount(med), 6);
  assert.ok(resizePack(med, 20));
  for (let i = 0; i < 20; i++) assert.equal(med.taken[i], original.taken[doseIndex(med, i)]);
});
