import test from 'node:test';
import assert from 'node:assert/strict';
import { frontDose, groupDoses } from '../src/engine/doses.js';
const rows = [
  { medId: 'A', due: 480, status: 'taken' },
  { medId: 'B', due: 630, status: 'taken' },
  { medId: 'A', due: 1080, status: 'unconfirmed' },
  { medId: 'A', due: 1260, status: 'upcoming' },
];
test('group adjacent drugs only, without modifying time order', () => {
  const result = groupDoses(rows);
  assert.deepEqual(
    result.map((g) => g.length),
    [1, 1, 2],
  );
  assert.deepEqual(result.flat(), rows);
  assert.deepEqual(groupDoses([]), []);
});
test('nearest planned dose and continuation are predictable', () => {
  assert.equal(frontDose(rows, 1135), rows[2]);
  assert.equal(frontDose(rows, 1170), rows[2]);
  assert.equal(frontDose(rows, 1240), rows[3]);
  const partial = { ...rows[2], partial: true };
  assert.equal(frontDose([partial, rows[3]], 1240), partial);
  assert.equal(frontDose([...rows.slice(0, 2), rows[3]], 1135), rows[3]);
});
test('unscheduled events do not obscure the plan or affect completion', () => {
  const extra = { extra: true, status: 'taken' };
  assert.equal(frontDose([rows[0], extra], 1000), rows[0]);
  assert.equal(frontDose([extra], 1000), extra);
  assert.equal(frontDose([], 1000), undefined);
});
