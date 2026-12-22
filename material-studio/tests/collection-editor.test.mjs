import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PRESETS } from '../src/collection/materials.js';
import { sanitizeStyle } from '../src/engine/materials.js';
import { art, all } from '../src/collection/vault.js';
import { orders, defaults, parseDesign, designFile } from '../src/collection/collection-design.js';
test('Every app skin opens by name, has a thumbnail and keeps its art in Studio', () => {
  assert.equal(all.length, 38);
  assert.equal(new Set(all.map((i) => PRESETS[i].name)).size, all.length);
  for (const id of all) {
    const skin = PRESETS[id];
    assert.equal(sanitizeStyle(skin).art, skin.art || '');
    assert.ok(existsSync('src/' + art(id)), art(id));
    if (skin.art)
      for (const suffix of ['', '-metal', '-sky', '-front'])
        assert.ok(existsSync('src/assets/art/' + skin.art + suffix + '.webp'));
  }
});
test('layout changes round-trip and invalid permutations are refused', () => {
  for (const [key, order] of Object.entries(orders)) {
    const changed = { ...defaults, [key]: [...order].reverse().join(''), showSides: false, pulse: '#aa0022' };
    assert.deepEqual(parseDesign(JSON.stringify(designFile(changed))), changed);
    assert.throws(() =>
      parseDesign(JSON.stringify({ version: 1, values: { [key]: '0'.repeat(order.length) } })),
    );
  }
});
