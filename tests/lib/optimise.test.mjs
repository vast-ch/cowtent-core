import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import sharp from 'sharp';

import { exifOf } from '../../lib/gallery.mjs';
import {
  canReadHeic,
  optimise,
  simplify,
  simplifyGpx,
} from '../../lib/optimise.mjs';

const track = (count) =>
  `<?xml version="1.0"?><gpx><trk><name>Up &amp; down</name><trkseg>${Array.from(
    { length: count },
    (_, i) =>
      `<trkpt lat="${46 + i / 10000}" lon="${7 + Math.sin(i / 50) / 100}"><ele>${1000 + i}</ele><time>2024-07-20T05:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}Z</time><extensions><hr>140</hr></extensions></trkpt>`,
  ).join('')}</trkseg></trk></gpx>`;

test('a straight line is its two ends', () => {
  const line = [0, 1, 2, 3].map((i) => ({ lat: 46 + i / 1000, lon: 7 }));

  assert.deepEqual(simplify(line, 1), [line[0], line[3]]);
});

test('a long track keeps at most the limit, with elevation and time, without the extras', () => {
  const gpx = simplifyGpx(track(5000), 300);
  const points = gpx.match(/<trkpt /g).length;

  assert.ok(points <= 300 && points > 50, `${points} points`);
  assert.match(gpx, /<name>Up &amp; down<\/name>/);
  assert.match(
    gpx,
    /<trkpt lat="46" lon="7"><ele>1000<\/ele><time>2024-07-20T05:00:00Z<\/time><\/trkpt>/,
  );
  assert.doesNotMatch(gpx, /<hr>/);
});

test('a short track keeps every point', () => {
  assert.equal(simplifyGpx(track(20)).match(/<trkpt /g).length, 20);
});

test('a photo becomes AVIF covering 1600×1200, keeping where and when, the Markdown follows', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'optimise-'));
  const post = join(dir, 'posts', 'a');

  mkdirSync(join(post, 'gallery'), { recursive: true });
  const photo = join(post, 'gallery', '01 - A view.jpg');

  await sharp({
    create: {
      width: 4000,
      height: 3000,
      channels: 3,
      noise: { type: 'gaussian', mean: 128, sigma: 60 },
    },
  })
    .withExif({
      IFD0: { Make: 'Camera' },
      IFD2: {
        DateTimeOriginal: '2024:07:20 09:15:00',
        OffsetTimeOriginal: '+02:00',
      },
      IFD3: {
        GPSLatitudeRef: 'N',
        GPSLatitude: '46/1 30/1 0/1',
        GPSLongitudeRef: 'E',
        GPSLongitude: '7/1 45/1 0/1',
      },
    })
    .jpeg({ quality: 95 })
    .toFile(photo);
  writeFileSync(
    join(post, 'index.md'),
    'Look: ![A view](./gallery/01 - A view.jpg)\n',
  );
  writeFileSync(join(post, 'route.gpx'), track(5000));

  await optimise([photo, join(post, 'route.gpx')], {
    log: () => {},
    remove: (file) => rm(file),
  });

  const avif = join(post, 'gallery', '01 - A view.avif');
  const { width, height, format } = await sharp(avif).metadata();

  assert.equal(existsSync(photo), false);
  assert.deepEqual([format, width, height], ['heif', 1600, 1200]);
  assert.deepEqual((await exifOf(avif)).position, [46.5, 7.75]);
  assert.equal((await exifOf(avif)).local, Date.parse('2024-07-20T09:15:00Z'));
  assert.ok(
    readFileSync(join(post, 'route.gpx'), 'utf8').length <
      track(5000).length / 2,
  );
});

test(
  "an iPhone's HEIC becomes AVIF on a Mac, keeping where and when",
  { skip: !canReadHeic() && 'HEIC is read only on a Mac' },
  async () => {
    const post = mkdtempSync(join(tmpdir(), 'optimise-heic-'));
    const jpeg = join(post, 'photo.jpg');
    const heic = join(post, 'IMG_0001.HEIC');

    await sharp({
      create: {
        width: 4032,
        height: 3024,
        channels: 3,
        noise: { type: 'gaussian', mean: 128, sigma: 60 },
      },
    })
      .withExif({
        IFD2: { DateTimeOriginal: '2024:07:20 09:15:00' },
        IFD3: {
          GPSLatitudeRef: 'N',
          GPSLatitude: '46/1 30/1 0/1',
          GPSLongitudeRef: 'E',
          GPSLongitude: '7/1 45/1 0/1',
        },
      })
      .jpeg({ quality: 95 })
      .toFile(jpeg);
    execFileSync(
      '/usr/bin/sips',
      ['-s', 'format', 'heic', jpeg, '--out', heic],
      {
        stdio: 'ignore',
      },
    );
    await rm(jpeg);
    writeFileSync(join(post, 'index.md'), 'Look: ![A view](./IMG_0001.HEIC)\n');

    await optimise([heic], { log: () => {}, remove: (file) => rm(file) });

    const avif = join(post, 'IMG_0001.avif');
    const { width, height } = await sharp(avif).metadata();

    assert.equal(existsSync(heic), false);
    assert.deepEqual([width, height], [1600, 1200]);
    assert.deepEqual((await exifOf(avif)).position, [46.5, 7.75]);
    assert.match(
      readFileSync(join(post, 'index.md'), 'utf8'),
      /\(\.\/IMG_0001\.avif\)/,
    );
  },
);
