import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  readSpec,
  readTemplate,
  readTemplates,
  renderTable,
  rowsOf,
  valuesOf,
} from '../../lib/data-table.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { renderPage } from '../../lib/markdown.mjs';
import { formatNumber, SEPARATOR, totalOf } from '../../lib/table-format.mjs';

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
    // Written three days after the race
    date: '2025-08-25T10:00:00.000Z',
    race: {
      date: '2025-08-22',
      distance: 27,
      ascent: 3000,
      time: '6:00:00',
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
    race: {
      date: '2024-06-07',
      distance: 50,
      ascent: 2500,
      time: '10:00:00',
      type: 'Ultra',
      price: 'CHF 100',
    },
  },
  {
    id: 'plan',
    path: 'posts/plan/index.md',
    title: 'Plan',
    date: '2027-05-08T10:00:00.000Z',
    race: {
      date: '2027-05-08',
      distance: 42,
      ascent: 1700,
      type: 'Trail',
      rating: 4,
    },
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

  assert.equal(values.date, '2025-08-22', "the race's date, not the post's");
  assert.equal(values.year, 2025);
  assert.equal(values.type, 'Sky race');
  assert.equal(values.time, 360);
  assert.equal(values.pace, 360 / 27);
  assert.equal(values.percentile, 25);
  assert.deepEqual(values.price, { amount: 150, currency: 'CHF' });
  assert.ok(Math.abs(values.gradient - 3000 / 270) < 1e-9);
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
  assert.equal(
    valuesOf(races, post({ type: 'Sky rce' })).type,
    'Sky rce',
    'a text takes any value: a typo is one more in the filter',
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
    () => valuesOf(races, post({ rating: 6 })),
    /race.rating must be 1, 2, 3, 4 or 5/,
  );
  const links = readTemplate('links', {
    from: 'race',
    columns: { site: { type: 'url' } },
  });

  assert.throws(
    () => valuesOf(links, { id: 'x', race: { site: 'race.example.com' } }),
    /race.site must be a URL/,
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
    ['ultra', 'sky', 'plan'],
    'only the posts with a race: block, by date without sort:',
  );
  assert.deepEqual(
    rowsOf(
      readTemplate('huts', {
        from: 'hut',
        columns: { name: { key: 'title', type: 'title' }, beds: {} },
      }),
      [
        { id: 'b', path: 'b.md', title: 'Blüemlisalp', hut: { beds: 9 } },
        { id: 'a', path: 'a.md', title: 'Almagell', hut: { beds: 4 } },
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

test('a table block is a table to sort and filter, with its totals', () => {
  const html = renderTable(
    readSpec(
      'template: races\nwhere: { type: [Sky race, Ultra] }\ncolumns: [title, date, distance, ascent, time]',
      templates,
      fail,
    ),
    { posts, language, link: (id) => `/blog/${id}` },
  );

  assert.match(html, /^<table data-sort="" data-filter="" data-table="races">/);
  assert.match(
    html,
    /<td data-value="Sky"><a href="\/blog\/sky">Sky<\/a><\/td>/,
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
      'template: races\nview: all\nwhere: { type: [Sky race, Ultra] }',
      templates,
      fail,
    ),
    { posts, language, link: String },
  );

  assert.match(
    html,
    /^<table data-sort="" data-filter="" data-table="races" data-tabs="\[&quot;2024&quot;,&quot;2025&quot;\]" data-tab-label="Year" data-tab-id="year" data-tab-default="year\(today\(\)\)">/,
    'the oldest first, as the graphs, opening on this year',
  );
  assert.match(html, /<tr data-tab="2025"><td data-value="Sky">/);
  assert.match(html, /<tr data-tab="2024"><td data-value="Ultra">/);
  assert.doesNotMatch(html, />Year<\/th>/, 'no column of its own');

  const byType = renderTable(
    readSpec('template: races\ntabs: type', templates, fail),
    { posts, language, link: String },
  );

  assert.match(
    byType,
    /data-tabs="\[&quot;Sky race&quot;,&quot;Trail&quot;,&quot;Ultra&quot;\]"/,
  );
  assert.throws(
    () => readSpec('template: races\ntab: 2025', templates, fail),
    /tab: is the tab it opens on, it needs tabs:/,
  );
  assert.throws(
    () =>
      readSpec('template: races\nview: all\ntab: year(now())', templates, fail),
    /tab: there is no function now\(\)/,
  );
});

test('a view grouped by a column has a row a value, with the totals', () => {
  const html = renderTable(
    readSpec(
      'template: races\nview: years\nas: table\nsort: -year\nwhere: { type: [Sky race, Ultra] }\ncolumns: [races, distance, ascent, price]',
      templates,
      fail,
    ),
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
    renderTable(
      readSpec(
        'template: races\nview: years\nas: table\ncolumns: [distance]',
        templates,
        fail,
      ),
      { posts, language, link: String },
    ),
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
    readSpec(
      'template: races\nview: years\nwhere: { type: [Sky race, Ultra] }',
      templates,
      fail,
    ),
    { posts, language, link: String },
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
    () => readSpec('template: races\nview: all\nas: graph', templates, fail),
    /as: graph draws a group:/,
  );
  assert.throws(
    () => readSpec('template: races\nview: years\nas: chart', templates, fail),
    /as: is table \(the default\), graph or list, got "chart"/,
  );
});

test('a mistake in a table block says what it is', () => {
  assert.throws(
    () => readSpec('view: done', templates, fail),
    /needs a template:, one of adventures, races/,
  );
  assert.throws(
    () => readSpec('template: races\nview: soon', templates, fail),
    /no view soon, only all, years/,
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

test('a mistake in a template says where', () => {
  const template = (raw) =>
    readTemplate('t', { from: 'thing', ...raw }, 'tables/t.yaml');

  assert.throws(
    () => template({ columns: {} }),
    /tables\/t.yaml: columns: must be a map, each column under its id/,
  );
  assert.throws(
    () => template({ columns: [{ key: 'x' }] }),
    /columns: must be a map, each column under its id/,
  );
  assert.throws(
    () => template({ columns: { a: { key: 'x', label: { en: 'A' } } } }),
    /columns: a: label: is text/,
  );
  assert.equal(
    template({ columns: { a: null } }).columns[0].type,
    'number',
    'a column with nothing under it is a number',
  );
  assert.throws(
    () =>
      template({
        columns: { a: { key: 'x', type: 'text', values: ['b'] } },
      }),
    /columns: a has unknown values/,
  );
  assert.throws(
    () => template({ from: 'facts', columns: { a: { key: 'facts.a' } } }),
    /from: facts is a key of every post/,
  );
  assert.throws(
    () => template({ columns: { a: { key: 'x', compute: '1' } } }),
    /a has key: or compute:, not both/,
  );
  assert.throws(
    () => template({ columns: { a: { key: 'x', type: 'colour' } } }),
    /type: colour is not one of/,
  );
  assert.throws(
    () =>
      template({
        columns: { a: { compute: 'b + 1' }, b: { compute: 'a + 1' } },
      }),
    /needs itself/,
  );
  assert.throws(
    () => template({ columns: { a: { compute: 'c * 2' } } }),
    /no column c/,
  );
  assert.throws(
    () =>
      template({
        columns: { a: { key: 'x' } },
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
    'from: run\ncolumns:\n  name: { key: title, type: title }\n',
  );
  writeFileSync(
    join(blog, 'tables', 'huts.yaml'),
    'from: hut\ncolumns:\n  name: { key: title, type: title }\n  beds: { key: hut.beds, total: sum }\n',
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
    'Mine:\n\n```table\ntemplate: races\ncolumns: [title, rating]\n```\n',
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
      race: { price: 'GBP 99' },
    },
  ];
  const html = renderTable(
    readSpec('template: races\ncolumns: [title, price]', templates, fail),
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
      'template: races\nwhere: { type: [Sky race, Ultra] }\ncolumns: [title, distance, ascent, price]',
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

  const down = readTemplate('t', {
    from: 'race',
    columns: {
      name: { key: 'title', type: 'title' },
      position: { key: 'race.position', scale: 'down' },
    },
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
        columns: { a: { key: 'x', scale: 'sideways' } },
      }),
    /scale: is up \(the lowest green, the highest red\) or down/,
  );
  assert.throws(
    () =>
      readTemplate('t', {
        from: 'race',
        columns: { a: { key: 'x', type: 'text', scale: 'up' } },
      }),
    /only numbers have a scale:/,
  );
});

test("a table's words come from the language files, a blog's own first", () => {
  const blog = mkdtempSync(join(tmpdir(), 'words-'));

  mkdirSync(join(blog, 'languages'));
  writeFileSync(
    join(blog, 'languages', 'de.yaml'),
    'tables:\n  races:\n    columns:\n      ascent: Höhenmeter\n    values:\n      type:\n        Ultra: Ultralauf\n',
  );

  const german = readLanguage(blog, 'de');
  const html = renderTable(
    readSpec(
      'template: races\ncolumns: [title, type, distance, ascent]',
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

  const own = readTemplate('trips', {
    from: 'trip',
    columns: {
      name: { key: 'title', type: 'title' },
      km: { key: 'trip.km', label: 'Kilometres' },
      kind: { key: 'trip.kind', type: 'text' },
    },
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

test('a column without key: is its name in the block, else in the front matter', () => {
  const huts = readTemplate('huts', {
    from: 'hut',
    columns: {
      title: { type: 'title' },
      beds: { total: 'sum' },
      altitude: { key: 'facts.altitude' },
    },
  });

  assert.deepEqual(
    huts.columns.map((column) => column.keys),
    [['hut.title', 'title'], ['hut.beds', 'beds'], ['facts.altitude']],
  );
  assert.deepEqual(
    valuesOf(
      huts,
      {
        title: 'Glecksteinhütte',
        facts: { altitude: 2317 },
        hut: { beds: 72 },
      },
      'g.md',
    ),
    { title: 'Glecksteinhütte', beds: 72, altitude: 2317 },
  );
  assert.throws(
    () => valuesOf(huts, { title: 'X', hut: { bed: 3 } }, 'x.md'),
    /hut.bed is not a column of the huts table, only title, beds/,
  );
});

test('a template without from: lists every post on the front page', () => {
  const html = renderTable(
    readSpec('template: adventures\nview: all', templates, fail),
    {
      posts: [
        {
          id: 'walk',
          title: 'A walk',
          date: '2025-05-01T10:00:00.000Z',
          tags: ['hiking', 'switzerland'],
          facts: { distance: 12, ascent: 600, duration: '4:00' },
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
    /^<table data-sort="" data-filter="" data-list="" hidden=""/,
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

test("the package has core's tables, which a blog reads from it", () => {
  const pkg = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
  );

  assert.ok(pkg.files.includes('tables'), 'tables/ is in files');
});
