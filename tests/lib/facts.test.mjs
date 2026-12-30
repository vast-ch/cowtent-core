import { test } from 'node:test';
import assert from 'node:assert/strict';

import { factsOf } from '../../lib/facts.mjs';
import { readLanguage } from '../../lib/language.mjs';
import { htmlOf } from '../../lib/links.mjs';
import { readView, readViews } from '../../lib/views.mjs';

const language = readLanguage('/nowhere', 'en');
const views = readViews('/nowhere');
const adventure = views.get('adventure');
const facts = (meta, view = adventure) =>
  factsOf(
    view,
    view.settings,
    { id: 'a', ...meta },
    'posts/a/index.md',
    language,
    views.get('adventures'),
  );
const text = (html) => html.replace(/<[^>]*>/g, '');
const rows = (meta, ...more) =>
  facts(meta, ...more).rows.map(({ label, parts }) => [
    label,
    text(htmlOf(parts)),
  ]);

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
      ['Cat. position', '48'],
      ['Parking', 'Grimsel'],
    ],
    "the view's columns say how theirs look, a value the others",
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
  assert.equal(
    htmlOf(website.parts),
    '<a href="https://example.com/race">example.com</a>',
  );
  assert.equal(text(htmlOf(dates.parts)), '22 Aug 2025');
  assert.equal(htmlOf(list.parts), 'Gleckstein, Schreckhorn');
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

test('points and links are a type of their own', () => {
  const result = facts({
    points: [
      { name: 'Stechelberg', altitude: 910 },
      { name: 'Top', latitude: 46.5188, longitude: 7.82 },
    ],
    references: { Strava: 'https://www.strava.com/activities/1' },
  });

  assert.equal(text(htmlOf(result.rows[0].parts)), 'Stechelberg (910 m) → Top');
  assert.equal(
    htmlOf(result.rows[1].parts),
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

test("a detail view's facts: are its rows, in its order, computed ones too", () => {
  const view = readView('races', {
    as: 'detail',
    facts: ['gradient', 'distance'],
  });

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

test("on a race's page, only the words the home filters by link to it", () => {
  const views = readViews('/nowhere');
  const race = views.get('race');
  const [type, rating] = factsOf(
    race,
    race.settings,
    { id: 'a', tags: ['race'], type: 'Trail', rating: 4 },
    'posts/a/index.md',
    language,
    views.get('adventures'),
  ).rows.filter((row) => ['type', 'rating'].includes(row.key));

  assert.equal(type.filter, undefined, 'the front page has no type');
  assert.equal(htmlOf(type.parts), 'Trail');
  assert.deepEqual(rating.filter, { key: 'rating', values: ['★★★★☆'] });
});
