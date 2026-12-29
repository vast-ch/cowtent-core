import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CORE_PAGES, listRoutes, pagesOf } from '../../lib/content.mjs';

test("a blog has core's pages, its own of the same id in their place", () => {
  const blog = mkdtempSync(join(tmpdir(), 'pages-'));
  const own = join(blog, 'pages', 'index', 'index.md');
  const pathOf = (id) => pagesOf(blog).find((page) => page.id === id)?.path;

  mkdirSync(join(blog, 'posts'));
  assert.equal(pathOf('index'), join(CORE_PAGES, 'index', 'index.md'));
  assert.equal(pathOf('races-all'), join(CORE_PAGES, 'races-all', 'index.md'));

  mkdirSync(join(blog, 'pages', 'index'), { recursive: true });
  writeFileSync(own, '---\nwidth: full\n---\n\nHello\n');
  assert.equal(pathOf('index'), own);
  assert.ok(listRoutes(blog).includes('index'), 'the home is /');
  assert.ok(!listRoutes(blog).includes('page/index'), 'not /page/index');
  assert.ok(listRoutes(blog).includes('page/races-all'), "core's races page");
});
