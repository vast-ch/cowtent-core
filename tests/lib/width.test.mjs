import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readWidth, WIDTHS } from '../../lib/width.mjs';

test("a page's width is a size of Frontile's scale, or full", () => {
  assert.deepEqual(WIDTHS, ['xs', 'sm', 'md', 'lg', 'xl', 'full']);
  assert.equal(readWidth({}, 'a.md'), undefined);
  assert.equal(readWidth({ width: 'full' }, 'a.md'), 'full');
  assert.equal(readWidth({ width: 'lg' }, 'a.md'), 'lg');
  assert.throws(
    () => readWidth({ width: 'wide' }, 'pages/a/index.md'),
    /pages\/a\/index.md: width must be one of xs, sm, md, lg, xl, full, got "wide"/,
  );
});
