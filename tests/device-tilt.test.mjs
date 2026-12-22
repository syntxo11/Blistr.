import test from 'node:test';
import assert from 'node:assert/strict';
import { axes, angles, phoneTilt } from '../src/engine/device-tilt.js';

test('motion is relative to rest in portrait, upright and landscape', () => {
  assert.equal(axes({ beta: 10, gamma: null }), null);
  for (const beta of [-35, 0, 45, 87, 90]) {
    const base = axes({ beta, gamma: 0, alpha: 359.9 });
    const p = angles(base, axes({ beta, gamma: 0, alpha: 0 }));
    assert.ok(!p.x && !p.y, 'noise and wrap stay still');
    const next = axes({ beta: beta + 10, gamma: -13, alpha: 359.9 });
    const delta = angles(base, next);
    assert.ok(delta.x > 5 && delta.x < 10 && delta.y < -6 && delta.y > -12);
    const tilted = angles(base, next, -90);
    assert.ok(tilted.x < -5 && tilted.y < -5);
    const max = angles(base, axes({ beta: beta + 85, gamma: 60, alpha: 359.9 }));
    assert.ok(Math.abs(max.x) <= 14 && Math.abs(max.y) <= 16);
  }
});
function setup(result) {
  const env = Object.assign(new EventTarget(), {
    isSecureContext: true,
    screen: { orientation: { angle: 0 } },
    document: new EventTarget(),
  });
  let calls = 0,
    timer = null;
  env.setTimeout = (fn) => {
    timer = fn;
    return 1;
  };
  env.clearTimeout = () => {
    timer = null;
  };
  env.DeviceOrientationEvent = {
    requestPermission: async () => {
      calls++;
      return result;
    },
  };
  const send = (beta, gamma) =>
    env.dispatchEvent(Object.assign(new Event('deviceorientation'), { alpha: 25, beta, gamma }));
  const state = phoneTilt(env, false, () => {});
  const poses = [],
    view = {
      card: {},
      isVisible: true,
      targetLight: (x, y) => poses.push([x, y]),
      targetPose() {
        assert.fail('sensor moved geometry');
      },
    };
  const visible = (yes) => {
    env.document.hidden = !yes;
    env.document.dispatchEvent(new Event('visibilitychange'));
  };
  return { send, view, state, visible, poses, asked: () => calls, expire: () => timer?.() };
}
test('permission only on switch, drag and hidden pages take priority, recenter when changing views', async () => {
  const { send, view, state, visible, poses, asked } = setup('granted');
  state.attach(view);
  assert.equal(asked(), 0);
  send(40, 0);
  assert.equal(poses.length, 0);
  assert.ok(await state.set(true));
  assert.equal(asked(), 1);
  send(40, 0);
  send(50, 14);
  assert.deepEqual(poses[0], [0, 0]);
  assert.ok(poses[1][1] > 7);
  view.gesture = true;
  send(50, -10);
  assert.equal(poses.length, 2);
  view.gesture = false;
  send(40, 0);
  assert.deepEqual(poses[2], [0, 0]);
  visible(false);
  send(12, 21);
  assert.equal(poses.length, 3);
  visible(true);
  send(19, -4);
  assert.deepEqual(poses[3], [0, 0]);
  state.attach(null);
  const count = poses.length;
  send(34, 12);
  assert.equal(poses.length, count);
  state.attach(view);
  send(20, 25);
  assert.deepEqual(poses.at(-1), [0, 0]);
  await state.set(false);
  send(31, 2);
  assert.equal(poses.length, count + 2);
  assert.deepEqual(poses.at(-1), [0, 0]);
});
test('permission refused and absent sensors do not leave a listener running', async () => {
  for (const denied of [true, false]) {
    const { state, send, view, poses, expire } = setup(denied ? 'denied' : 'granted');
    state.attach(view);
    await state.set(true);
    send(null, null);
    expire();
    send(12, 0);
    assert.equal(state.status, denied ? 'denied' : 'unavailable');
    assert.equal(state.enabled, false);
    assert.equal(poses.length, 0);
  }
});
