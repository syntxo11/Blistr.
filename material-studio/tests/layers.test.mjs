import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  sanitizeStyle,
  visibleStyle,
  packed,
  stack,
  tiers,
  firstTier,
} from '../src/engine/materials.js';
test('All combinations of layer removal survive saving and retain source material', () => {
  for (let i = 0; i < 32; i++) {
    const removed = stack.filter((_, j) => i & (1 << j));
    const style = sanitizeStyle({ ...PRESETS[12], removed });
    const result = visibleStyle(sanitizeStyle(JSON.parse(JSON.stringify(style))));
    for (const id of stack) {
      if (id === 'art') assert.equal(result.art, removed.includes(id) ? '' : 'surge');
      else assert.equal(packed(result[id])[14] < 0, removed.includes(id));
    }
    assert.equal(style.art, 'surge');
  }
});
test('Solo previews exclude other planes and respect visibility', () => {
  const s = sanitizeStyle({ ...PRESETS[13], hidden: ['front', 'art', 'test'], removed: ['front'] });
  assert.deepEqual(s.hidden, ['art']);
  const r = visibleStyle(s, 'rear');
  assert.equal(r.art, '');
  assert.equal(r.rear.disabled, undefined);
  assert.ok(r.front.disabled && r.field.disabled && r.rim.disabled);
});
test('Tiers use different optical models. Exposure bounded on import', () => {
  assert.equal(
    new Set(PRESETS.slice(firstTier, firstTier + tiers.length).map((p) => p.field.kind)).size,
    tiers.length,
  );
  assert.equal(sanitizeStyle({ optics: { exposure: 9 } }).optics.exposure, 1.1);
  assert.equal(sanitizeStyle({}).optics.exposure, 1);
});
