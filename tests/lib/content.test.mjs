import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CORE_HOME, homeOf, listRoutes } from '../../lib/content.mjs';

test("the home is core's pages/index/index.md, else the blog's own", () => {
  const blog = mkdtempSync(join(tmpdir(), 'home-'));
  const own = join(blog, 'pages', 'index', 'index.md');

  mkdirSync(join(blog, 'posts'));
  assert.equal(homeOf(blog), CORE_HOME);

  mkdirSync(join(blog, 'pages', 'index'), { recursive: true });
  writeFileSync(own, '---\nwidth: full\n---\n\nHello\n');
  assert.equal(homeOf(blog), own);
  assert.ok(listRoutes(blog).includes('index'), 'the home is /');
  assert.ok(!listRoutes(blog).includes('page/index'), 'not /page/index');
});
