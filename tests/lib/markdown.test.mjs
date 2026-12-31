import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderTemplate } from '../../lib/markdown.mjs';

const renderPage = async (markdown, options) =>
  (await renderTemplate(markdown, options)).template;

// A post of the folder 01 - Adventures
const from = '/blog/posts/01 - Adventures/2024-06-01-a/index.md';

const render = (markdown) =>
  renderPage(markdown, {
    resolveAsset: (url) => url,
    link: (path) => `/blog/${path}`,
    language: { t: (key) => key },
    from,
  });

test('links to posts and pages written as files are LinkTos, a place on one its URL', async () => {
  const html = await render(
    [
      '[a](../2020-05-01-first-munro/index.md)',
      '[b](../../02%20-%20Races/2020-05-02-a-race/index.md#the-top)',
      '[c](../../03%20-%20About%20me/index.md)',
    ].join(' '),
  );

  assert.match(
    html,
    /<LinkTo @route="item" @models=\{\{array "adventures" "2020-05-01-first-munro"\}\}>a<\/LinkTo>/,
  );
  assert.match(html, /href="\/blog\/races\/2020-05-02-a-race#the-top"/);
  assert.match(
    html,
    /<LinkTo @route="section" @models=\{\{array "about-me"\}\}>c<\/LinkTo>/,
  );
});

test('with show-source, each block knows its line of the Markdown', async () => {
  const markdown =
    '---\ntitle: A trip\n---\n\nA paragraph\n\n## A heading\n\n- a\n- b\n\n| A | B |\n|---|---|\n| 1 | 2 |\n';
  const options = {
    resolveAsset: (url) => url,
    link: (path) => path,
    language: { t: (key) => key },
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

test('a link to an address of the blog is a LinkTo, its query too', async () => {
  const template = await render(
    'All [Munros](/?tags=munro), [about](/about), [a race](/races/x), [a file](/assets/a.gpx).',
  );

  assert.match(
    template,
    /<LinkTo @route="index" @query=\{\{hash tags="munro"\}\}>Munros<\/LinkTo>/,
  );
  assert.match(
    template,
    /<LinkTo @route="section" @models=\{\{array "about"\}\}>about<\/LinkTo>/,
  );
  assert.match(
    template,
    /<LinkTo @route="item" @models=\{\{array "races" "x"\}\}>a race<\/LinkTo>/,
  );
  assert.match(template, /<a href="\/assets\/a\.gpx">a file<\/a>/);
});

test("a value's links: inside the blog with their route, others a plain link", async () => {
  const { inline } = await import('../../lib/inline.mjs');

  assert.deepEqual(
    inline('See *it* [here](../x/index.md), [there](https://e.com)', from),
    [
      'See ',
      { tag: 'em', children: ['it'] },
      ' ',
      {
        tag: 'a',
        href: '/adventures/x',
        link: { route: 'item', models: ['adventures', 'x'] },
        children: ['here'],
      },
      ', ',
      { tag: 'a', href: 'https://e.com', children: ['there'] },
    ],
  );
});
