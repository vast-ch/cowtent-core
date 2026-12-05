import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderPage } from '../../lib/markdown.mjs';

const language = { t: (key) => key };
const options = { resolveAsset: (url) => url, link: (id) => id, language };
const table = '| A | B |\n|---|---|\n| 1 | ✅ |\n';

test('a comment above a table makes it sort, filter or both', async () => {
  assert.match(
    await renderPage(`<!-- sort filter -->\n${table}`, options),
    /<table data-sort="" data-filter="">/,
  );
  assert.match(
    await renderPage(`<!-- Filter -->\n${table}`, options),
    /<table data-filter="">/,
  );
  assert.match(
    await renderPage(`<!-- sort -->\n\n${table}`, options),
    /<table data-sort="">/,
    'an empty line between them is fine',
  );
  assert.doesNotMatch(
    await renderPage(`<!-- sort -->\n${table}`, options),
    /<!--/,
    'the comment goes',
  );
});

test('any other table stays as it is', async () => {
  assert.match(await renderPage(table, options), /<table>/);
  const other = await renderPage(`<!-- a note -->\n${table}`, options);
  assert.match(other, /<table>/);
  assert.match(other, /<!-- a note -->/);
});
