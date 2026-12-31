import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  exifOf,
  galleryOrder,
  photoName,
  photosTimes,
} from '../../lib/gallery.mjs';
import {
  coverFile,
  galleryFiles,
  readView,
  coreView,
} from '../../lib/views.mjs';

// Core's post: (posts/view.yaml)
const view = readView(
  'post',
  coreView().raw.post,
  'posts/view.yaml',
  undefined,
  'posts',
);

function post(...files) {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-gallery-'));

  mkdirSync(join(dir, 'gallery'));
  for (const file of files) writeFileSync(join(dir, 'gallery', file), '');

  return dir;
}

const named = (files) =>
  files.map(({ file, order, description }) => ({ file, order, description }));

test('no gallery folder, no gallery and no cover', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-'));

  assert.deepEqual(galleryFiles(view, dir), []);
  assert.equal(coverFile(view, dir), undefined);
});

test("core's gallery: the file names are the captions, numbered ones in order", () => {
  const dir = post(
    'Lunch.jpg',
    '10 - The way down.JPG',
    'cover - The ridge.avif',
    '01 - The start.jpeg',
    '3 - Half-way - up.jpg',
    'A notes.txt',
    '.DS_Store',
  );

  assert.deepEqual(named(galleryFiles(view, dir)), [
    { file: 'gallery/01 - The start.jpeg', order: 1, description: 'The start' },
    {
      file: 'gallery/3 - Half-way - up.jpg',
      order: 3,
      description: 'Half-way - up',
    },
    {
      file: 'gallery/10 - The way down.JPG',
      order: 10,
      description: 'The way down',
    },
    {
      file: 'gallery/cover - The ridge.avif',
      order: undefined,
      description: 'The ridge',
    },
    { file: 'gallery/Lunch.jpg', order: undefined, description: 'Lunch' },
  ]);
});

test("core's cover: the gallery's photo named cover, its alt text after it", () => {
  assert.deepEqual(
    named([
      coverFile(view, post('01 - The start.jpg', 'Cover - The ridge.JPG')),
    ]),
    [
      {
        file: 'gallery/Cover - The ridge.JPG',
        order: undefined,
        description: 'The ridge',
      },
    ],
  );
  assert.equal(coverFile(view, post('cover.png')).description, '');
  assert.equal(coverFile(view, post('01 - The start.jpg')), undefined);
});

test('a photo without a number goes where it was taken among the others', () => {
  const photos = [{ order: 1 }, { order: 2 }, {}, { order: 3 }, {}, {}];
  const times = [10, 20, 15, 30, undefined, 40];

  assert.deepEqual(galleryOrder(photos, times), [0, 2, 1, 3, 5, 4]);
});

test('a ? or # in a name is an error that names the file', () => {
  assert.throws(
    () => photoName('/blog/posts/a', 'gallery/Is it far?.jpg'),
    /Is it far\?\.jpg/,
  );
  assert.doesNotThrow(() => photoName('/blog/posts/a', 'gallery/01.jpg'));
});

test("a photo's GPS is where it was taken, none without", async () => {
  const photos = join(
    import.meta.dirname,
    '../fixtures/content/posts/01 - Adventures/2023-08-04-a-scramble/gallery',
  );

  assert.deepEqual(
    (await exifOf(join(photos, '01 - The first photo.jpg'))).position,
    [46.63687, 7.9778],
  );
  assert.equal(
    (await exifOf(join(photos, 'The third photo.jpg'))).position,
    undefined,
  );
});

test("a photo's time: the GPS's, or the camera's set right by the others", () => {
  const hour = 3600000;

  assert.deepEqual(
    photosTimes([
      { utc: 10 * hour, local: 11 * hour },
      { utc: 12 * hour, local: 13 * hour },
      // No GPS: the camera's clock, an hour ahead like on the others
      { local: 15 * hour },
      {},
    ]),
    [10 * hour, 12 * hour, 14 * hour, undefined],
  );
  assert.deepEqual(
    photosTimes([{ local: 15 * hour }]),
    [undefined],
    'nothing to tell the time zone by',
  );
});
