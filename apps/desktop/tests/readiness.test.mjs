import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessReadiness, blockerText, firstRunText, MIN_FREE_GB } from '../electron/readiness.mjs';

test('a healthy machine starts, and says the optional engines are absent', () => {
  const r = assessReadiness({ dataWritable: true, freeDiskGB: 42 });
  assert.equal(r.ok, true);
  assert.equal(r.blockers.length, 0);
  assert.deepEqual(r.optional.map((i) => i.id), ['maths', 'speech'], 'missing engines are reported, not hidden');
  assert.match(r.items.find((i) => i.id === 'disk').detail, /42\.0 GB free/);
});

test('a lesson folder that cannot be written is a blocker, and the text says nothing was changed', () => {
  const r = assessReadiness({ dataWritable: false, freeDiskGB: 20 });
  assert.equal(r.ok, false);
  assert.deepEqual(r.blockers.map((i) => i.id), ['data']);
  const text = blockerText(r);
  assert.match(text, /cannot save your classes/);
  assert.match(text, /Nothing has been changed or deleted/);
});

test('too little free space is a blocker, and the threshold is stated', () => {
  const r = assessReadiness({ dataWritable: true, freeDiskGB: MIN_FREE_GB / 2 });
  assert.equal(r.ok, false);
  assert.deepEqual(r.blockers.map((i) => i.id), ['disk']);
  assert.match(r.blockers[0].detail, /only 0\.5 GB free/);
});

test('a failed measurement never stops a teacher from opening the classroom', () => {
  const r = assessReadiness({ dataWritable: true, freeDiskGB: null });
  assert.equal(r.ok, true, 'an unmeasured disk must not block: the probe could simply not run');
  assert.equal(r.items.find((i) => i.id === 'disk').detail, 'not measured');
});

test('an absent maths engine is optional, and the detail says what still works', () => {
  const r = assessReadiness({ dataWritable: true, freeDiskGB: 10, mathsPython: false });
  assert.equal(r.ok, true);
  const maths = r.items.find((i) => i.id === 'maths');
  assert.equal(maths.ok, false);
  assert.match(maths.detail, /board, arithmetic and graphs still work/);
});

test('the first-run note names the folder, so a backup is possible before it is needed', () => {
  const text = firstRunText('C:\\Users\\teacher\\AppData\\Roaming\\V-Class');
  assert.match(text, /C:\\Users\\teacher\\AppData\\Roaming\\V-Class/);
  assert.match(text, /pen drive/);
  assert.match(text, /never sends it anywhere/);
});
