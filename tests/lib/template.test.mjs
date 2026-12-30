import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderTemplate } from '../../lib/markdown.mjs';

const render = async (markdown) =>
  (
    await renderTemplate(markdown, {
      resolveAsset: () => '__ASSET_0__',
      resolveImage: () => '__PHOTO_0__',
      link: (path) => `/${path}`,
      language: { t: (key) => key },
      view: () => undefined,
    })
  ).template;

test('{{ written in a post stays text', async () => {
  const template = await render(
    'Type `{{title}}` or {{ this }}.\n\n```\n{{x}}\n```\n',
  );

  assert.doesNotMatch(template, /(^|[^\\])\{\{/);
  assert.match(template, /\\\{\{title}}/);
});

test('comments are not in the template', async () => {
  assert.doesNotMatch(
    await render('A <!-- TODO: the story --> trip\n\n<!-- more -->\n'),
    /<!--|TODO/,
  );
});

test('a photo is its widths, a file its URL, from their imports', async () => {
  const template = await render(
    '![A ridge](./01.jpg)\n\n[The route](./route.gpx)\n',
  );

  assert.match(
    template,
    /<img src=\{\{img0\.src\}\} srcset=\{\{img0\.srcset\}\} sizes=\{\{img0\.sizes\}\} width=\{\{img0\.width\}\} height=\{\{img0\.height\}\} alt="A ridge"/,
  );
  assert.match(template, /<a href="\{\{asset0\}\}">The route<\/a>/);
});
