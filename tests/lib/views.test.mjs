import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { parse as parseYaml } from 'yaml';

import {
  fieldsOf,
  postViewOf,
  readFileSets,
  readSections,
  readView,
  coreView,
  viewDataOf,
  mapFiles,
  rowsOf,
  valuesOf,
} from '../../lib/views.mjs';
import { readLanguage } from '../../lib/language.mjs';
import {
  formatNumber,
  SEPARATOR,
  totalOf,
  withPattern,
} from '../../lib/table-format.mjs';

const language = readLanguage('/nowhere', 'en');
// Core's view (posts/view.yaml)
const core = coreView().raw;
// A race view's lists, as a blog writes them out
const raceLists = {
  'year-by-year': {
    as: 'table',
    sort: '-date',
    tabs: '-year',
    columns: [
      'title',
      'date',
      'rating',
      'distance',
      'ascent',
      'gradient',
      'duration',
      'top',
    ],
    filter: ['rating', 'distance', 'ascent', 'gradient', 'duration'],
  },
  stats: {
    as: 'bar-graph',
    group: 'year',
    sort: 'year',
    graphs: ['count', 'distance', 'ascent'],
  },
};
// Its settings, not its title and width, which are its page's
const listOf = (view, name) => {
  const list = { ...view.lists[name] };

  delete list.title;
  delete list.width;

  return list;
};
// The races among the posts below, as if in a folder of their own
const templates = {
  index: listOf(core, 'all'),
  'year-by-year': { ...raceLists['year-by-year'], where: { tags: 'race' } },
  stats: { ...raceLists.stats, where: { tags: 'race' } },
};
const fail = (message) => {
  throw new Error(message);
};
// A list: one of `lists` by its view:, index without one, the rest of the
// source over its settings (tabs: null takes its tabs away)
function readSpec(source, lists = templates) {
  const { view = 'index', ...own } = parseYaml(source) ?? {};

  if (!lists[view]) fail(`no list ${view}`);

  const raw = { ...lists[view], ...own };

  if (own.tabs === null) {
    delete raw.tabs;
    if (own.tab === undefined) delete raw.tab;
  }

  return readView(view, raw);
}
const races = readSpec('view: year-by-year');
// Core's post: (posts/view.yaml)
const postView = readView(
  'post',
  core.post,
  'posts/view.yaml',
  undefined,
  'posts',
);
// A view of its own fields, not site/facts.yaml's
const own = (name, fields, raw = {}) =>
  readView(name, raw, `views/lists/${name}.yaml`, fieldsOf(fields));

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
    country: 'Switzerland',
    price: 'CHF 150',
    winner: '3:30:00',
    position: 50,
    finishers: 200,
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
    country: 'Norway',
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
    country: 'Italy',
    rating: 4,
  },
  {
    id: 'hike',
    path: 'posts/hike/index.md',
    title: 'A hike',
    date: '2024-01-01',
  },
];

const dataOf = (spec, options = {}) =>
  viewDataOf(spec, { posts, language, ...options });
const table = (source, lists = templates, options) =>
  dataOf(readSpec(source, lists), options);
const rowOf = (view, post) => view.data.rows.find((row) => row.post === post);

test('a post has its values, read and worked out', () => {
  const values = valuesOf(races, posts[0]);

  assert.equal(values.date, '2025-08-22');
  assert.equal(values.year, 2025);
  assert.equal(values.country, 'Switzerland');
  assert.equal(values.duration, 360);
  assert.equal(values.pace, 360 / 27);
  assert.equal(values.top, 25);
  assert.deepEqual(values.price, { amount: 150, currency: 'CHF' });
  assert.ok(Math.abs(values.gradient - 3000 / 270) < 1e-9);
  assert.equal(
    valuesOf(postView, posts[0]).winner,
    210,
    "a post's page's columns",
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
    valuesOf(races, post({ country: 'Swizerland' })).country,
    'Swizerland',
    'a text takes any value: a typo is one more in the filter',
  );
  assert.throws(
    () => valuesOf(races, post({ position: 'third' })),
    /position must be a plain number/,
  );
  assert.throws(
    () => valuesOf(postView, post({ winner: '3h' })),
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
  assert.deepEqual(ids({ where: { country: 'Italy' } }), ['plan']);
  assert.deepEqual(ids({ where: { country: ['Switzerland', 'Norway'] } }), [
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

test('a view block is a table to sort and filter, its title opening its post, totals on its columns', () => {
  const view = table(
    'view: year-by-year\ntabs: null\nwhere: { country: [Switzerland, Norway] }\ncolumns: [title, date, distance, ascent, duration]',
  );
  const [title, date, distance] = view.data.columns;

  assert.equal(view.as, 'table');
  assert.equal(title.link, true, 'a title opens its post');
  assert.equal(date.link, undefined, 'no other field does');
  assert.deepEqual(
    distance,
    {
      id: 'distance',
      kind: 'number',
      format: 'number',
      pattern: '{a, number, ::.0} km',
      total: 'sum',
      multiple: false,
      filter: 'choices',
      ranges: ['< 30.0 km', '> 30.0 km'],
      link: undefined,
    },
    'a number with filter: true filters by ranges, worked out here',
  );
  assert.deepEqual(rowOf(view, 'sky').text.slice(0, 5), [
    'Sky',
    '22 Aug 2025',
    '27.0 km',
    '3,000 m',
    '6:00:00',
  ]);
  assert.deepEqual(rowOf(view, 'sky').values.slice(0, 5), [
    'Sky',
    '2025-08-22',
    '27',
    '3000',
    '360',
  ]);
  // Then the Filter's fields it doesn't show, the tags first: filtered
  // by, not drawn
  assert.deepEqual(
    view.data.columns.slice(5).map(({ id, hidden }) => [id, hidden]),
    [
      ['tags', true],
      ['rating', true],
      ['gradient', true],
    ],
  );
  assert.equal(
    view.data.columns.slice(0, 5).some(({ hidden }) => hidden),
    false,
    'its columns are drawn',
  );
  assert.equal(rowOf(view, 'sky').ranges[2], '< 30.0 km');
  assert.equal(rowOf(view, 'ultra').ranges[2], '> 30.0 km');
});

test('a view with tabs: a tab a value of a column, which leaves the table', () => {
  const view = table(
    'view: year-by-year\nwhere: { country: [Switzerland, Norway] }',
  );

  assert.deepEqual(
    view.data.tabs,
    {
      values: ['2025', '2024'],
      label: 'Year',
      id: 'year',
    },
    'the newest first',
  );
  assert.equal(rowOf(view, 'sky').tab, '2025');
  assert.equal(rowOf(view, 'ultra').tab, '2024');
  assert.ok(!view.data.headers.includes('Year'), 'no column of its own');
  assert.deepEqual(
    table('view: year-by-year\ntabs: country').data.tabs.values,
    ['Italy', 'Norway', 'Switzerland'],
  );
});

test('a list a page at a time: per-page:, a whole number, a list only', () => {
  const list = (more) => readSpec(`view: index\n${more}`);

  assert.equal(list('per-page: 3').settings['per-page'], 3);
  assert.throws(() => list('per-page: 0'), /per-page: is how many posts/);
  assert.throws(() => list('per-page: ten'), /per-page: is how many posts/);
  assert.throws(
    () => readSpec('view: year-by-year\nper-page: 10'),
    /per-page: is for a list, as: list/,
  );
});

test('a view grouped by a column has a row a value, with the totals', () => {
  const totals = {
    totals: {
      group: 'year',
      sort: '-year',
      columns: ['year', 'count', 'distance', 'ascent', 'price'],
    },
  };
  const view = table(
    'view: totals\nwhere: { country: [Switzerland, Norway] }',
    totals,
  );
  const { rows, columns } = view.data;

  assert.equal(rows.length, 2);
  assert.deepEqual(rows[0].text.slice(0, 3), ['2025', '1', '27.0 km']);
  assert.equal(rows[1].text[0], '2024');
  assert.ok(
    !table('view: totals\ncolumns: [distance]', totals).data.headers.includes(
      'Count',
    ),
    'no count unless its columns have count',
  );
  assert.equal(
    columns[4].pattern,
    '{a, number, ::precision-integer} CHF',
    'the currency of every price',
  );
  assert.equal(columns[4].total, 'sum');
});

test("as: bar-graph is the charts' data, no table", () => {
  const view = table('view: stats');

  assert.equal(view.as, 'bar-graph');

  const { labels, charts } = view.graph;

  assert.deepEqual(labels.slice(0, 2), ['2024', '2025'], 'the oldest first');
  assert.strictEqual(charts[0].values.length, labels.length);
  assert.strictEqual(charts[1].title, 'Distance', 'its bars read by format');
  assert.match(
    charts[1].label,
    /^Distance: 2024 [\d.]+ km/,
    'what it says to a screen reader',
  );
  assert.throws(
    () => readView('g', { as: 'bar-graph', graphs: ['distance'] }),
    /as: bar-graph draws a group:/,
  );
  assert.throws(
    () =>
      readView('g', { as: 'bar-graph', group: 'year', columns: ['distance'] }),
    /as: bar-graph has graphs:/,
  );
  assert.throws(
    () => readView('g', { as: 'chart', columns: ['distance'] }),
    /as: is table \(the default\), list, map, bar-graph or scatter-graph, got "chart"/,
  );
});

test('a mistake in a list says what it is', () => {
  assert.throws(
    () => readSpec('view: year-by-year\nlayout: all'),
    /unknown layout/,
    'a list is one way of showing posts',
  );
  assert.throws(
    () => readSpec('view: year-by-year\nlinks: { title: race }'),
    /unknown links/,
    'a title opens its post, nothing else is a link',
  );
  assert.throws(
    () => readSpec('view: year-by-year\nsort: speed'),
    /sort: there is no field speed/,
  );
  assert.throws(
    () => readSpec('view: year-by-year\nlimit: 3'),
    /unknown limit/,
  );
});

test('a mistake in a view says where', () => {
  const view = (raw) => readView('t', raw, 'posts/T/view.yaml');

  assert.throws(
    () => view({ columns: ['speed'] }),
    /posts\/T\/view.yaml: columns: there is no field speed in site\/facts.yaml/,
  );
  assert.throws(
    () => view({ columns: ['distance'], filter: ['speed'] }),
    /filter: there is no field speed in site\/facts.yaml/,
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
    /has unknown facts/,
    "facts: is a post view's",
  );
  assert.throws(
    () => view({ columns: ['distance'], group: 'b' }),
    /group: there is no field b/,
  );
});

test('a mistake in site/facts.yaml says which field', () => {
  const data = (map) => fieldsOf(map);

  assert.equal(
    data({ a: null })[0].type,
    'number',
    'a field with nothing under it is a number',
  );
  assert.throws(
    () => data({ a: { key: 'x', label: 'A' } }),
    /site\/facts.yaml: a has unknown label/,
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

test("a folder's own view, its blog's own fields over core's", () => {
  const blog = mkdtempSync(join(tmpdir(), 'cowtent-'));

  mkdirSync(join(blog, 'site'));
  mkdirSync(join(blog, 'posts', 'Huts', '2024-06-01-a'), { recursive: true });
  writeFileSync(join(blog, 'posts', 'Huts', '2024-06-01-a', 'index.md'), '');
  writeFileSync(
    join(blog, 'site', 'facts.yaml'),
    'kind: { type: text }\nbeds: { total: sum }\ndistance: { format: mi }\n',
  );
  writeFileSync(
    join(blog, 'posts', 'Huts', 'view.yaml'),
    'post: {}\nlists:\n  huts:\n    where: { kind: run }\n    columns: [title, beds, distance]\n',
  );

  const [{ lists }] = readSections(blog);
  const field = (id) => lists[0].columns.find((c) => c.id === id);

  assert.deepEqual(lists[0].where, { kind: 'run' });
  assert.deepEqual(lists[0].settings.columns, ['title', 'beds', 'distance']);
  assert.equal(field('beds').total, 'sum', "the blog's own field");
  assert.equal(field('distance').format.name, 'mi', "in the place of core's");
  assert.equal(field('title').type, 'title', "core's");
});

test('numbers read the same in the build and in the browser', () => {
  assert.equal(
    formatNumber(12345.5, { pattern: '{a, number, ::.0} km' }, 'en-GB'),
    '12,345.5 km',
  );
  assert.equal(
    formatNumber(405.82, { format: 'duration' }, 'en-GB'),
    '6:45:49',
  );
  assert.equal(
    formatNumber(14.97, { format: 'pace', pattern: '{a} /km' }, 'en-GB'),
    '14:58 /km',
  );
  assert.equal(formatNumber(2025, {}, 'en-GB'), '2025', 'a year');
  assert.equal(
    formatNumber(
      4020,
      { pattern: '{a, number, ::precision-integer} m' },
      'en-GB',
    ),
    '4,020 m',
  );
  assert.equal(formatNumber(12345, {}, 'en-GB'), '12,345');
  assert.equal(
    formatNumber(
      4.98,
      { pattern: '{a, number, ::precision-integer} km' },
      'en-GB',
    ),
    '5 km',
    'as its skeleton says',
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
  const view = table('view: year-by-year\ncolumns: [title, price]', templates, {
    posts: mixed,
  });
  const price = view.data.columns[1];

  assert.equal(price.pattern, undefined);
  assert.equal(price.total, undefined);
  assert.equal(rowOf(view, 'uk').text[1], '99 GBP', 'each price in its own');
});

test('a column with scale: is coloured between the lowest and the highest of every row', () => {
  const view = table(
    'view: year-by-year\ntabs: null\ncolumns: [title, distance, ascent, price]',
  );

  assert.equal(rowOf(view, 'sky').scales[1], 0, 'the shortest of every race');
  assert.equal(rowOf(view, 'ultra').scales[1], 1);
  assert.equal(rowOf(view, 'sky').scales[2], 1, 'its own column');
  assert.equal(rowOf(view, 'ultra').scales[2], 0.62);
  assert.equal(rowOf(view, 'sky').scales[3], undefined, 'no scale: no colour');

  const down = own(
    't',
    { name: { key: 'title', type: 'title' }, position: { scale: 'down' } },
    { columns: ['name', 'position'] },
  );

  assert.equal(
    rowOf(
      dataOf(down, {
        posts: [
          { id: 'a', path: 'a.md', title: 'A', position: 50 },
          { id: 'b', path: 'b.md', title: 'B', position: 100 },
        ],
      }),
      'a',
    ).scales[1],
    1,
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
    'lists:\n  year-by-year:\n    facts:\n      ascent: Höhenmeter\n    values:\n      country:\n        Norway: Norwegen\n',
  );

  const german = readLanguage(blog, 'de');
  const view = table(
    'view: year-by-year\ncolumns: [title, country, distance, ascent]',
    templates,
    { language: german },
  );

  assert.ok(view.data.headers.includes('Lauf'), "the core's German");
  assert.ok(view.data.headers.includes('Distanz'));
  assert.ok(view.data.headers.includes('Höhenmeter'), "the blog's own word");
  assert.equal(
    rowOf(view, 'ultra').text[1],
    'Norwegen',
    "a text's value, worded",
  );
  assert.equal(rowOf(view, 'sky').text[1], 'Switzerland', 'else as it is');

  const trips = own(
    'trips',
    { name: { key: 'title', type: 'title' }, km: null, kind: { type: 'text' } },
    { columns: ['name', 'km', 'kind'] },
  );

  const plain = dataOf(trips, {
    posts: [{ id: 'a', path: 'a.md', title: 'A', km: 3, kind: 'hut' }],
  });

  assert.deepEqual(
    plain.data.headers,
    ['name', 'km', 'kind'],
    'no words: its id',
  );
  assert.equal(rowOf(plain, 'a').text[2], 'hut', 'or value');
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

test("core's index list: every post of its folder, listed: false too, as the theme lists them", () => {
  const view = dataOf(readSpec(''), {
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
  });

  assert.equal(
    view.as,
    'list',
    'drawn as the theme lists posts, not as a table',
  );
  assert.deepEqual(
    view.data.rows.map((row) => row.post),
    ['race', 'gear', 'walk'],
    'newest first',
  );

  const tags = view.data.headers.indexOf('Tags');

  assert.equal(
    view.data.columns[tags].multiple,
    true,
    'tags: several values a cell',
  );
  assert.equal(rowOf(view, 'walk').text[tags], 'Hiking, Switzerland');
  assert.equal(
    rowOf(view, 'walk').values[tags],
    `Hiking${SEPARATOR}Switzerland`,
    'filtered by each tag',
  );
});

test("the package has core's posts/view.yaml, which a blog reads from it", () => {
  const pkg = JSON.parse(
    readFileSync(join(import.meta.dirname, '../../package.json'), 'utf8'),
  );

  assert.ok(pkg.files.includes('posts'), 'posts/ is in files');
});
test('a post view is its facts, map, gallery and cover', () => {
  assert.throws(
    () => readView('p', { columns: ['title'] }, undefined, undefined, 'posts'),
    /p\/view.yaml: has unknown columns/,
  );
});

test("a view.yaml is over its parent folder's, up to posts/, over core's", () => {
  const blog = mkdtempSync(join(tmpdir(), 'cowtent-'));
  const huts = join(blog, 'posts', 'Huts');
  const write = (file, text) => {
    mkdirSync(join(huts, '2024-06-01-a'), { recursive: true });
    writeFileSync(join(huts, '2024-06-01-a', 'index.md'), '');
    writeFileSync(join(blog, 'posts', file), text);
  };

  write('Huts/view.yaml', 'post: { facts: [date] }\n');
  let [section] = readSections(blog);

  assert.deepEqual(section.post.settings.facts, ['date']);
  assert.ok(section.post.gallery, "core's gallery");
  assert.deepEqual(
    section.lists.map(({ name }) => name),
    Object.keys(core.lists),
    "core's lists",
  );

  write('view.yaml', 'lists:\n  big:\n    as: table\n');
  [section] = readSections(blog);
  assert.deepEqual(
    section.lists.map(({ name }) => name),
    ['big'],
    "posts/view.yaml's",
  );
  assert.deepEqual(section.post.settings.facts, ['date'], 'its own');

  write('Huts/2024-06-01-a/view.yaml', 'post: { facts: [distance] }\n');
  [section] = readSections(blog);
  assert.deepEqual(
    postViewOf(
      [section],
      { section: 'huts' },
      join(huts, '2024-06-01-a', 'index.md'),
    ).settings.facts,
    ['distance'],
    "a post's own",
  );
  assert.deepEqual(
    postViewOf([section], { section: 'huts' }, join(huts, 'b', 'index.md'))
      .settings.facts,
    ['date'],
    "the others' its folder's",
  );

  write('Huts/2024-06-01-a/view.yaml', 'lists: {}\n');
  assert.throws(() => readSections(blog), /a post's view.yaml has only post:/);
  write('Huts/2024-06-01-a/view.yaml', '{}\n');
  write('Huts/view.yaml', 'extends: races\n');
  assert.throws(
    () => readSections(blog),
    /Huts\/view.yaml: has unknown extends, a view has post: and lists:/,
  );
});
test("map: a post's page's routes, a set of site/files.yaml by its name", () => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-'));

  for (const file of ['route.gpx', 'race.gpx', 'x.jpg']) {
    writeFileSync(join(dir, file), '');
  }

  const sets = {
    'race-files': { match: '^race\\.gpx$' },
    'all-files': { match: '.*' },
  };
  const post = (raw) => readView('r', raw, undefined, undefined, 'posts', sets);

  assert.deepEqual(mapFiles(post({ map: 'race-files' }), dir), [
    { file: 'race.gpx', order: undefined, description: 'race' },
  ]);
  assert.deepEqual(
    mapFiles(post({ map: 'all-files' }), dir).map(({ file }) => file),
    ['race.gpx', 'route.gpx'],
    'only GPX files',
  );
  assert.deepEqual(mapFiles(post({}), dir), []);
  assert.deepEqual(
    readView('r', { map: 'map-files' }, undefined, undefined, 'posts').map,
    {
      match: '^routes/(?:(?<order>\\d+) - )?(?<description>.+)\\.gpx$',
      flags: undefined,
    },
    "core's sets without the blog's",
  );
  assert.throws(
    () => readView('r', { as: 'table', map: 'map-files' }),
    /has unknown map/,
    "map: is a post view's",
  );
  assert.throws(
    () => post({ map: 'routes' }),
    /map: there is no routes in site\/files.yaml, only race-files, all-files/,
  );
  assert.throws(
    () => readView('r', { width: '5xl' }),
    /has unknown width/,
    'a view fills the room its page gives it',
  );
});

test("site/files.yaml: sets of files, the blog's over core's, checked", () => {
  const blog = mkdtempSync(join(tmpdir(), 'files-'));
  const write = (text) => {
    mkdirSync(join(blog, 'site'), { recursive: true });
    writeFileSync(join(blog, 'site', 'files.yaml'), text);
  };

  write(
    'map-files: { match: "^tracks/.+\\\\.gpx$" }\npanorama-files: { match: "^pano/", flags: i }\n',
  );
  assert.deepEqual(readFileSets(blog)['map-files'], {
    match: '^tracks/.+\\.gpx$',
    flags: undefined,
  });
  assert.deepEqual(readFileSets(blog)['panorama-files'], {
    match: '^pano/',
    flags: 'i',
  });
  assert.ok(
    readFileSets(blog)['gallery-files'],
    "core's the blog doesn't have",
  );
  write('map-files: { match: "(" }\n');
  assert.throws(
    () => readFileSets(blog),
    /site\/files.yaml: map-files: Invalid regular expression/,
  );
  write('map-files: { pattern: "x" }\n');
  assert.throws(() => readFileSets(blog), /map-files: has unknown pattern/);
});

test("a field's format: is a format's name, the fields it reads in ()", () => {
  const field = (map, id) => fieldsOf(map).find((one) => one.id === id);

  assert.deepEqual(
    field({ distance: { format: 'km' } }, 'distance').format.fields,
    ['distance'],
    'the field itself, {a}',
  );
  assert.deepEqual(
    field(
      {
        position: null,
        finishers: null,
        top: {
          compute: 'position / finishers * 100',
          format: 'top(top, position, finishers)',
        },
      },
      'top',
    ).format.fields,
    ['top', 'position', 'finishers'],
  );
  assert.throws(
    () =>
      fieldsOf({
        position: null,
        standing: { format: 'of(position, starters)' },
      }),
    /standing: format: there is no field starters/,
  );
  assert.throws(
    () => fieldsOf({ position: { format: 'of(position' } }),
    /position: format: is a format's name/,
  );
  assert.throws(
    () => fieldsOf({ distance: { unit: 'km' } }),
    /distance has unknown unit/,
  );
});

test('numbers in their format: {a} {b}..., none when one has no value', () => {
  assert.equal(
    withPattern('{a} % ({b} of {c})', ['18', '128', '230']),
    '18 % (128 of 230)',
  );
  assert.equal(withPattern('{a} % ({b} of {c})', ['38']), undefined);
  assert.equal(withPattern(undefined, ['27']), '27');
});

test('as: map pins the places its pins: say, those with latitude and longitude', () => {
  const placed = [
    {
      id: 'sky',
      path: 'posts/sky/index.md',
      title: 'Sky',
      date: '2025-08-22',
      tags: ['race'],
      points: [
        { name: 'Start', latitude: 46.02, longitude: 7.75 },
        { name: 'Somewhere' },
        { name: 'Finish', latitude: 46.1, longitude: 7.8 },
      ],
    },
    {
      id: 'none',
      path: 'posts/none/index.md',
      title: 'None',
      date: '2025-01-01',
    },
  ];

  const map = table(
    'view: year-by-year\ntabs: null\nas: map\npins: [points]',
    templates,
    { posts: placed },
  );

  assert.equal(map.as, 'map');
  assert.deepEqual(
    map.data.rows.map((row) => row.post),
    ['sky'],
    "a list's rows, for its Filter",
  );
  assert.deepEqual(
    {
      pins: map.pins,
    },
    {
      pins: [
        { post: 'sky', label: 'Sky', latitude: 46.02, longitude: 7.75 },
        { post: 'sky', label: 'Sky', latitude: 46.1, longitude: 7.8 },
      ],
    },
    'every place with latitude and longitude',
  );
  assert.deepEqual(
    table(
      'view: year-by-year\ntabs: null\nas: map\npins: ["points[0]"]',
      templates,
      { posts: placed },
    ).pins.map((pin) => pin.latitude),
    [46.02],
    'the first',
  );
  assert.deepEqual(
    table(
      'view: year-by-year\ntabs: null\nas: map\npins: ["points[-1]"]',
      templates,
      { posts: placed },
    ).pins.map((pin) => pin.latitude),
    [46.1],
    'the last',
  );
  assert.throws(
    () => readSpec('view: year-by-year\ntabs: null\npins: [points]'),
    /as: map has pins:, the places on the way it pins, and only it/,
  );
  assert.throws(
    () => readSpec('view: year-by-year\ntabs: null\nas: map'),
    /as: map has pins:/,
  );
  assert.throws(
    () => readSpec('view: year-by-year\ntabs: null\nas: map\npins: [distance]'),
    /pins: distance is no type: points field/,
  );
});

test("a map's colour: is its pins' place on that field's scale, the table's", () => {
  const race = (id, distance) => ({
    id,
    path: `posts/${id}/index.md`,
    title: id,
    date: '2025-01-01',
    tags: ['race'],
    distance,
    points: [{ name: 'Start', latitude: 46, longitude: 7 }],
  });
  const map = (more) =>
    table(
      `view: year-by-year\ntabs: null\nas: map\npins: [points]\n${more}`,
      templates,
      {
        posts: [race('short', 10), race('long', 30)],
      },
    );

  assert.deepEqual(
    map('colour: distance').pins.map((pin) => pin.scale),
    [0, 1],
    'green the shortest, red the longest',
  );
  assert.equal(map('').pins[0].scale, undefined, 'without colour:, none');
  assert.throws(
    () =>
      readSpec(
        'view: year-by-year\ntabs: null\nas: map\npins: [points]\ncolour: title',
      ),
    /colour: title has no scale:/,
  );
});

test('as: scatter-graph is a dot a post, at its x: and y:, coloured by its colour:', () => {
  const race = (id, date, distance, duration) => ({
    id,
    path: `posts/${id}/index.md`,
    title: id,
    date,
    tags: ['race'],
    distance,
    ascent: distance * 50,
    ...(duration && { duration }),
  });
  const scatter = (more) =>
    table(
      `view: year-by-year\ntabs: null\nas: scatter-graph\nx: gradient\ny: pace\n${more}`,
      templates,
      {
        posts: [
          race('a', '2024-05-01', 10, '1:00'),
          race('b', '2025-05-01', 20, '3:00'),
          race('c', '2025-06-01', 30),
        ],
      },
    );
  const view = scatter('size: distance\ncolour: year');

  assert.equal(view.as, 'scatter-graph');
  assert.ok(view.data.rows.length > 0, 'its Filter and tabs, a list');

  const { x, y, size, points, groups, label } = view.scatter;

  assert.deepEqual(
    points.map(({ post, x, y, size, group }) => [post, x, y, size, group]),
    [
      ['b', 5, 9, 20, 1],
      ['a', 5, 6, 10, 0],
    ],
    'only the posts with both, in its sort:, a year a group',
  );
  assert.deepEqual(groups, ['2024', '2025'], 'the years with a dot, in order');
  assert.equal(x.title, 'Gradient');
  assert.equal(y.format.format, 'pace');
  assert.equal(y.reverse, undefined);
  assert.equal(
    scatter('').scatter.x.reverse,
    undefined,
    'an axis the lowest first',
  );
  assert.equal(size.title, 'Distance');
  assert.match(
    label,
    /^Pace \/ Gradient: b 5\.0 %, 9:00 \/km; a 5\.0 %, 6:00 \/km$/,
  );
  assert.deepEqual(
    scatter('colour: distance').scatter.points.map((point) => point.scale),
    [0.5, 0],
    'a field with a scale: as its table colours it, over every post',
  );
  assert.equal(scatter('').scatter.groups, undefined, 'without colour:, none');
  assert.throws(
    () =>
      readSpec(
        'view: year-by-year\ntabs: null\nas: scatter-graph\nx: gradient',
      ),
    /as: scatter-graph has x: and y:/,
  );
  assert.throws(
    () =>
      readSpec(
        'view: year-by-year\ntabs: null\nas: scatter-graph\nx: title\ny: pace',
      ),
    /x: title is no number/,
  );
  assert.throws(
    () => readSpec('view: year-by-year\ntabs: null\nx: gradient'),
    /x: is for a scatter graph/,
  );
  assert.equal(
    table(
      'view: year-by-year\ntabs: null\nas: scatter-graph\nx: gradient\ny: -pace',
    ).scatter.y.reverse,
    true,
    'with a -, the other way round: the fastest at the top',
  );
});
