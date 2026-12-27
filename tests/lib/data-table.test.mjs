import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  factRowsOf,
  readSpec,
  readTemplate,
  readTemplates,
  renderTable,
  rowsOf,
  valuesOf,
} from '../../lib/data-table.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { renderPage } from '../../lib/markdown.mjs';
import { formatNumber, totalOf } from '../../lib/table-format.mjs';

const language = readLanguage('/nowhere', 'en');
const templates = readTemplates('/nowhere');
const races = templates.get('races');
const fail = (message) => {
  throw new Error(message);
};

const posts = [
  {
    id: 'sky',
    path: 'posts/sky/index.md',
    title: 'Sky',
    date: '2025-08-22T10:00:00.000Z',
    facts: { distance: 27, ascent: 3000, duration: '6:00:00' },
    race: {
      status: 'done',
      type: 'Sky race',
      price: 'CHF 150',
      winner: '3:30:00',
      position: 50,
      starters: 200,
    },
  },
  {
    id: 'ultra',
    path: 'posts/ultra/index.md',
    title: 'Ultra',
    date: '2024-06-07T10:00:00.000Z',
    facts: { distance: 50, ascent: 2500, duration: '10:00:00' },
    race: { status: 'done', type: 'Ultra', price: 'CHF 100' },
  },
  {
    id: 'plan',
    path: 'posts/plan/index.md',
    title: 'Plan',
    date: '2027-05-08T10:00:00.000Z',
    facts: { distance: 42, ascent: 1700 },
    race: { status: 'planned', type: 'Trail', interest: 4 },
  },
  {
    id: 'hike',
    path: 'posts/hike/index.md',
    title: 'A hike',
    date: '2024-01-01',
  },
];

test('a post has its values, read and worked out', () => {
  const values = valuesOf(races, posts[0]);

  assert.equal(values.date, '2025-08-22');
  assert.equal(values.year, 2025);
  assert.equal(values.status, 'done');
  assert.equal(values.time, 360);
  assert.equal(values.pace, 360 / 27);
  assert.equal(values.behind, 150);
  assert.equal(values.percentile, 25);
  assert.deepEqual(values.price, { amount: 150, currency: 'CHF' });
  assert.ok(Math.abs(values.gradient - 3000 / 270) < 1e-9);
  assert.equal(values.vertical, 3000 / 360);
  assert.equal(values.winner, 210);
  assert.equal(valuesOf(races, posts[2]).pace, undefined, 'no time, no pace');
});

test('a wrong value in the block says which and why', () => {
  const post = (race, facts) => ({
    id: 'x',
    path: 'x.md',
    title: 'X',
    race,
    facts,
  });

  assert.throws(
    () => valuesOf(races, post({ postion: 3 })),
    /race.postion is not a column of the races table/,
  );
  assert.throws(
    () => valuesOf(races, post({ status: 'maybe' })),
    /race.status must be one of planned, signed-up/,
  );
  assert.throws(
    () => valuesOf(races, post({ position: 'third' })),
    /race.position must be a plain number/,
  );
  assert.throws(
    () => valuesOf(races, post({ winner: '3h' })),
    /race.winner must be h:mm or h:mm:ss/,
  );
  assert.throws(
    () => valuesOf(races, post({ interest: 6 })),
    /race.interest must be 1, 2, 3, 4 or 5/,
  );
  assert.throws(
    () => valuesOf(races, post({ url: 'race.example.com' })),
    /race.url must be a URL/,
  );
  assert.throws(
    () => valuesOf(races, post({ price: 'cheap' })),
    /race.price must be an amount/,
  );
  assert.throws(() => valuesOf(races, post('done')), /race: must be a map/);
});

test('a view picks its rows and sorts them', () => {
  const ids = (settings) =>
    rowsOf(races, posts, settings).map((row) => row.post.id);

  assert.deepEqual(
    ids({}),
    ['sky', 'ultra', 'plan'],
    'only the posts with a race: block',
  );
  assert.deepEqual(ids(races.views.done), ['sky', 'ultra']);
  assert.deepEqual(ids(races.views.planned), ['plan']);
  assert.deepEqual(ids({ sort: 'date' }), ['ultra', 'sky', 'plan']);
  assert.deepEqual(ids({ where: { year: 2024 } }), ['ultra']);
  assert.deepEqual(
    ids({ where: { date: '2025-08' } }),
    ['sky'],
    'a date matches its month',
  );
  assert.deepEqual(
    ids({ where: { position: null } }),
    ['ultra', 'plan'],
    'null is no value',
  );
});

test('a table block is a table to sort and filter, with its totals', () => {
  const html = renderTable(
    readSpec('template: races\nview: done\ntabs: null', templates, fail),
    { posts, language, link: (id) => `/blog/${id}` },
  );

  assert.match(html, /^<table data-sort="" data-filter="" data-table="races">/);
  assert.match(
    html,
    /<td data-value="Sky"><a href="\/blog\/sky">Sky<\/a><\/td>/,
  );
  assert.match(
    html,
    /<th data-kind="number" data-format="number" data-unit="km" data-decimals="1" data-total="sum">Distance<\/th>/,
  );
  assert.match(html, /<td data-value="360"[^>]*>6:00:00<\/td>/);
  assert.match(html, /<td data-value="2025-08-22">22 Aug 2025<\/td>/);
  assert.match(html, /<tfoot><tr><td>Total<\/td>/);
  assert.match(
    html,
    /<td>77.0 km<\/td><td>5,500 m<\/td>/,
    'the totals of the rows',
  );
  assert.match(html, /<td>16:00:00<\/td>/, 'the time, summed');
});

test('a view with tabs: a tab a value of a column, which leaves the table', () => {
  const html = renderTable(
    readSpec('template: races\nview: done', templates, fail),
    { posts, language, link: String },
  );

  assert.match(
    html,
    /^<table data-sort="" data-filter="" data-table="races" data-tabs="\[&quot;2025&quot;,&quot;2024&quot;\]" data-tab-label="Year" data-tab-default="current">/,
    'the newest first, opening on this year',
  );
  assert.match(html, /<tr data-tab="2025"><td data-value="Sky">/);
  assert.match(html, /<tr data-tab="2024"><td data-value="Ultra">/);
  assert.doesNotMatch(html, />Year<\/th>/, 'no column of its own');

  const byStatus = renderTable(
    readSpec('template: races\ntabs: status', templates, fail),
    { posts, language, link: String },
  );

  assert.match(
    byStatus,
    /data-tabs="\[&quot;Done&quot;,&quot;Planned&quot;\]"/,
  );
  assert.throws(
    () => readSpec('template: races\ntab: 2025', templates, fail),
    /tab: is the tab it opens on, it needs tabs:/,
  );
});

test('a view grouped by a column has a row a value, with the totals', () => {
  const html = renderTable(
    readSpec('template: races\nview: years', templates, fail),
    { posts, language, link: String },
  );
  const rows = html.match(/<tbody>.*<\/tbody>/)[0].match(/<tr>.*?<\/tr>/g);

  assert.equal(rows.length, 2);
  assert.match(
    rows[0],
    /^<tr><td data-value="2025">2025<\/td><td data-value="1">1<\/td><td data-value="27"[^>]*>27.0 km<\/td>/,
  );
  assert.match(rows[1], /2024/);
  assert.match(
    html,
    /<th data-kind="number" data-format="number" data-unit="CHF" data-total="sum">Price<\/th>/,
    'the currency of every price',
  );
  assert.match(html, /<td>250 CHF<\/td><\/tr><\/tfoot>/);
});

test('a mistake in a table block says what it is', () => {
  assert.throws(
    () => readSpec('view: done', templates, fail),
    /needs a template:, one of races/,
  );
  assert.throws(
    () => readSpec('template: races\nview: soon', templates, fail),
    /no view soon, only all, planned/,
  );
  assert.throws(
    () => readSpec('template: races\nsort: speed', templates, fail),
    /sort: there is no column speed/,
  );
  assert.throws(
    () => readSpec('template: races\nlimit: 3', templates, fail),
    /unknown limit/,
  );
});

test('a post of a table has the columns marked fact: in its fact box', () => {
  const rows = factRowsOf(races, posts[0], language, 'sky');

  assert.deepEqual(
    rows.slice(0, 3).map(({ label, html }) => `${label}: ${html}`),
    ['Status: Done', 'Type: Sky race', 'Price: 150 CHF'],
  );
  assert.ok(
    rows.some(
      (row) => row.label === 'Behind the winner' && row.html === '2:30:00',
    ),
  );
});

test('a mistake in a template says where', () => {
  const template = (raw) =>
    readTemplate('t', { from: 'thing', ...raw }, 'tables/t.yaml');

  assert.throws(
    () => template({ columns: [] }),
    /tables\/t.yaml: columns: must be a list/,
  );
  assert.throws(
    () => template({ from: 'facts', columns: [{ id: 'a', key: 'facts.a' }] }),
    /from: facts is a key of every post/,
  );
  assert.throws(
    () => template({ columns: [{ id: 'a' }] }),
    /a needs either key: or compute:/,
  );
  assert.throws(
    () => template({ columns: [{ id: 'a', key: 'x', type: 'colour' }] }),
    /type: colour is not one of/,
  );
  assert.throws(
    () =>
      template({
        columns: [
          { id: 'a', compute: 'b + 1' },
          { id: 'b', compute: 'a + 1' },
        ],
      }),
    /needs itself/,
  );
  assert.throws(
    () => template({ columns: [{ id: 'a', compute: 'c * 2' }] }),
    /no column c/,
  );
  assert.throws(
    () =>
      template({
        columns: [
          { id: 'a', key: 'x' },
          { id: 'a', key: 'y' },
        ],
      }),
    /a is there twice/,
  );
  assert.throws(
    () =>
      template({
        columns: [{ id: 'a', key: 'x' }],
        views: { v: { group: 'b' } },
      }),
    /views.v: group: there is no column b/,
  );
});

test("a blog's own template takes the place of core's", () => {
  const blog = mkdtempSync(join(tmpdir(), 'cowtent-'));

  mkdirSync(join(blog, 'tables'));
  writeFileSync(
    join(blog, 'tables', 'races.yaml'),
    'from: run\ncolumns:\n  - { id: name, key: title, type: title }\n',
  );
  writeFileSync(
    join(blog, 'tables', 'huts.yaml'),
    'from: hut\ncolumns:\n  - { id: name, key: title, type: title }\n  - { id: beds, key: hut.beds, total: sum }\n',
  );

  const own = readTemplates(blog);

  assert.equal(own.get('races').from, 'run');
  assert.deepEqual(
    own.get('huts').columns.map((c) => c.id),
    ['name', 'beds'],
  );
});

test('a ```table block in the Markdown becomes the table', async () => {
  const html = await renderPage(
    'Mine:\n\n```table\ntemplate: races\nview: planned\n```\n',
    {
      resolveAsset: (url) => url,
      link: (id) => id,
      language,
      table: (source) =>
        renderTable(readSpec(source, templates, fail), {
          posts,
          language,
          link: (id) => id,
        }),
    },
  );

  assert.match(html, /<table data-sort="" data-filter="" data-table="races">/);
  assert.match(html, /★★★★☆/);
  assert.doesNotMatch(html, /<code/);
});

test('numbers read the same in the build and in the browser', () => {
  assert.equal(
    formatNumber(1234.5, { unit: 'km', decimals: 1 }, 'en-GB'),
    '1,234.5 km',
  );
  assert.equal(
    formatNumber(405.82, { format: 'duration' }, 'en-GB'),
    '6:45:49',
  );
  assert.equal(
    formatNumber(14.97, { format: 'pace', unit: '/km' }, 'en-GB'),
    '14:58 /km',
  );
  assert.equal(formatNumber(2025, { format: 'plain' }, 'en-GB'), '2025');
  assert.equal(formatNumber(3, { format: 'stars' }, 'en-GB'), '★★★☆☆');
  assert.equal(formatNumber(undefined, {}, 'en-GB'), '');
  assert.equal(totalOf('sum', [1, 2, undefined]), 3);
  assert.equal(totalOf('avg', [1, 3]), 2);
  assert.equal(totalOf('count', [1, undefined, 0]), 2);
  assert.equal(totalOf('max', [undefined]), undefined);
});

test('prices in several currencies have no total', () => {
  const mixed = [
    ...posts,
    {
      id: 'uk',
      path: 'posts/uk/index.md',
      title: 'UK',
      date: '2019-09-21T10:00:00.000Z',
      race: { status: 'done', price: 'GBP 99' },
    },
  ];
  const html = renderTable(
    readSpec('template: races\ncolumns: [name, price]', templates, fail),
    { posts: mixed, language, link: String },
  );

  assert.match(html, /<th data-kind="number" data-format="number">Price<\/th>/);
  assert.match(
    html,
    /<td data-value="99">99 GBP<\/td>/,
    'each price in its own',
  );
  assert.doesNotMatch(html, /<tfoot>/);
});

test('a column with scale: is coloured between the lowest and the highest of every row', () => {
  const html = renderTable(
    readSpec(
      'template: races\nwhere: { status: done }\ncolumns: [name, distance, ascent, price]',
      templates,
      fail,
    ),
    { posts, language, link: String },
  );

  assert.match(
    html,
    /<td data-value="27" data-scale="0.00">27.0 km<\/td>/,
    'the shortest of every race',
  );
  assert.match(html, /<td data-value="50" data-scale="1.00">50.0 km<\/td>/);
  assert.match(
    html,
    /<td data-value="3000" data-scale="1.00">/,
    'its own column',
  );
  assert.match(
    html,
    /<td data-value="2500" data-scale="0.62">/,
    'the planned race counts too, whatever where: picks',
  );
  assert.doesNotMatch(
    html,
    /data-value="150" data-scale/,
    'no scale: no colour',
  );

  const down = readTemplate('t', {
    from: 'race',
    columns: [
      { id: 'name', key: 'title', type: 'title' },
      { id: 'position', key: 'race.position', scale: 'down' },
    ],
  });

  assert.match(
    renderTable(
      { template: down, settings: {} },
      {
        posts: [
          { id: 'a', path: 'a.md', title: 'A', race: { position: 50 } },
          { id: 'b', path: 'b.md', title: 'B', race: { position: 100 } },
        ],
        language,
        link: String,
      },
    ),
    /<td data-value="50" data-scale="1.00">50<\/td>/,
    'down: the lower, the darker',
  );
  assert.throws(
    () =>
      readTemplate('t', {
        from: 'race',
        columns: [{ id: 'a', key: 'x', scale: 'sideways' }],
      }),
    /scale: is up \(the lowest green, the highest red\) or down/,
  );
  assert.throws(
    () =>
      readTemplate('t', {
        from: 'race',
        columns: [{ id: 'a', key: 'x', type: 'text', scale: 'up' }],
      }),
    /only numbers have a scale:/,
  );
});

test("a table's words come from the language files, a blog's own first", () => {
  const blog = mkdtempSync(join(tmpdir(), 'words-'));

  mkdirSync(join(blog, 'languages'));
  writeFileSync(
    join(blog, 'languages', 'de.yaml'),
    'tables:\n  races:\n    columns:\n      ascent: Höhenmeter\n',
  );

  const german = readLanguage(blog, 'de');
  const html = renderTable(
    readSpec(
      'template: races\ncolumns: [name, status, distance, ascent]',
      templates,
      fail,
    ),
    { posts, language: german, link: String },
  );

  assert.match(html, />Lauf<\/th>/, "the core's German");
  assert.match(html, />Distanz<\/th>/);
  assert.match(html, />Höhenmeter<\/th>/, "the blog's own word");
  assert.match(html, />Gelaufen<\/td>/, "a choice's value");

  const own = readTemplate('trips', {
    from: 'trip',
    columns: [
      { id: 'name', key: 'title', type: 'title' },
      { id: 'km', key: 'trip.km', label: 'Kilometres' },
      { id: 'kind', key: 'trip.kind', type: 'choice', values: ['hut', 'tent'] },
    ],
  });

  assert.match(
    renderTable(
      { template: own, settings: {} },
      {
        posts: [
          { id: 'a', path: 'a.md', title: 'A', trip: { km: 3, kind: 'hut' } },
        ],
        language,
        link: String,
      },
    ),
    />name<\/th><th[^>]*>Kilometres<\/th>.*>hut<\/td>/,
    'no words: its label:, else its id or value',
  );
});
