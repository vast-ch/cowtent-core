import { test } from 'node:test';
import assert from 'node:assert/strict';

import { limitsOf, rangeOf, roundAbove } from '../../lib/limits.mjs';

test('a limit is the round number just above a value', () => {
  assert.equal(roundAbove(42), 50);
  assert.equal(roundAbove(100), 150);
  assert.equal(roundAbove(1.2), 1.5);
  assert.equal(roundAbove(2468), 3000);
});

test('at most five limits, the emptiest ranges merged', () => {
  const limits = limitsOf([3, 8, 12, 18, 25, 42, 60, 85, 110, 160]);

  assert.ok(limits.length <= 5, String(limits));
  assert.deepEqual(limitsOf([42, 100]), [50, 150]);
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
