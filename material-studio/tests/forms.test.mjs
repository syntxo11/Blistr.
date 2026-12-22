import { test } from 'node:test';
import assert from 'node:assert/strict';
import { families, forms, colorNames, selection, fromPrevious } from '../src/engine/pill-set.js';
globalThis.window = {};
await import('../src/vendor/focus-pack.js');
const pack = window.BlistrPack;
const { BlisterScene } = await import('../src/engine/blister.js');
test('Each original family contains one base model and three distinct alternatives', () => {
  assert.deepEqual(
    families.map((f) => f.seat),
    pack.shapes.map((s) => s.id),
  );
  assert.deepEqual(
    forms.filter((f) => !f.variant).map((f) => f.id),
    pack.shapes.map((s) => s.id),
  );
  assert.equal(forms.length, 16);
  assert.equal(new Set(forms.map((f) => f.id)).size, 16);
  for (const [index, family] of families.entries()) {
    const row = forms.filter((f) => f.family === index);
    assert.deepEqual(
      row.map((f) => f.variant),
      [0, 1, 2, 3],
    );
    assert.equal(new Set(row.map((f) => f.profile)).size, 4);
    assert.equal(row[0].seat, family.seat);
    for (const f of row) assert(Object.hasOwn(colorNames, f.tint));
  }
  assert.deepEqual(
    forms.filter((f) => f.profile === 'original').map((f) => f.id),
    ['round', 'oblong', 'capsule'],
  );
  assert.equal(forms.find((f) => f.id === 'pearl').seat, 'round');
});
test('Silhouettes fit their own mould in both orientations', () => {
  for (const f of forms) {
    const w = { round: 0.94, oblong: 0.68, capsule: 0.65, softgel: 0.68 }[f.seat];
    assert(f.width < w && f.length < w / f.aspect);
    for (const [a, b] of [
      [320, 220],
      [390, 340],
      [580, 780],
    ]) {
      const size = pack.fitSize({ shape: f.seat, count: 12, layout: 3 }, a, b);
      const unit = f.seat === 'round' ? size.unit : size.long;
      assert(unit * f.width > 0 && unit * f.length > 0);
    }
  }
});
test('Colour changes are per model and survive a preferences round trip', () => {
  assert.deepEqual(
    Object.keys(colorNames),
    pack.colors.map((c) => c.id),
  );
  const state = selection();
  assert(!state.detailed);
  state.colors[0] = 'blue';
  state.colors[15] = 'coral';
  state.model = 15;
  assert.equal(forms[selection().model].id, 'softgel');
  assert.equal(forms[selection({ id: 'pearl', model: 2 }).model].id, 'pearl');
  assert.deepEqual(selection(JSON.parse(JSON.stringify(state))), state);
  assert.equal(state.colors[1], 'ivory');
  assert.deepEqual(selection({ colors: ['bad'], model: 16, detailed: 'true' }), selection());
});
test('Previous three-column preferences select the correct base and never invent a new tint', () => {
  for (let model = 0; model < 12; model++) {
    const result = fromPrevious({ model, colors: ['sage', 'blue', 'ivory', 'coral'], tear: 2, depth: 122 });
    assert.equal(result.model, 4 * Math.floor(model / 3));
    assert.equal(result.depth, 122);
    assert.equal(result.tear, 2);
    assert.equal(result.colors[3], 'sage');
    assert.equal(result.colors[12], 'coral');
    assert.equal(result.colors[13], 'honey');
  }
  assert.deepEqual(fromPrevious({ model: -2 }), selection());
});
test('Sample swaps preserve the renderer, pressure state, count and pose', () => {
  const med = { shape: 'round', taken: { 1: true }, count: 12, layout: 3 };
  const style = { setProperty() {} },
    engine = {},
    pose = { x: 7, y: -9 };
  const controller = { key: pack.PackController.prototype.key, lift: { style }, resize() {}, pockets: [] };
  const scene = { med, controller, card: { style }, engine, pose, onPack() {} };
  for (const f of [...forms, forms[0]]) {
    BlisterScene.prototype.setSampleShape.call(scene, f.seat);
    assert.equal(scene.engine, engine);
    assert.equal(scene.med.shape, f.seat);
    assert.equal(scene.pose, pose);
    assert.deepEqual(med.taken, { 1: true });
    assert.equal(med.count, 12);
  }
});
