import { test } from 'node:test';
import assert from 'node:assert/strict';

import { renderFeed, renderTemplate } from '../../lib/markdown.mjs';

const renderPage = async (markdown, options) =>
  (await renderTemplate(markdown, { view: () => undefined, ...options }))
    .template;
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  mapUrl,
  nearestRoute,
  pointAtTime,
  routeAtTime,
  filesOf,
  timeSpanOf,
  trackOf,
} from '../../lib/route.mjs';

const gpx = `<gpx><trk><trkseg>
  <trkpt lat="46.6322" lon="7.9012"/><trkpt lon="7.9922" lat="46.6511"/>
</trkseg></trk></gpx>`;
const language = {
  language: 'en',
  t: (key) =>
    ({
      'post.route.map': 'The route',
      'post.route.download': 'Download the GPX',
    })[key],
};
const options = {
  resolveAsset: (url) => `/assets/${url.slice(2)}`,
  readAsset: () => gpx,
  link: (id) => id,
  language,
};

test('the link is openstreetmap.org, centred on the track, as close as it fits', () => {
  assert.equal(
    mapUrl(gpx),
    'https://www.openstreetmap.org/#map=13/46.6416/7.9467',
  );
});

test('an embedded GPX is a map with a download link, a linked one a link', async () => {
  const page = await renderPage(
    '![Up the gully](./route.gpx)\n\nOr [only the file](./route.gpx).\n',
    options,
  );

  assert.match(
    page,
    /^<figure class="route"><div class="route-map not-prose[^"]*" data-track="\[\[46\.6322,7\.9012\],\[46\.6511,7\.9922\]\]" role="region" aria-label="Up the gully"><a href="https:\/\/www\.openstreetmap\.org\/#map=[^"]+">Up the gully<\/a><\/div>/,
  );
  assert.match(
    page,
    /<figcaption>Up the gully · <a href="\/assets\/route\.gpx" download>Download the GPX<\/a> · <a href="https:\/\/www\.openstreetmap\.org\/#map=[^"]+">openstreetmap\.org<\/a><\/figcaption><\/figure>/,
  );
  assert.match(
    page,
    /<p>Or <a href="\/assets\/route\.gpx">only the file<\/a>\.<\/p>/,
  );
});

test('the track for the map has at most 500 points, the last one kept', () => {
  const long = `<gpx>${Array.from(
    { length: 1201 },
    (_, index) => `<trkpt lat="${46 + index / 1e4}" lon="7.123456789"/>`,
  ).join('')}<wpt lat="47" lon="8"/></gpx>`;
  const track = trackOf(long);

  assert.ok(track.length <= 501, `${track.length} points`);
  assert.deepEqual(track[0], [46, 7.12346]);
  assert.deepEqual(track.at(-1), [46.12, 7.12346], 'not the waypoint');
});

test('the track keeps the elevation of the points that have one', () => {
  assert.deepEqual(
    trackOf(`<gpx><trk><trkseg>
      <trkpt lat="46.1" lon="7.1"><ele>652.4</ele><time>2024</time></trkpt>
      <trkpt lat="46.2" lon="7.2"/>
      <trkpt lat="46.3" lon="7.3"><ele> 1790.6 </ele></trkpt>
    </trkseg></trk></gpx>`),
    [
      [46.1, 7.1, 652],
      [46.2, 7.2],
      [46.3, 7.3, 1791],
    ],
  );
});

test('without words in the brackets the map is "The route"', async () => {
  assert.match(
    await renderPage('![](./route.gpx)', options),
    /aria-label="The route"/,
  );
});

test('the feed links the map instead', async () => {
  const feed = await renderFeed('![Up the gully](./route.gpx)', {
    ...options,
    resolveAsset: (url) => `https://blog.example.com/assets/${url.slice(2)}`,
  });

  assert.match(
    feed,
    /^<p><a href="https:\/\/www\.openstreetmap\.org\/#map=[^"]+">Up the gully<\/a> · <a href="https:\/\/blog\.example\.com\/assets\/route\.gpx" download>/,
  );
});

test("files(): a post's files by a regular expression on their paths, its named groups each's", () => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-routes-'));

  mkdirSync(join(dir, 'routes'));
  for (const file of [
    'routes/02 - The gully.gpx',
    'routes/10 - Down.gpx',
    'routes/1 - Up.gpx',
    'routes/route.gpx',
    'routes/notes.md',
    'embedded.gpx',
  ])
    writeFileSync(join(dir, file), '');

  const pattern = String.raw`^routes/(?:(?<order>\d+) - )?(?<description>.+)\.gpx$`;

  assert.deepEqual(filesOf(dir, pattern), [
    { file: 'routes/1 - Up.gpx', order: 1, description: 'Up' },
    { file: 'routes/02 - The gully.gpx', order: 2, description: 'The gully' },
    { file: 'routes/10 - Down.gpx', order: 10, description: 'Down' },
    { file: 'routes/route.gpx', order: undefined, description: 'route' },
  ]);
  assert.deepEqual(
    filesOf(dir, String.raw`^EMBEDDED\.(?<kind>gpx)$`, 'i'),
    [
      {
        file: 'embedded.gpx',
        kind: 'gpx',
        order: undefined,
        description: 'embedded',
      },
    ],
    'flags, any other group kept, the name without its folder and extension',
  );
});

test('a photo belongs to the route it was taken during, or the closest in time', () => {
  const hour = 3600000;
  const spans = [[8 * hour, 16 * hour], [32 * hour, 40 * hour], undefined];

  assert.equal(routeAtTime(spans, 12 * hour), 0, 'on the way');
  assert.equal(routeAtTime(spans, 19 * hour), 0, 'at the camp after it');
  assert.equal(routeAtTime(spans, 30 * hour), 1, 'breakfast before the next');
  assert.equal(routeAtTime(spans, 80 * hour), null, 'days later');
  assert.equal(routeAtTime([undefined], 12 * hour), null, 'no times');
  assert.deepEqual(
    timeSpanOf(
      '<trkpt><time>2019-04-20T09:58:54Z</time></trkpt><trkpt><time>2019-04-20T16:00:00Z</time></trkpt>',
    ),
    [Date.parse('2019-04-20T09:58:54Z'), Date.parse('2019-04-20T16:00:00Z')],
  );
  assert.equal(timeSpanOf('<trkpt lat="1" lon="2"/>'), undefined);
});

test('without times, a photo belongs to the closest route, if near', () => {
  const tracks = [
    [
      [46.6, 7.9],
      [46.61, 7.9],
    ],
    [
      [46.7, 7.9],
      [46.71, 7.9],
    ],
  ];

  assert.equal(nearestRoute(tracks, [46.7021, 7.9]), 1);
  assert.equal(nearestRoute(tracks, [47, 7.9]), null, 'far from both');
});

test('where on the track it was at a time', () => {
  const timed = `<trkpt lat="46.6" lon="7.9"><time>2019-04-20T10:00:00Z</time></trkpt>
    <trkpt lat="46.7" lon="8.1"><time>2019-04-20T12:00:00Z</time></trkpt>`;

  assert.deepEqual(
    pointAtTime(timed, Date.parse('2019-04-20T11:00:00Z')),
    [46.65, 8],
    'halfway between',
  );
  assert.deepEqual(
    pointAtTime(timed, Date.parse('2019-04-20T19:00:00Z')),
    [46.7, 8.1],
    'after it: the end',
  );
  assert.equal(pointAtTime('<trkpt lat="1" lon="2"></trkpt>', 0), undefined);
});
