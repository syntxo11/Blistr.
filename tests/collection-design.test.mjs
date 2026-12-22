import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDesign, defaults, parseDesign, designFile, contrast } from '../src/engine/collection-design.js';
test('Studio can only change appearance through a versioned layout', () => {
  const edit = cleanDesign({
    signal: '#b2fa70',
    packSize: 125,
    showArrows: false,
    owned: [1, 2],
    medication: 'X',
    tickets: [1],
  });
  const raw = JSON.stringify(designFile(edit));
  assert.equal(raw.includes('owned'), false);
  assert.deepEqual(parseDesign(raw), edit);
  assert.deepEqual(parseDesign(JSON.stringify(designFile(defaults))), defaults);
  for (const values of [{ tickets: [1] }, { signal: 'url(file)' }, { columns: 0 }, { showSides: 0 }]) {
    assert.throws(() => parseDesign(JSON.stringify({ version: 1, values })));
  }
  assert.notEqual(contrast('#ffffff'), contrast('#101111'));
});
