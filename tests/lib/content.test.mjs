import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { foldersOf, homeOf, listRoutes, readAll } from '../../lib/content.mjs';
import { fileLinkOf } from '../../lib/links.mjs';
import { menuOf, readSections } from '../../lib/views.mjs';

const language = { locale: 'en', messages: { 'lists.stats.title': 'Stats' } };

function blog(files) {
  const dir = mkdtempSync(join(tmpdir(), 'folders-'));

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }

  return dir;
}

const post = (title) => `---\ntitle: ${title}\ndate: 2024-06-01\n---\n\nHi\n`;

test("the folders of posts/ are the menu's entries, by their number, then their name", () => {
  const dir = blog({
    'posts/Zebras/2024-06-01-z/index.md': post('Z'),
    'posts/02 - Races/2024-06-01-r/index.md': post('R'),
    'posts/01 - Adventures/2024-06-01-a/index.md': post('A'),
    'posts/03 - About me/index.md': '---\ntitle: Me\n---\n\nMe\n',
    'posts/.hidden/2024-06-01-h/index.md': post('H'),
  });

  assert.deepEqual(
    foldersOf(dir).map(({ id, label, page }) => [id, label, page]),
    [
      ['adventures', 'Adventures', false],
      ['races', 'Races', false],
      ['about-me', 'About me', true],
      ['zebras', 'Zebras', false],
    ],
  );
  assert.deepEqual(
    readAll(dir, 'posts').map(({ id, section }) => [id, section]),
    [
      ['2024-06-01-a', 'adventures'],
      ['2024-06-01-r', 'races'],
      ['2024-06-01-z', 'zebras'],
    ],
  );
  assert.deepEqual(
    readAll(dir, 'pages').map(({ id, section }) => [id, section]),
    [['about-me', 'about-me']],
  );
});

test('two posts of one id, or two folders of one address, are a mistake', () => {
  assert.throws(
    () =>
      readAll(
        blog({
          'posts/01 - A/2024-06-01-x/index.md': post('X'),
          'posts/02 - B/2024-06-01-x/index.md': post('X'),
        }),
        'posts',
      ),
    /has the id 2024-06-01-x too/,
  );
  assert.throws(
    () =>
      foldersOf(
        blog({
          'posts/01 - Races/a/index.md': post('A'),
          'posts/02 - races/b/index.md': post('B'),
        }),
      ),
    /is at \/races too/,
  );
});

test("a folder without view.yaml is core's posts/view.yaml's; with one, its own over it", () => {
  const dir = blog({
    'posts/01 - Adventures/2024-06-01-a/index.md': post('A'),
    'posts/02 - Races/2024-06-01-r/index.md': post('R'),
    'posts/02 - Races/view.yaml':
      'lists:\n  year-by-year:\n    width: full\n    as: table\n    columns: [title]\n  stats:\n    as: bar-graph\n    group: year\n    graphs: [distance]\n',
    'posts/03 - Hikes/2024-06-01-h/index.md': post('H'),
    'posts/03 - Hikes/view.yaml':
      'lists:\n  map:\n    title: On the map\n    as: table\n    columns: [title]\n',
  });
  const [adventures, races, hikes] = readSections(dir);

  assert.deepEqual(
    adventures.lists.map((list) => list.name),
    ['all'],
  );
  assert.deepEqual(
    races.lists.map((list) => list.name),
    ['year-by-year', 'stats'],
  );
  assert.equal(races.lists[0].width, 'full');
  // Its post: is index's, its lists: its own
  assert.deepEqual(
    hikes.lists.map((list) => [list.name, list.title]),
    [['map', 'On the map']],
  );
  assert.ok(hikes.post.map, "index's map:");
});

test("a folder's view is over index: what it doesn't say, commented out or not there, is the default", () => {
  const sections = (view) =>
    readSections(
      blog({
        'posts/A/2024-06-01-a/index.md': post('A'),
        'posts/A/view.yaml': view,
      }),
    );
  const [index] = sections('# lists:\n#   all:\n#     as: list\n');

  assert.deepEqual(
    index.lists.map((list) => list.name),
    ['all'],
    "all commented out: index's",
  );
  assert.ok(index.post.gallery, "index's post");

  const [own] = sections('lists:\n  big:\n    as: table\n');

  assert.deepEqual(
    own.lists.map((list) => list.name),
    ['big'],
    'its lists: in place of index',
  );
  assert.ok(own.post.gallery, "and index's post");
  assert.throws(() => sections('links: {}\n'), /has unknown links/);
});

test('the menu: a folder with one list its link, with more a heading over a link each; the home /', () => {
  const dir = blog({
    'posts/01 - Adventures/2024-06-01-a/index.md': post('A'),
    'posts/02 - Races/2024-06-01-r/index.md': post('R'),
    'posts/02 - Races/view.yaml':
      'lists:\n  year-by-year:\n    width: full\n    as: table\n    columns: [title]\n  stats:\n    as: bar-graph\n    group: year\n    graphs: [distance]\n',
    'posts/03 - About me/index.md': '---\ntitle: Me\n---\n',
  });
  const sections = readSections(dir);

  assert.deepEqual(menuOf(sections, 'adventures', language), [
    { label: 'Adventures', route: 'index', models: [] },
    {
      label: 'Races',
      items: [
        { label: 'Year by year', route: 'section', models: ['races'] },
        { label: 'Stats', route: 'item', models: ['races', 'stats'] },
      ],
    },
    { label: 'About me', route: 'section', models: ['about-me'] },
  ]);
  assert.deepEqual(listRoutes(dir, {}, sections), [
    'index',
    'races',
    'races/stats',
    'about-me',
    'adventures/2024-06-01-a',
    'races/2024-06-01-r',
    '404',
  ]);

  // home: in site/index.yaml
  assert.equal(homeOf({ home: 'races' }, sections), 'races');
  assert.ok(
    listRoutes(dir, { home: 'races' }, sections).includes('adventures'),
  );
  assert.throws(() => homeOf({ home: 'hikes' }, sections), /home: hikes/);
});

test("a link to a post's or a page's file is its address", () => {
  const from = '/blog/posts/01 - Adventures/2024-06-01-a/index.md';
  const page = '/blog/posts/03 - About me/index.md';

  assert.equal(
    fileLinkOf('../2024-06-02-b/index.md', from),
    'adventures/2024-06-02-b',
  );
  assert.equal(
    fileLinkOf('../../02%20-%20Races/2024-06-01-r/index.md#the-end', from),
    'races/2024-06-01-r#the-end',
  );
  assert.equal(
    fileLinkOf('../../03%20-%20About%20me/index.md', from),
    'about-me',
  );
  assert.equal(
    fileLinkOf('../01%20-%20Adventures/2024-06-01-a/index.md', page),
    'adventures/2024-06-01-a',
  );
  assert.equal(fileLinkOf('https://example.com/index.md', from), undefined);
  assert.equal(fileLinkOf('./gallery/x.jpg', from), undefined);
});
