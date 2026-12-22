import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(process.env.TEST_CONTROLLER || 'src/focus-pack.js', 'utf8');
function rig(hz = 60, reduced = false) {
  let time = 1000,
    raf = null,
    taps = 0,
    swipes = 0;
  const handlers = {},
    stage = { addEventListener: (name, f) => (handlers[name] = f) };
  vm.runInNewContext(source, {
    window: stage,
    document: { hidden: false },
    AbortController,
    performance: { now: () => time },
    requestAnimationFrame: (f) => {
      raf = f;
      return 1;
    },
    cancelAnimationFrame: () => (raf = null),
  });
  const ctrl = new stage.BlistrPack.PackController(stage, {
    canSwipe: () => true,
    onSwipe: () => swipes++,
    onToggle: () => taps++,
    reduceMotion: () => reduced,
  });
  const card = { classList: { add() {}, remove() {} } },
    button = {
      dataset: { pill: '0' },
      closest: (q) => (q === '[data-pill]' ? button : card),
      isConnected: true,
    };
  Object.assign(ctrl, {
    med: { id: 1, packNumber: 1 },
    card,
    pockets: [button],
    size: { w: 320, h: 460 },
    paint() {},
  });
  const emit = (type, x = 0, y = 0) =>
    handlers[type]({ clientX: x, clientY: y, pointerId: 1, pointerType: 'touch', target: button });
  const step = () => {
    time += 1000 / hz;
    const f = raf;
    raf = null;
    f?.(time);
  };
  const rest = () => {
    let n = 0;
    while (raf && n++ < 100) step();
    assert.equal(raf, null);
  };
  return { ctrl, emit, step, rest, counts: () => [taps, swipes] };
}
test('phone light moves independently of manual pose, settles, and resets with the card', () => {
  for (const hz of [60, 120]) {
    const { ctrl, rest, emit, step } = rig(hz);
    ctrl.targetLight(9, -12);
    step();
    assert.ok(ctrl.opticalPose.x > 0 && ctrl.opticalPose.x < 9);
    rest();
    assert.equal(ctrl.opticalPose.y, -12);
    assert.equal(ctrl.pose.x, 0);
    assert.equal(ctrl.target.y, 0);
    emit('pointerdown');
    emit('pointermove', 44, 0);
    rest();
    assert.ok(ctrl.pose.y > 5);
    assert.equal(ctrl.opticalPose.y, ctrl.pose.y - 12);
    emit('pointerup', 44, 0);
    rest();
    assert.equal(ctrl.pose.y, 0);
    assert.equal(ctrl.opticalPose.y, -12);
    ctrl.reset(false);
    assert.equal(ctrl.opticalPose.y, 0);
    assert.equal(ctrl.sensorTarget.x, 0);
  }
});
test('short drag response and monotonic release', () => {
  const { ctrl, emit, step, rest, counts } = rig();
  emit('pointerdown');
  emit('pointermove', 60, 0);
  step();
  console.log('60px, width 320, target and first step', ctrl.target.y, ctrl.pose.y);
  if (!process.env.TEST_CONTROLLER) assert.ok(ctrl.pose.y > 8 && ctrl.target.y > 12);
  rest();
  emit('pointerup', 60, 0);
  for (let i = 0; i < 35; i++) {
    const y = ctrl.pose.y;
    step();
    assert.ok(ctrl.pose.y <= y && ctrl.pose.y >= 0);
  }
  rest();
  assert.equal(ctrl.pose.y, 0);
  assert.deepEqual(counts(), [0, 0]);
});
test('guard tap, turn, deliberate swipe and cancelled touch', () => {
  for (const [dx, dy, type, result] of [
    [2, 1, 'pointerup', [1, 0]],
    [5, 1, 'pointerup', [0, 0]],
    [82, 9, 'pointerup', [0, 0]],
    [122, 5, 'pointerup', [0, 1]],
    [0, 0, 'pointercancel', [0, 0]],
  ]) {
    const { emit, step, counts } = rig();
    emit('pointerdown');
    emit('pointermove', dx, dy);
    step();
    emit(type, dx, dy);
    assert.deepEqual(counts(), result);
  }
});
test('release at 60 and 120 Hz, grab mid-return, motion preference', () => {
  const values = [60, 120].map((hz) => {
    const { ctrl, emit, step, rest } = rig(hz);
    emit('pointerdown');
    emit('pointermove', 0, 60);
    rest();
    console.log('60px vertical, height 460', ctrl.pose.x);
    emit('pointerup', 0, 60);
    for (let i = 0; i < hz / 10; i++) step();
    const value = ctrl.pose.x;
    emit('pointerdown');
    step();
    assert.equal(ctrl.pose.x, value);
    return value;
  });
  assert.ok(Math.abs(values[0] - values[1]) < 0.001);
  const { ctrl, emit } = rig(60, true);
  emit('pointerdown');
  emit('pointermove', 20, 35);
  assert.equal(ctrl.pose.x, ctrl.target.x);
  emit('pointerup', 20, 35);
  assert.equal(ctrl.pose.x, 0);
});
test('a second touch near the end stop preserves the current angle', () => {
  const { ctrl, emit, rest } = rig();
  emit('pointerdown');
  emit('pointermove', 300, 0);
  rest();
  const y = ctrl.pose.y;
  assert.ok(y > 25 && y <= 26);
  emit('pointerup', 300, 0);
  emit('pointerdown');
  emit('pointermove', 0, 8);
  rest();
  assert.equal(ctrl.pose.y, y);
});
test('Touch response gains 10% on both axes with the same guard zone', () => {
  for (const [x, y, axis, want] of [
    [60, 0, 'y', ((56 * 71) / 320) * 1.1],
    [0, 60, 'x', ((-56 * 75) / 460) * 1.1],
    [4, 0, 'y', 0],
  ]) {
    const { ctrl, emit, rest } = rig();
    emit('pointerdown');
    emit('pointermove', x, y);
    rest();
    assert.ok(Math.abs(ctrl.pose[axis] - want) < 1e-8);
  }
});
