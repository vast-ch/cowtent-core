import { test } from 'node:test';
import assert from 'node:assert/strict';

import { factsOf } from '../../lib/facts.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { textOf } from '../../lib/links.mjs';
import { readPostViews, readView, readViews } from '../../lib/views.mjs';

const language = readLanguage('/nowhere', 'en');
const home = readViews('/nowhere').get('index');
const post = readPostViews('/nowhere').get('index');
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
      ['Altitude gain', '2783 m'],
      ['Duration', '9:09:32'],
      ['Position', '289'],
      ['Winner', '4:48:26'],
      ['Cat. position', '48'],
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
  const [type, rating] = facts({
    tags: ['race'],
    type: 'Trail',
    rating: 4,
  }).rows.filter((row) => ['type', 'rating'].includes(row.key));

  assert.equal(type.filter, undefined, 'the front page has no type');
  assert.deepEqual(type.parts, ['Trail']);
  assert.deepEqual(rating.filter, { key: 'rating', values: ['★★★★☆'] });
});
