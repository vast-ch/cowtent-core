import { test } from 'node:test';
import assert from 'node:assert/strict';

import { limitsOf, rangeNames, rangeOf } from '../../lib/limits.mjs';

test('at most five limits, the emptiest ranges merged', () => {
  const limits = limitsOf([3, 8, 12, 18, 25, 42, 60, 85, 110, 160]);

  assert.ok(limits.length <= 5, String(limits));
  assert.deepEqual(
    limitsOf([42, 100]),
    [50, 150],
    'each the round number just above a value',
  );
});

test('a value is in the range of its limit, the top one open', () => {
  const limits = [10, 20, 50, 100];

  assert.deepEqual(rangeOf(limits, 15), { limit: 20, over: false });
  assert.deepEqual(rangeOf(limits, 75), { limit: 50, over: true });
  assert.deepEqual(rangeOf(limits, 120), { limit: 50, over: true });
  assert.deepEqual(
    rangeOf(limits, 50),
    { limit: 50, over: true },
    'on the limit: the open range, not one of its own up to the last',
  );
});

test('the ranges are named in order, the open one last', () => {
  assert.deepEqual(rangeNames([10, 20, 50], '{a} km'), [
    '< 10 km',
    '< 20 km',
    '> 20 km',
  ]);
});
