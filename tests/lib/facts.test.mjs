import { test } from 'node:test';
import assert from 'node:assert/strict';

import { factsOf } from '../../lib/facts.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { readView, readViews } from '../../lib/views.mjs';

const language = readLanguage('/nowhere', 'en');
const adventures = readViews('/nowhere').get('index');
const page = adventures.layouts.post;
const facts = (meta, view = adventures, layout = page) =>
  factsOf(view, layout, { id: 'a', ...meta }, 'posts/a/index.md', language);
const text = (html) => html.replace(/<[^>]*>/g, '');
const rows = (meta, ...more) =>
  facts(meta, ...more).rows.map(({ label, html }) => [label, text(html)]);

test("a post's page shows every key of its front matter, in its order, but the post's own", () => {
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
      ['Location', 'Grindelwald'],
      ['Distance', '53.0 km'],
      ['Altitude gain', '2783 m'],
      ['Duration', '9:09:32'],
      ['Position', '289'],
      ['Winner', '4:48:26'],
      ['Category position', '48'],
      ['Parking', 'Grimsel'],
    ],
    "the view's columns say how theirs look, a value the others",
  );
});

test('a key no column describes looks like its value', () => {
  const [, , , website, dates, list] = facts({
    price: 'CHF 173',
    finishers: 2.5,
    start: '6:30',
    website: 'https://example.com/race',
    day: '2025-08-22',
    huts: ['Gleckstein', 'Schreckhorn'],
  }).rows;

  assert.deepEqual(
    rows({ price: 'CHF 173', finishers: 2.5, start: '6:30' }),
    [
      ['Price', 'CHF 173'],
      ['Finishers', '2.5'],
      ['Start', '6:30:00'],
    ],
    'text, a number with its decimals, h:mm a duration',
  );
  assert.equal(
    website.html,
    '<a href="https://example.com/race">example.com</a>',
  );
  assert.equal(text(dates.html), '22 Aug 2025');
  assert.equal(list.html, 'Gleckstein, Schreckhorn');
});

test('the words to filter by link to the front page, the stars too', () => {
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

test('points and links are a type of their own', () => {
  const result = facts({
    points: [
      { name: 'Stechelberg', altitude: 910 },
      { name: 'Top', latitude: 46.5188, longitude: 7.82 },
    ],
    links: { Strava: 'https://www.strava.com/activities/1' },
  });

  assert.equal(text(result.rows[0].html), 'Stechelberg (910 m) → Top');
  assert.equal(
    result.rows[1].html,
    '<a href="https://www.strava.com/activities/1">Strava</a>',
  );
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

test("a detail layout's facts: are its rows, in its order, computed ones too", () => {
  const view = readView('races', {
    columns: {
      distance: { unit: 'km', decimals: 1 },
      ascent: { unit: 'm' },
      gradient: { compute: 'ascent / (distance * 10)', unit: '%', decimals: 1 },
    },
    layouts: { page: { as: 'detail', facts: ['gradient', 'distance'] } },
  });

  assert.deepEqual(
    rows({ distance: 10, ascent: 1000, price: 5 }, view, view.layouts.page),
    [
      ['Gradient', '10.0 %'],
      ['Distance', '10.0 km'],
    ],
    'the words of the races view',
  );
});

test('the numbers for the sidebar, as written', () => {
  const numbers = facts({
    rating: 5,
    distance: 12,
    ascent: 600,
    duration: '4:00',
    movingTime: '3:30',
  });

  delete numbers.rows;
  assert.deepEqual(numbers, {
    rating: 5,
    distance: 12,
    ascent: 600,
    duration: '4:00',
    movingTime: '3:30',
  });
  assert.equal(facts({ title: 'Only a title' }), undefined);
});

test("on a view's page, only the words the front page filters by link to it", () => {
  const views = readViews('/nowhere');
  const races = views.get('races');
  const [type, rating] = factsOf(
    races,
    races.layouts.race,
    { id: 'a', tags: ['race'], type: 'Trail', rating: 4 },
    'posts/a/index.md',
    language,
    views.get('index'),
  ).rows.filter((row) => ['type', 'rating'].includes(row.key));

  assert.equal(type.filter, undefined, 'the front page has no type');
  assert.equal(type.html, 'Trail');
  assert.deepEqual(rating.filter, { key: 'rating', values: ['★★★★☆'] });
});
