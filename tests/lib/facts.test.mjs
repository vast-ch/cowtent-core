import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { factsOf } from '../../lib/facts.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { textOf } from '../../lib/links.mjs';
import {
  fieldsOf,
  readSections,
  readView,
  scalesOf,
} from '../../lib/views.mjs';

const language = readLanguage('/nowhere', 'en');
// Core's view (posts/view.yaml), of a folder without its own
const [
  {
    post,
    lists: [home],
  },
] = readSections(join(import.meta.dirname, '../fixtures/content'));
const facts = (meta, view = post) =>
  factsOf(
    view,
    view.settings,
    { id: 'a', ...meta },
    'posts/a/index.md',
    language,
    home,
  );
const rows = (meta, ...more) =>
  facts(meta, ...more).rows.map(({ label, parts }) => [label, textOf(parts)]);

test("a post's page shows its date, every key of its front matter in its order but the post's own, then what's worked out from them", () => {
  assert.deepEqual(
    rows({
      title: 'E51',
      date: '2023-07-15',
      tags: ['race'],
      listed: false,
      location: 'Grindelwald',
      distance: 53.04,
      ascent: 2783,
      duration: '9:09:32',
      position: 289,
      winner: '4:48:26',
      'category-position': 48,
      Parking: '[Grimsel](https://example.com)',
    }),
    [
      ['Date', '15 Jul 2023'],
      ['Location', 'Grindelwald'],
      ['Distance', '53.0 km'],
      ['Ascent', '2,783 m'],
      ['Duration', '9:09:32'],
      ['Position', '289'],
      ['Winner', '4:48:26'],
      ['Category position', '48'],
      ['Parking', 'Grimsel'],
      ['Gradient', '5.2 %'],
      ['Pace', '10:22 /km'],
    ],
    "the view's columns say how theirs look, a value the others; no year or count of one",
  );
});

test('a key no field describes looks like its value', () => {
  const [, , , website, dates, list] = facts({
    fee: 'CHF 173',
    bib: 2.5,
    start: '6:30',
    website: 'https://example.com/race',
    day: '2025-08-22',
    huts: ['Gleckstein', 'Schreckhorn'],
  }).rows;

  assert.deepEqual(
    rows({ fee: 'CHF 173', bib: 2.5, start: '6:30' }),
    [
      ['Fee', 'CHF 173'],
      ['Bib', '2.5'],
      ['Start', '6:30:00'],
    ],
    'text, a number with its decimals, h:mm a duration',
  );
  assert.deepEqual(website.parts, [
    { tag: 'a', href: 'https://example.com/race', children: ['example.com'] },
  ]);
  assert.deepEqual(dates.parts, ['22 Aug 2025']);
  assert.deepEqual(list.parts, ['Gleckstein', ', ', 'Schreckhorn']);
});

test('the words the home filters by link to it, the stars too', () => {
  const [country, region, rating] = facts({
    country: 'Switzerland',
    region: ['Bern', 'Fribourg'],
    rating: 4,
  }).rows;

  assert.deepEqual(country.filter, { key: 'country', values: ['Switzerland'] });
  assert.deepEqual(region.filter, {
    key: 'region',
    values: ['Bern', 'Fribourg'],
  });
  assert.equal(rating.stars, 4);
  assert.deepEqual(rating.filter, { key: 'rating', values: ['★★★★☆'] });
});

test("points are the map's, not a row; links a type of their own", () => {
  const result = facts({
    points: [
      { name: 'Stechelberg', altitude: 910 },
      { name: 'Top', latitude: 46.5188, longitude: 7.82 },
    ],
    references: { Strava: 'https://www.strava.com/activities/1' },
  });

  assert.deepEqual(
    result.rows.map((row) => row.key),
    ['references'],
    'no row of points',
  );
  assert.deepEqual(result.rows[0].parts, [
    {
      tag: 'a',
      href: 'https://www.strava.com/activities/1',
      children: ['Strava'],
    },
  ]);
  assert.deepEqual(result.points[1], {
    name: 'Top',
    latitude: 46.5188,
    longitude: 7.82,
  });
});

test('a point needs both latitude and longitude, as degrees', () => {
  const at = (point) => () => facts({ points: [point] });

  assert.throws(
    at({ name: 'Top', latitude: 46.5 }),
    /posts\/a\/index\.md: points \[0\] needs both latitude and longitude, or neither \(Top\)/,
  );
  assert.throws(
    at({ name: 'Top', latitude: 146.5, longitude: 7.8 }),
    /points \[0\] latitude and longitude must be degrees/,
  );
});

test('a map that is no links has no way to show', () => {
  assert.throws(
    () => facts({ race: { date: '2025-08-22' } }),
    /race is a map: only links \(a label and its URL each\) show/,
  );
});

test("a post view's facts: are its rows, in its order, computed ones too", () => {
  const view = readView(
    'races',
    { facts: ['gradient', 'distance'] },
    undefined,
    undefined,
    'posts',
  );

  assert.deepEqual(
    rows({ distance: 10, ascent: 1000, price: 5 }, view),
    [
      ['Gradient', '10.0 %'],
      ['Distance', '10.0 km'],
    ],
    "every view's words",
  );
});

test('the numbers for the sidebar, as written', () => {
  const numbers = facts({
    rating: 5,
    distance: 12,
    ascent: 600,
    duration: '4:00',
  });

  delete numbers.rows;
  assert.deepEqual(numbers, {
    rating: 5,
    distance: 12,
    ascent: 600,
    duration: '4:00',
  });
  assert.equal(facts({ title: 'Only a title' }), undefined);
});

test('only the words the home filters by link to it', () => {
  const [location, rating] = facts({
    tags: ['race'],
    location: 'Zermatt',
    rating: 4,
  }).rows.filter((row) => ['location', 'rating'].includes(row.key));

  assert.equal(location.filter, undefined, 'the front page has no location');
  assert.deepEqual(location.parts, ['Zermatt']);
  assert.deepEqual(rating.filter, { key: 'rating', values: ['★★★★☆'] });
});

test("a field's format: can read more fields, which are no rows of their own", () => {
  // The racing folder, top's format: in core's site/facts.yaml
  const racing = readSections(
    join(import.meta.dirname, '../fixtures/content'),
  ).find((section) => section.id === 'racing').post;
  const race = { title: 'Sky', date: '2025-08-22', distance: 27 };

  assert.ok(racing.gallery, "index's gallery");
  assert.deepEqual(
    rows({ ...race, position: 50, finishers: 200 }, racing),
    [
      ['Date', '22 Aug 2025'],
      ['Distance', '27.0 km'],
      ['Top', '25 % (50 of 200)'],
    ],
    'where it came, in one fact where the top is',
  );
  assert.deepEqual(
    rows({ ...race, position: 50 }, racing),
    [
      ['Date', '22 Aug 2025'],
      ['Distance', '27.0 km'],
      ['Position', '50'],
    ],
    'without finishers, no top: the position as usual',
  );
});

test("a fact that can't be worked out, or read in its format, is none", () => {
  const listed = readView(
    'post',
    { facts: ['date', 'top', 'pace'] },
    'views/x.yaml',
    undefined,
    'posts',
  );

  assert.deepEqual(
    rows({ title: 'Sky', date: '2025-08-22', position: 50 }, listed),
    [['Date', '22 Aug 2025']],
    'no finishers, no time: no top, no pace',
  );
});

test('a text field in its format reads other fields; with one missing, none', () => {
  const view = readView(
    'post',
    { facts: ['date', 'place', 'country', 'location'] },
    'views/x.yaml',
    fieldsOf({
      title: { type: 'title' },
      date: { type: 'date' },
      country: { type: 'text' },
      region: { type: 'text' },
      location: { type: 'text' },
      place: {
        key: 'country',
        type: 'text',
        format: 'place(country, region, location)',
      },
    }),
    'posts',
  );
  const words = {
    ...language,
    messages: {
      ...language.messages,
      'formats.place': '{a} - {b} - {c}',
      'facts.place': 'Place',
    },
  };
  const placed = (meta) =>
    factsOf(
      view,
      view.settings,
      {
        id: 'a',
        title: 'Sky',
        date: '2025-08-22',
        country: 'Switzerland',
        ...meta,
      },
      'posts/a/index.md',
      words,
      home,
    ).rows.map(({ label, parts }) => [label, textOf(parts)]);

  assert.deepEqual(
    placed({ region: 'Valais', location: 'Zermatt' }),
    [
      ['Date', '22 Aug 2025'],
      ['Place', 'Switzerland - Valais - Zermatt'],
    ],
    'the fields it reads are no facts of their own',
  );
  assert.deepEqual(
    placed({ location: 'Belfast' }),
    [
      ['Date', '22 Aug 2025'],
      ['Country', 'Switzerland'],
      ['Location', 'Belfast'],
    ],
    'no region: no place, the others as they are',
  );
});

test("a number with a scale: has its table's colour, among the home's posts", () => {
  const posts = [10, 20, 30].map((distance, index) => ({
    id: `p${index}`,
    path: `posts/p${index}/index.md`,
    title: `P${index}`,
    date: `2025-0${index + 1}-01`,
    distance,
  }));
  const scales = scalesOf(home, posts);
  const scaled = (meta) =>
    factsOf(
      post,
      post.settings,
      { id: 'a', date: '2025-01-01', ...meta },
      'posts/a/index.md',
      language,
      home,
      scales,
    ).rows.map(({ key, scale }) => [key, scale]);

  assert.deepEqual(scaled({ distance: 20 }), [
    ['date', undefined],
    ['distance', 0.5],
  ]);
  assert.deepEqual(
    scaled({ distance: 10, location: 'Zermatt' }),
    [
      ['date', undefined],
      ['distance', 0],
      ['location', undefined],
    ],
    'the lowest 0, a text none',
  );
  assert.equal(
    facts({ distance: 20 }).rows.find(({ key }) => key === 'distance').scale,
    undefined,
    'without scales, no colour',
  );
});
