import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderPage } from '../../lib/markdown.mjs';

const render = (markdown) =>
  renderPage(markdown, {
    resolveAsset: (url) => url,
    link: (path) => `/blog/${path}`,
    language: { t: (key) => key },
    readAsset: () => '',
    absolute: (url) => url,
  });

test('links to posts and pages written as files are their URLs', async () => {
  const html = await render(
    [
      '[a](../2020-05-01-first-munro/index.md)',
      '[b](../../posts/2020-05-01-first-munro/index.md#the-top)',
      '[c](../../pages/about-me/index.md)',
    ].join(' '),
  );

  assert.match(html, /href="\/blog\/adventure\/2020-05-01-first-munro"/);
  assert.match(
    html,
    /href="\/blog\/adventure\/2020-05-01-first-munro#the-top"/,
  );
  assert.match(html, /href="\/blog\/page\/about-me"/);
});

test('with show-source, each block knows its line of the Markdown', async () => {
  const markdown =
    '---\ntitle: A trip\n---\n\nA paragraph\n\n## A heading\n\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n';
  const options = {
    resolveAsset: (url) => url,
    link: (path) => path,
    language: { t: (key) => key },
    readAsset: () => '',
  };
  const html = await renderPage(markdown, { ...options, sourceLines: true });

  assert.match(html, /<p data-source-line="5">A paragraph/);
  assert.match(html, /<h2 id="a-heading" data-source-line="7">/);
  assert.match(html, /<ul data-source-line="9">/);
  assert.match(html, /<table data-source-line="12">/);
  assert.match(html, /<li>a<\/li>/, 'only the blocks, not what is in them');
  assert.doesNotMatch(
    await renderPage(markdown, options),
    /data-source-line/,
    'without it, nothing',
  );
});
