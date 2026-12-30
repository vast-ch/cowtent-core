import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  fieldsOf,
  isDetail,
  readView,
  readSpec,
  readViews,
  renderTable,
  viewDataOf,
  mapFiles,
  rowsOf,
  valuesOf,
} from '../../lib/views.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { renderTemplate } from '../../lib/markdown.mjs';
import { formatNumber, SEPARATOR, totalOf } from '../../lib/table-format.mjs';

const language = readLanguage('/nowhere', 'en');
const templates = readViews('/nowhere');
const races = templates.get('races-all');
// A view of its own fields, not site/data.yaml's
const own = (name, fields, raw = {}) =>
  readView(name, raw, `views/${name}.yaml`, fieldsOf(fields));
const fail = (message) => {
  throw new Error(message);
};

const posts = [
  {
    id: 'sky',
    path: 'posts/sky/index.md',
    title: 'Sky',
    date: '2025-08-22T10:00:00.000Z',
    tags: ['race'],
    distance: 27,
    ascent: 3000,
    duration: '6:00:00',
    type: 'Sky race',
    price: 'CHF 150',
    winner: '3:30:00',
    position: 50,
    starters: 200,
  },
  {
    id: 'ultra',
    path: 'posts/ultra/index.md',
    title: 'Ultra',
    date: '2024-06-07T10:00:00.000Z',
    tags: ['race'],
    distance: 50,
    ascent: 2500,
    duration: '10:00:00',
    type: 'Ultra',
    price: 'CHF 100',
  },
  {
    id: 'plan',
    path: 'posts/plan/index.md',
    title: 'Plan',
    date: '2027-05-08T10:00:00.000Z',
    tags: ['race'],
    distance: 42,
    ascent: 1700,
    type: 'Trail',
    rating: 4,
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
  assert.equal(values.type, 'Sky race');
  assert.equal(values.time, 360);
  assert.equal(values.pace, 360 / 27);
  assert.equal(values.percentile, 25);
  assert.deepEqual(values.price, { amount: 150, currency: 'CHF' });
  assert.ok(Math.abs(values.gradient - 3000 / 270) < 1e-9);
  assert.equal(
    valuesOf(templates.get('race'), posts[0]).winner,
    210,
    "the race page's columns",
  );
  assert.equal(valuesOf(races, posts[2]).pace, undefined, 'no time, no pace');
});

test('a wrong value says which and why', () => {
  const post = (values) => ({
    id: 'x',
    path: 'x.md',
    title: 'X',
    tags: ['race'],
    ...values,
  });

  assert.deepEqual(
    valuesOf(races, post({ postion: 3 })).position,
    undefined,
    'a key no column reads is just not in the view',
  );
  assert.equal(
    valuesOf(races, post({ type: 'Sky rce' })).type,
    'Sky rce',
    'a text takes any value: a typo is one more in the filter',
  );
  assert.throws(
    () => valuesOf(races, post({ position: 'third' })),
    /position must be a plain number/,
  );
  assert.throws(
    () => valuesOf(templates.get('race'), post({ winner: '3h' })),
    /winner must be h:mm or h:mm:ss/,
  );
  assert.throws(
    () => valuesOf(races, post({ rating: 6 })),
    /rating must be 1, 2, 3, 4 or 5/,
  );
  const links = own('links', { site: { type: 'url' } }, { columns: ['site'] });

  assert.throws(
    () => valuesOf(links, { id: 'x', site: 'race.example.com' }),
    /site must be a URL/,
  );
  assert.throws(
    () => valuesOf(races, post({ price: 'cheap' })),
    /price must be an amount/,
  );
});

test('a view picks its rows and sorts them', () => {
  const ids = (settings) =>
    rowsOf(races, posts, settings).map((row) => row.post.id);

  assert.deepEqual(
    ids({}),
    ['ultra', 'sky', 'plan'],
    'only the posts tagged race, by date without sort:',
  );
  assert.deepEqual(
    rowsOf(
      own(
        'huts',
        {
          name: { key: 'title', type: 'title' },
          kind: { type: 'text' },
          beds: {},
        },
        { where: { kind: 'hut' }, columns: ['name', 'beds'] },
      ),
      [
        { id: 'b', path: 'b.md', title: 'Blüemlisalp', kind: 'hut', beds: 9 },
        { id: 'a', path: 'a.md', title: 'Almagell', kind: 'hut', beds: 4 },
        { id: 'c', path: 'c.md', title: 'Camping', kind: 'tent' },
      ],
    ).map((row) => row.post.id),
    ['a', 'b'],
    'without a date, by title',
  );
  assert.deepEqual(ids({ where: { type: 'Trail' } }), ['plan']);
  assert.deepEqual(ids({ where: { type: ['Sky race', 'Ultra'] } }), [
    'ultra',
    'sky',
  ]);
  assert.deepEqual(ids({ sort: '-date' }), ['plan', 'sky', 'ultra']);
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

test('a view block is a table to sort and filter, with its totals', () => {
  const html = renderTable(
    readSpec(
      'view: races-all\nlinks: { title: ../race/index.md, distance: ../adventure/index.md }\ntabs: null\nwhere: { type: [Sky race, Ultra] }\ncolumns: [title, date, distance, ascent, time]',
      templates,
      fail,
    ),
    { posts, language, link: (id) => `/blog/${id}` },
  );

  assert.match(
    html,
    /^<table data-sort="" data-filter="" data-table="races-all">/,
  );
  assert.match(
    html,
    /<td data-value="Sky"><a href="\/blog\/race\/sky">Sky<\/a><\/td>/,
    "a race's title opens the page links: says, a race's page",
  );
  assert.match(
    html,
    /<td data-value="27"[^>]*><a href="\/blog\/adventure\/sky">27.0 km<\/a>/,
    'each field its own page',
  );
  assert.match(
    html,
    /<td data-value="2[^"]*">[^<]/,
    'a field not in links: is no link',
  );
  assert.match(
    renderTable(readSpec('view: races-all\ntabs: null', templates, fail), {
      posts,
      language,
      link: String,
    }),
    /<td data-value="Sky">Sky<\/td>/,
    'without links:, no link',
  );
  assert.match(
    html,
    /<th data-id="distance" data-kind="number" data-format="number" data-unit="km" data-decimals="1" data-total="sum" data-filter="choices" data-ranges="\[&quot;&lt; 30 km&quot;,&quot;&gt; 30 km&quot;\]">Distance<\/th>/,
    'a number with filter: true filters by ranges, worked out here',
  );
  assert.match(
    html,
    /<td data-value="27" data-scale="[^"]*" data-range="&lt; 30 km">/,
  );
  assert.match(
    html,
    /<td data-value="50" data-scale="[^"]*" data-range="&gt; 30 km">/,
  );
  assert.match(html, /<td data-value="360"[^>]*>6:00:00<\/td>/);
  assert.match(html, /<td data-value="2025-08-22">22 Aug 2025<\/td>/);
  assert.match(html, /<tfoot><tr><td>Total<\/td>/);
  assert.match(
    html,
    /<td>77.0 km<\/td><td>5500 m<\/td>/,
    'the totals of the rows',
  );
  assert.match(html, /<td>16:00:00<\/td>/, 'the time, summed');
});

test('a view with tabs: a tab a value of a column, which leaves the table', () => {
  const html = renderTable(
    readSpec(
      'view: races-all\nwhere: { type: [Sky race, Ultra] }',
      templates,
      fail,
    ),
    { posts, language, link: String },
  );

  assert.match(
    html,
    /^<table data-sort="" data-filter="" data-table="races-all" data-tabs="\[&quot;2025&quot;,&quot;2024&quot;\]" data-tab-label="Year" data-tab-id="year" data-tab-default="year\(today\(\)\)">/,
    'the newest first, opening on this year',
  );
  assert.match(html, /<tr data-tab="2025"><td data-value="Sky">/);
  assert.match(html, /<tr data-tab="2024"><td data-value="Ultra">/);
  assert.doesNotMatch(html, />Year<\/th>/, 'no column of its own');

  const byType = renderTable(
    readSpec('view: races-all\ntabs: type', templates, fail),
    { posts, language, link: String },
  );

  assert.match(
    byType,
    /data-tabs="\[&quot;Sky race&quot;,&quot;Trail&quot;,&quot;Ultra&quot;\]"/,
  );
  assert.throws(
    () => readSpec('view: races-all\ntabs: null\ntab: 2025', templates, fail),
    /tab: is the tab it opens on, it needs tabs:/,
  );
  assert.throws(
    () => readSpec('view: races-all\ntab: year(now())', templates, fail),
    /tab: there is no function now\(\)/,
  );
});

test('a view grouped by a column has a row a value, with the totals', () => {
  const totals = new Map([
    ...templates,
    [
      'totals',
      readView('totals', {
        where: { tags: 'race' },
        group: 'year',
        sort: '-year',
        columns: ['year', 'races', 'distance', 'ascent', 'price'],
      }),
    ],
  ]);
  const html = renderTable(
    readSpec('view: totals\nwhere: { type: [Sky race, Ultra] }', totals, fail),
    { posts, language, link: String },
  );
  const rows = html.match(/<tbody>.*<\/tbody>/)[0].match(/<tr>.*?<\/tr>/g);

  assert.equal(rows.length, 2);
  assert.match(
    rows[0],
    /^<tr><td data-value="2025">2025<\/td><td data-value="1">1<\/td><td data-value="27"[^>]*>27.0 km<\/td>/,
  );
  assert.match(rows[1], /2024/);
  assert.doesNotMatch(
    renderTable(readSpec('view: totals\ncolumns: [distance]', totals, fail), {
      posts,
      language,
      link: String,
    }),
    />Races<\/th>/,
    'no count unless its columns have races',
  );
  assert.match(
    html,
    /<th data-id="price" data-kind="number" data-format="number" data-unit="CHF" data-total="sum">Price<\/th>/,
    'the currency of every price',
  );
  assert.match(html, /<td>250 CHF<\/td><\/tr><\/tfoot>/);
});

test("as: graph is the charts' data, no table", () => {
  const html = renderTable(
    readSpec('view: races-statistics', templates, fail),
    {
      posts,
      language,
      link: String,
    },
  );

  assert.doesNotMatch(html, /<table/, 'nothing drawn to be replaced');

  const { labels, charts } = JSON.parse(
    html
      .match(/data-graph="([^"]*)"/)[1]
      .replaceAll('&quot;', '"')
      .replaceAll('&amp;', '&'),
  );

  assert.deepEqual(labels.slice(0, 2), ['2024', '2025'], 'the oldest first');
  assert.strictEqual(charts[0].values.length, labels.length);
  assert.strictEqual(charts[1].title, 'Distance [km]', 'its unit in brackets');
  assert.match(
    charts[1].label,
    /^Distance \[km\]: 2024 /,
    'what it says to a screen reader',
  );
  assert.throws(
    () => readView('g', { as: 'graph', columns: ['distance'] }),
    /as: graph draws a group:/,
  );
  assert.throws(
    () => readView('g', { as: 'chart', columns: ['distance'] }),
    /as: is table \(the default\), graph, list or detail, got "chart"/,
  );
});

test('a mistake in a view block says what it is', () => {
  assert.throws(
    () => readSpec('view: done', templates, fail),
    /needs a view:, one of adventure, adventures, /,
  );
  assert.throws(
    () => readSpec('view: races-all\nlayout: all', templates, fail),
    /unknown layout/,
    'a view is one way of showing posts',
  );
  assert.throws(
    () => readSpec('view: adventures', templates, fail),
    /a list's cards open its title's page/,
  );
  assert.throws(
    () =>
      readSpec(
        'view: races-all\nlinks: { country: ../race/index.md }',
        templates,
        fail,
      ),
    /links: country isn't shown/,
  );
  assert.throws(
    () => readSpec('view: races-all\nlinks: { title: race }', templates, fail),
    /links: title: "race" is no page/,
  );
  assert.throws(
    () =>
      readSpec(
        'view: races-statistics\nlinks: { races: ../race/index.md }',
        templates,
        fail,
      ),
    /a graph opens no page/,
  );
  assert.throws(
    () => readSpec('view: race\nsort: rating', templates, fail),
    /race is a post's page, just view:/,
  );
  assert.throws(
    () => readSpec('view: races-all\nsort: speed', templates, fail),
    /sort: there is no field speed/,
  );
  assert.throws(
    () => readSpec('view: races-all\nlimit: 3', templates, fail),
    /unknown limit/,
  );
});

test('a mistake in a view says where', () => {
  const view = (raw) => readView('t', raw, 'views/t.yaml');

  assert.throws(
    () => view({ columns: ['speed'] }),
    /views\/t.yaml: columns: there is no field speed in site\/data.yaml/,
  );
  assert.throws(
    () => view({ columns: ['distance'], filter: ['speed'] }),
    /filter: there is no field speed in site\/data.yaml/,
  );
  assert.throws(
    () => view({ label: 'Adventures', columns: ['distance'] }),
    /has unknown label/,
    'its words are in the language files',
  );
  assert.throws(
    () => view({ where: { b: 1 }, columns: ['distance'] }),
    /where: there is no field b/,
  );
  assert.throws(
    () => view({ columns: ['distance'], facts: ['distance'] }),
    /facts: is for a post's page, as: detail/,
  );
  assert.throws(
    () => view({ columns: ['distance'], group: 'b' }),
    /group: there is no field b/,
  );
});

test('a mistake in site/data.yaml says which field', () => {
  const data = (map) => fieldsOf(map);

  assert.equal(
    data({ a: null })[0].type,
    'number',
    'a field with nothing under it is a number',
  );
  assert.throws(
    () => data({ a: { key: 'x', label: 'A' } }),
    /site\/data.yaml: a has unknown label/,
  );
  assert.throws(
    () => data({ a: { type: 'text', filter: true } }),
    /a has unknown filter/,
    'a view says what it filters by',
  );
  assert.throws(
    () => data({ a: { key: 'x', compute: '1' } }),
    /a has key: or compute:, not both/,
  );
  assert.throws(
    () => data({ a: { key: 'x', type: 'colour' } }),
    /type: colour is not one of/,
  );
  assert.throws(
    () => data({ a: { compute: 'b + 1' }, b: { compute: 'a + 1' } }),
    /needs itself/,
  );
  assert.throws(() => data({ a: { compute: 'c * 2' } }), /no field c/);
});

test("a blog's own view takes the place of core's, its own fields core's", () => {
  const blog = mkdtempSync(join(tmpdir(), 'cowtent-'));

  mkdirSync(join(blog, 'views'));
  mkdirSync(join(blog, 'site'));
  writeFileSync(
    join(blog, 'site', 'data.yaml'),
    'kind: { type: text }\nbeds: { total: sum }\ndistance: { unit: mi }\n',
  );
  writeFileSync(
    join(blog, 'views', 'races-all.yaml'),
    'where: { kind: run }\ncolumns: [title, kind]\n',
  );
  writeFileSync(
    join(blog, 'views', 'huts.yaml'),
    'columns: [title, beds, distance]\n',
  );

  const own = readViews(blog);
  const field = (id) => own.get('huts').columns.find((c) => c.id === id);

  assert.deepEqual(own.get('races-all').where, { kind: 'run' });
  assert.deepEqual(own.get('huts').settings.columns, [
    'title',
    'beds',
    'distance',
  ]);
  assert.equal(field('beds').total, 'sum', "the blog's own field");
  assert.equal(field('distance').unit, 'mi', "in the place of core's");
  assert.equal(field('distance').decimals, undefined, 'all of it');
  assert.equal(field('title').type, 'title', "core's");
});

test('a ```view block in the Markdown becomes a ViewBlock with its data', async () => {
  const { template, views } = await renderTemplate(
    'Mine:\n\n```view\nview: races-all\ntabs: null\ncolumns: [title, rating]\nlinks:\n  title: ../race/index.md\n```\n',
    {
      resolveAsset: (url) => url,
      link: (id) => id,
      language,
      view: (source) =>
        viewDataOf(readSpec(source, templates, fail), { posts, language }),
    },
  );

  assert.match(template, /<ViewBlock @view=\{\{view0\}\} \/>/);
  assert.doesNotMatch(template, /<code/);
  assert.equal(views[0].as, 'table');
  assert.equal(views[0].view, 'races-all');
  assert.deepEqual(
    views[0].data.columns.map((column) => column.link),
    ['race', undefined],
    'its title opens the post on the page race',
  );
  assert.ok(views[0].data.rows.every((row) => row.post));
  assert.ok(
    views[0].data.rows.some((row) => row.parts[1].join('').includes('★★★★☆')),
  );
});

test('numbers read the same in the build and in the browser', () => {
  assert.equal(
    formatNumber(12345.5, { unit: 'km', decimals: 1 }, 'en-GB'),
    '12,345.5 km',
  );
  assert.equal(
    formatNumber(405.82, { format: 'duration' }, 'en-GB'),
    '6:45:49',
  );
  assert.equal(
    formatNumber(14.97, { format: 'pace', unit: '/km' }, 'en-GB'),
    '14:58 /km',
  );
  assert.equal(formatNumber(2025, {}, 'en-GB'), '2025', 'a year');
  assert.equal(formatNumber(4020, { unit: 'm' }, 'en-GB'), '4020 m');
  assert.equal(formatNumber(12345, {}, 'en-GB'), '12,345');
  assert.equal(
    formatNumber(4.98, { unit: 'km' }, 'en-GB'),
    '5 km',
    'no decimals unless the column asks',
  );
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
      tags: ['race'],
      price: 'GBP 99',
    },
  ];
  const html = renderTable(
    readSpec('view: races-all\ncolumns: [title, price]', templates, fail),
    { posts: mixed, language, link: String },
  );

  assert.match(
    html,
    /<th data-id="price" data-kind="number" data-format="number">Price<\/th>/,
  );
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
      'view: races-all\nwhere: { type: [Sky race, Ultra] }\ncolumns: [title, distance, ascent, price]',
      templates,
      fail,
    ),
    { posts, language, link: String },
  );

  assert.match(
    html,
    /<td data-value="27" data-scale="0.00"[^>]*>27.0 km<\/td>/,
    'the shortest of every race',
  );
  assert.match(
    html,
    /<td data-value="50" data-scale="1.00"[^>]*>50.0 km<\/td>/,
  );
  assert.match(
    html,
    /<td data-value="3000" data-scale="1.00"/,
    'its own column',
  );
  assert.match(
    html,
    /<td data-value="2500" data-scale="0.62"/,
    'the planned race counts too, whatever where: picks',
  );
  assert.doesNotMatch(
    html,
    /data-value="150" data-scale/,
    'no scale: no colour',
  );

  const down = own(
    't',
    { name: { key: 'title', type: 'title' }, position: { scale: 'down' } },
    { columns: ['name', 'position'] },
  );

  assert.match(
    renderTable(
      { template: down, settings: down.settings },
      {
        posts: [
          { id: 'a', path: 'a.md', title: 'A', position: 50 },
          { id: 'b', path: 'b.md', title: 'B', position: 100 },
        ],
        language,
        link: String,
      },
    ),
    /<td data-value="50" data-scale="1.00">50<\/td>/,
    'down: the lower, the darker',
  );
  assert.throws(
    () => fieldsOf({ a: { key: 'x', scale: 'sideways' } }),
    /scale: is up \(the lowest green, the highest red\) or down/,
  );
  assert.throws(
    () => fieldsOf({ a: { key: 'x', type: 'text', scale: 'up' } }),
    /only numbers have a scale:/,
  );
});

test("a view's words come from the language files, a blog's own first", () => {
  const blog = mkdtempSync(join(tmpdir(), 'words-'));

  mkdirSync(join(blog, 'languages'));
  writeFileSync(
    join(blog, 'languages', 'de.yaml'),
    'views:\n  races-all:\n    data:\n      ascent: Höhenmeter\n    values:\n      type:\n        Ultra: Ultralauf\n',
  );

  const german = readLanguage(blog, 'de');
  const html = renderTable(
    readSpec(
      'view: races-all\ncolumns: [title, type, distance, ascent]',
      templates,
      fail,
    ),
    { posts, language: german, link: String },
  );

  assert.match(html, />Lauf<\/th>/, "the core's German");
  assert.match(html, />Distanz<\/th>/);
  assert.match(html, />Höhenmeter<\/th>/, "the blog's own word");
  assert.match(html, />Ultralauf<\/td>/, "a text's value, worded");
  assert.match(html, />Sky race<\/td>/, 'else as it is');

  const trips = own(
    'trips',
    { name: { key: 'title', type: 'title' }, km: null, kind: { type: 'text' } },
    { columns: ['name', 'km', 'kind'] },
  );

  assert.match(
    renderTable(
      { template: trips, settings: trips.settings },
      {
        posts: [{ id: 'a', path: 'a.md', title: 'A', km: 3, kind: 'hut' }],
        language,
        link: String,
      },
    ),
    />name<\/th><th[^>]*>km<\/th>.*>hut<\/td>/,
    'no words: its id or value',
  );
});

test('a field without key: is the key of its name in the front matter', () => {
  const huts = own('huts', {
    title: { type: 'title' },
    beds: { total: 'sum' },
    height: { key: 'altitude' },
  });

  assert.deepEqual(
    huts.columns.map((column) => column.keys),
    [['title'], ['beds'], ['altitude']],
  );
  assert.deepEqual(
    valuesOf(
      huts,
      { title: 'Glecksteinhütte', altitude: 2317, beds: 72, bed: 3 },
      'g.md',
    ),
    { title: 'Glecksteinhütte', beds: 72, height: 2317 },
    'a key no field reads is left alone',
  );
});

test('a view without where: lists every post on the front page', () => {
  const html = renderTable(
    readSpec(
      'view: adventures\nlinks: { title: ../adventure/index.md }',
      templates,
      fail,
    ),
    {
      posts: [
        {
          id: 'walk',
          title: 'A walk',
          date: '2025-05-01T10:00:00.000Z',
          tags: ['hiking', 'switzerland'],
          distance: 12,
          ascent: 600,
          duration: '4:00',
        },
        {
          id: 'gear',
          title: 'New shoes',
          date: '2025-06-01T10:00:00.000Z',
          tags: ['gear'],
        },
        { id: 'race', title: 'A race', date: '2025-07-01', listed: false },
      ],
      language,
      link: String,
    },
  );

  assert.match(
    html,
    /^<table data-sort="" data-filter="" data-list="" data-link="adventure" hidden=""/,
    'drawn as the theme lists posts, not as a table',
  );
  assert.deepEqual(
    [...html.matchAll(/data-post="([^"]*)"/g)].map((match) => match[1]),
    ['gear', 'walk'],
    'newest first; one not on the front page left out',
  );
  assert.match(
    html,
    /<th[^>]*data-multiple=""[^>]*>Tags<\/th>/,
    'tags: several values a cell',
  );
  assert.ok(
    html.includes(
      `<td data-value="Hiking${SEPARATOR}Switzerland">Hiking, Switzerland</td>`,
    ),
    'filtered by each tag',
  );
});

test("the package has core's views, which a blog reads from it", () => {
  const pkg = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
  );

  assert.ok(pkg.files.includes('views'), 'views/ is in files');
});

test("a view as: detail is a post's page, every post's without where:", () => {
  const views = readViews('/nowhere');

  assert.equal(views.get('race').settings.facts[0], 'location');
  assert.ok(isDetail(views.get('race')));
  assert.ok(isDetail(views.get('adventure')));
  assert.ok(!isDetail(views.get('races-all')));
});

test("a view's name is a word", () => {
  const blog = mkdtempSync(join(tmpdir(), 'cowtent-'));

  mkdirSync(join(blog, 'views'));
  writeFileSync(
    join(blog, 'views', 'My view.yaml'),
    'columns: { title: {} }\n',
  );

  assert.throws(() => readViews(blog), /a view's name is a word/);
});

test("map: a post's page's routes, worked out by files() in its folder", () => {
  const post = mkdtempSync(join(tmpdir(), 'cowtent-'));

  for (const file of ['route.gpx', 'race.gpx', 'x.jpg']) {
    writeFileSync(join(post, file), '');
  }

  const race = readView('r', {
    as: 'detail',
    map: 'files("^race\\.gpx$")',
  });

  assert.deepEqual(mapFiles(race, post), [
    { file: 'race.gpx', order: undefined, description: 'race' },
  ]);
  assert.deepEqual(
    mapFiles(readView('r', { as: 'detail', map: 'files(".*")' }), post).map(
      ({ file }) => file,
    ),
    ['race.gpx', 'route.gpx'],
    'only GPX files',
  );
  assert.deepEqual(mapFiles(readView('r', { as: 'detail' }), post), []);
  assert.throws(
    () => readView('r', { as: 'table', map: 'files(".gpx")' }),
    /map: is a post's page's, as: detail/,
  );
  assert.throws(
    () => readView('r', { as: 'detail', map: 'files("(")' }),
    /map: Invalid regular expression/,
  );
  assert.throws(
    () => readView('r', { width: '5xl' }),
    /has unknown width/,
    'a view fills the room its page gives it',
  );
});
