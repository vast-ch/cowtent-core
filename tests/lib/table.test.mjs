import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderTemplate } from '../../lib/markdown.mjs';

const language = { t: (key) => key };
const options = {
  resolveAsset: (url) => url,
  link: (id) => id,
  language,
  view: () => undefined,
};
const table = '| A | B |\n|---|---|\n| 1 | ✅ |\n';
const render = (markdown) => renderTemplate(markdown, options);

test('a comment above a table makes it a SmartTable that sorts, filters or both', async () => {
  const { template, views } = await render(`<!-- sort filter -->\n${table}`);

  assert.equal(template, '<ViewBlock @view={{view0}} />');
  assert.deepEqual(views, [
    {
      as: 'table',
      sort: true,
      filter: true,
      data: {
        headers: ['A', 'B'],
        rows: [{ parts: [['1'], ['✅']], text: ['1', '✅'] }],
      },
    },
  ]);

  const filter = (await render(`<!-- Filter -->\n${table}`)).views[0];

  assert.equal(filter.sort, false);
  assert.equal(filter.filter, true);
  assert.equal(
    (await render(`<!-- sort -->\n\n${table}`)).views[0].sort,
    true,
    'an empty line between them is fine',
  );
});

test('any other table stays as it is', async () => {
  assert.match((await render(table)).template, /<table>/);

  const other = await render(`<!-- a note -->\n${table}`);

  assert.match(other.template, /<table>/);
  assert.deepEqual(other.views, []);
});
