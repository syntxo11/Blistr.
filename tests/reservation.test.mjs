import test from 'node:test';
import assert from 'node:assert/strict';
import { read, reserve, redeem, save, advancePulse, normalize, all } from '../src/engine/vault.js';

test('partial openings survive navigation, reload and opening another series', () => {
  let raw;
  globalThis.localStorage = { getItem: () => raw, setItem: (_, value) => (raw = value) };
  const draws = [0, 1, 2, 3].map((i) => reserve(read(), i));
  assert.equal(read().owned.length, 4);
  for (const i of [3, 0, 2, 1]) {
    const v = read(),
      entry = reserve(v, i);
    assert.deepEqual(entry, draws[i]);
    assert.equal(redeem(v, i, entry.id, 'other'), null);
    let next,
      awarded = entry.id;
    if (i === 2) {
      next = v;
      for (let n = 0; n < 4; n++) {
        assert.equal(redeem(next, 2, next.pending[2].id, entry.token), null);
        const step = advancePulse(next, entry.token, n);
        next = step.next;
        awarded = step.entry.id;
      }
    } else next = redeem(v, i, entry.id, entry.token);
    assert.ok(next.owned.includes(awarded));
    assert.equal(next.owned.length, v.owned.length + 1);
    assert.equal(next.pending[i], null);
    save(next);
    assert.equal(redeem(read(), i, entry.id, entry.token), null);
  }
  assert.ok(reserve(read(), 0));
  raw = null;
  globalThis.localStorage.setItem = () => {
    throw Error('quota');
  };
  assert.equal(reserve(read(), 0), null);
});
test('a started series is exclusive until its stored draw is redeemed', () => {
  let raw;
  globalThis.localStorage = { getItem: () => raw, setItem: (_, s) => (raw = s) };
  const legacy = reserve(read(), 1);
  const first = reserve(read(), 0, true);
  const restored = read();
  assert.equal(restored.opening, 0);
  assert.deepEqual(reserve(restored, 0, true), first);
  assert.equal(reserve(restored, 1, true), null);
  assert.equal(redeem(restored, 1, legacy.id, legacy.token), null);
  assert.equal(restored.owned.length, 4);
  save(redeem(restored, 0, first.id, first.token));
  assert.equal(read().opening, null);
  assert.equal(read().owned.length, 5);
  assert.deepEqual(reserve(read(), 1, true), legacy);
});

test('a damaged collection is never silently replaced or spent', () => {
  let writes = 0;
  globalThis.localStorage = { getItem: () => '{broken', setItem: () => writes++ };
  const v = read();
  assert.equal(v.unreadable, true);
  assert.equal(reserve(v, 2, true), null);
  assert.equal(save(v), false);
  assert.equal(writes, 0);
});

test('1000 ordinary openings, even with no balance, produce one collection of unique skins', () => {
  let v = normalize({ tickets: [0, 0, 0, 0], shared: true });
  for (let n = 0; n < 1000; n++) {
    const i = n % 4,
      entry = reserve(v, i, false, () => true);
    assert.ok(entry);
    if (i === 2) {
      for (let t = 0; t < 4; t++) {
        v = advancePulse(v, entry.token, t).next;
        assert.equal(v.pending[i]?.taps ?? 0, (t + 1) % 4);
      }
    } else v = redeem(v, i, entry.id, entry.token);
    assert.equal(v.pending[i], null);
    assert.deepEqual(v.tickets, [0, 0, 0, 0]);
  }
  assert.deepEqual(new Set(v.owned), new Set(all));
  assert.equal(v.owned.length, all.length);
});
