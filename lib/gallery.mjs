import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import exifr from 'exifr';
import sharp from 'sharp';

import { tiffOf } from './optimise.mjs';

/**
 * A photo's name in a post (a gallery's or a cover, by a view's set of site/files.yaml,
 * lib/views.mjs): the bundler reads ? and # in an import as the start of
 * a query
 */
export function photoName(postDir, file) {
  if (/[?#]/.test(file)) {
    throw new Error(
      `${join(postDir, file)}: a photo's name can't have a ? or #, rename it`,
    );
  }
}

/**
 * The order of a gallery's photos ({ order } each, from site/files.yaml, and
 * their times, photosTimes): the numbered ones by their number, then each
 * of the others where it was taken among them, before the first one
 * taken after it; the ones without a time last. Their indexes.
 */
export function galleryOrder(photos, times) {
  const indexes = photos.map((_, index) => index);
  const order = indexes.filter((index) => photos[index].order !== undefined);
  const others = indexes.filter((index) => photos[index].order === undefined);

  for (const index of others
    .filter((other) => times[other] !== undefined)
    .sort((a, b) => times[a] - times[b])) {
    const later = order.findIndex(
      (other) => times[other] !== undefined && times[other] > times[index],
    );

    order.splice(later < 0 ? order.length : later, 0, index);
  }

  return [...order, ...others.filter((index) => times[index] === undefined)];
}

/**
 * Where and when a photo was taken, from its EXIF; the photos the blog
 * serves are made anew without it (@responsive-image/vite-plugin):
 *
 * - `position`: [lat, lon] to about 1 m, from the GPS
 * - `utc`: the GPS's time, in ms
 * - `local`: the camera's clock, in ms as if it were UTC (a camera often
 *   doesn't say its time zone; photosTimes works it out)
 *
 * Each undefined without it.
 */
export async function exifOf(file) {
  // The EXIF block as sharp finds it, in any kind of photo (exifr misses it
  // in some AVIFs, like the ones `cowtent optimise` writes); else the bytes,
  // not the path: exifr leaves the file it opens to the garbage collector,
  // which Node 24 makes an error
  const { exif } = await sharp(file)
    .metadata()
    .catch(() => ({}));
  const bytes = exif ? tiffOf(exif) : await readFile(file);
  const gps = await exifr.gps(bytes).catch(() => undefined);
  const tags = await exifr
    .parse(bytes, {
      pick: [
        'DateTimeOriginal',
        'OffsetTimeOriginal',
        'GPSDateStamp',
        'GPSTimeStamp',
      ],
      reviveValues: false,
    })
    .catch(() => undefined);
  const position =
    Number.isFinite(gps?.latitude) && Number.isFinite(gps?.longitude)
      ? [gps.latitude, gps.longitude].map((value) => +value.toFixed(5))
      : undefined;

  return { position, ...timesOf(tags ?? {}) };
}

// "2019:04:20 12:42:50" → ms, as if UTC
const clock = (date, time) => {
  const value = Date.parse(`${date.replace(/:/g, '-')}T${time}Z`);

  return Number.isFinite(value) ? value : undefined;
};

function timesOf({
  DateTimeOriginal: original,
  OffsetTimeOriginal: offset,
  GPSDateStamp: gpsDate,
  GPSTimeStamp: gpsTime,
}) {
  let utc;
  let local;

  if (typeof gpsDate === 'string' && Array.isArray(gpsTime)) {
    const [h, m, s] = gpsTime.map((n) =>
      String(Math.floor(n)).padStart(2, '0'),
    );

    utc = clock(gpsDate, `${h}:${m}:${s}`);
  }

  if (typeof original === 'string') {
    const [date, time] = original.split(' ');

    local = date && time ? clock(date, time) : undefined;

    // The camera said its time zone: that's the time
    const zone =
      typeof offset === 'string' && offset.match(/^([+-])(\d\d):(\d\d)$/);

    if (local !== undefined && zone && utc === undefined) {
      const sign = zone[1] === '-' ? -1 : 1;

      utc = local - sign * (Number(zone[2]) * 60 + Number(zone[3])) * 60000;
    }
  }

  return { utc, local };
}

/**
 * When each of a gallery's photos was taken (exifOf), in ms UTC: the GPS's
 * time, or the camera's clock set right by how far off it is on the
 * photos that have both (the time zone it was set to); undefined without
 */
export function photosTimes(photos) {
  const offsets = photos
    .filter(({ utc, local }) => utc !== undefined && local !== undefined)
    .map(({ utc, local }) => Math.round((local - utc) / 900000) * 900000)
    .sort((a, b) => a - b);
  const offset = offsets[Math.floor(offsets.length / 2)];

  return photos.map(
    ({ utc, local }) =>
      utc ??
      (local !== undefined && offset !== undefined
        ? local - offset
        : undefined),
  );
}
