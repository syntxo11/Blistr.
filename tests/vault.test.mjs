import { test } from 'node:test';
import assert from 'node:assert/strict';
import { all, normalize, art, starters, assignDefaults } from '../src/engine/vault.js';
import { series, skinTitle } from '../src/engine/series.js';
import { existsSync } from 'node:fs';
test('No duplicated catalog titles, image sources or retired draws', () => {
  assert.equal(new Set(all).size, 38);
  assert.equal(new Set(all.map(art)).size, all.length);
  assert.equal(new Set(all.map(skinTitle)).size, all.length);
  for (const id of all) assert.ok(existsSync('src/' + art(id)), art(id));
  for (const s of series) {
    const v = normalize({ owned: s.items, stars: [1, 1, 400] });
    assert.deepEqual(v.owned, [...new Set([...starters, ...s.items])]);
    assert.deepEqual(v.stars, [1]);
    assert.deepEqual(normalize(v), v);
  }
});
test('Migrate old foil without overwriting selected skins or doses', () => {
  const meds = [{ shape: 'round', taken: { 1: true } }, { shape: 'capsule', skinId: null }, { skinId: 0 }];
  assignDefaults(meds);
  assignDefaults(meds);
  assert.deepEqual(
    meds.map((m) => m.skinId),
    [20, 23, 0],
  );
  assert.deepEqual(meds[0].taken, { 1: true });
  assert.deepEqual(normalize({ owned: [0] }).owned, [20, 23, 30, 43, 0]);
});
test('Changing all active skins preserves empty pockets and tear patterns', async () => {
  globalThis.window = {};
  await import('../src/focus-pack.js');
  const m = {
    id: 'example',
    packNumber: 2,
    name: 'Example',
    shape: 'round',
    color: 'ivory',
    layout: '3',
    count: 12,
    taken: { 2: true, 7: true },
    foilTears: { 2: 1, 7: 2 },
  };
  const { packHTML, PackController } = window.BlistrPack;
  const original = packHTML(m);
  assert.equal((original.match(/aria-pressed="true"/g) || []).length, 2);
  const keys = new Set();
  for (const skinId of all) {
    const dressed = { ...m, skinId };
    assert.equal(packHTML(dressed), original);
    keys.add(PackController.prototype.key(dressed));
  }
  assert.equal(keys.size, all.length);
  assert.equal(typeof PackController.prototype.destroy, 'function');
});
test('migrate hidden IDs, favorites, archives, existing reservations and balances once', () => {
  const old = [5, 16, 36, 37, 38, 39],
    now = [4, 3, 23, 20, 27, 25];
  const meds = old.map((skinId) => ({ skinId, packHistory: [{ appearance: { skinId } }] }));
  assignDefaults(meds);
  assert.deepEqual(
    meds.map((x) => x.skinId),
    now,
  );
  assert.deepEqual(
    meds.map((x) => x.packHistory[0].appearance.skinId),
    now,
  );
  const oldData = {
    owned: old,
    stars: old.concat(4),
    tickets: [0, 1, 0, 2],
    shared: true,
    day: 19,
    month: 12,
  };
  const prior = normalize(oldData);
  assert.deepEqual(prior.stars, now);
  assert.ok(now.every((id) => prior.owned.includes(id) && all.includes(id)));
  assert.deepEqual(prior.tickets, oldData.tickets);
  assert.deepEqual(normalize(prior), prior);
  assert.equal(normalize({ pending: [{ id: 5, token: 'a' }] }).pending[0].id, 4);
});
