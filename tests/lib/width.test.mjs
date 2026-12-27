import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readWidth, WIDTHS } from '../../lib/width.mjs';

test("a page's width is a size of Tailwind's container scale, or full", () => {
  assert.deepEqual(WIDTHS, ['3xl', '4xl', '5xl', '6xl', '7xl', 'full']);
  assert.equal(readWidth({}, 'a.md'), undefined);
  assert.equal(readWidth({ width: 'full' }, 'a.md'), 'full');
  assert.equal(readWidth({ width: '5xl' }, 'a.md'), '5xl');
  assert.throws(
    () => readWidth({ width: 'wide' }, 'pages/a/index.md'),
    /pages\/a\/index.md: width must be one of 3xl, 4xl, 5xl, 6xl, 7xl, full, got "wide"/,
  );
});
