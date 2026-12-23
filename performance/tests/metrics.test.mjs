import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trajectory, percentile, summarize } from '../metrics.js';

test('Neutral endpoints and full tilt in both directions', () => {
  for (const t of [0, 1]) for (const x of trajectory(t)) assert.ok(Math.abs(x) < 1e-8);
  assert.equal(trajectory(0.125)[0], 22);
  assert.equal(trajectory(0.375)[0], -22);
  assert.equal(trajectory(0.25)[1], 25);
  assert.equal(trajectory(0.75)[1], -25);
});
test('60 Hz with slower updates to the material', () => {
  const r = summarize(Array(300).fill(1000 / 60), [1, 2], 150);
  assert.ok(Math.abs(r.fps - 60) < 1e-6);
  assert.ok(Math.abs(r.opticalFps - 30) < 1e-6);
  assert.equal(r.missedAt60, 0);
  assert.equal(r.gpuP50, null);
});
test('Keeps a stall even at the last frame', () => {
  const r = summarize([16.67, 16.67, 50], [1, 1, 7], 3, [2, 3, 7]);
  assert.equal(r.p95Ms, 50);
  assert.equal(r.missedAt60, 2);
  assert.equal(r.gpuP50, 3);
  assert.equal(r.jsP95, 7);
  assert.equal(r.over33ms, 1);
});
test('No manufactured 60 FPS ceiling or missed refresh on ProMotion', () => {
  const r = summarize(Array(600).fill(1000 / 120), [1], 600);
  assert.ok(Math.abs(r.fps - 120) < 1e-6);
  assert.equal(r.missedAt60, 0);
});
test('Reject empty samples and avoid mutating the recorded intervals', () => {
  assert.throws(() => summarize([], [], 0));
  const a = [20, 15, 12];
  assert.equal(percentile(a, 0.5), 15);
  assert.deepEqual(a, [20, 15, 12]);
});
