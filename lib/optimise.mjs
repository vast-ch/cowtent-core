import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, sep } from 'node:path';

import exifr from 'exifr';
import sharp from 'sharp';

/**
 * `cowtent optimise`: the blog's photos and GPX files made small enough to
 * keep in git, without anything the blog shows getting worse.
 *
 * - A photo (JPEG, PNG, WebP, TIFF, GIF) becomes AVIF, still covering
 *   PHOTO_LONG × PHOTO_SHORT (the largest the blog serves), keeping only
 *   where and when it was taken (the map's pins and the gallery's order).
 *   HEIC too, on a Mac (its `sips` reads it). The original goes to the
 *   Trash where the computer has one, and the Markdown next to it links
 *   the AVIF instead.
 * - A GPX keeps its tracks, routes and waypoints, each track at most
 *   GPX_POINTS points (the ones that keep its shape) with their elevation
 *   and time; heart rate, cadence and the other extras go.
 *
 * Only what gets smaller changes, so it can run again and again.
 */
export const PHOTO_LONG = 1600;
export const PHOTO_SHORT = 1200;
// The quality the blog serves its photos at (vite.config.mjs)
export const PHOTO_QUALITY = 50;
export const GPX_POINTS = 1500;

const PHOTO = /\.(jpe?g|png|webp|tiff?|gif)$/i;
const HEIC = /\.hei[cf]$/i;
const GPX = /\.gpx$/i;

/**
 * The photos and GPX files of the blog in `root` (its posts, pages and
 * sidebar photo), of `files` alone, or with `folder` of everything in root
 */
export function filesToOptimise(root, files, folder = false) {
  const all =
    files ??
    (folder
      ? walk(root)
      : [
          ...walk(join(root, 'posts')),
          ...walk(join(root, 'pages')),
          ...readdirSync(root)
            .filter((file) => PHOTO.test(file))
            .map((file) => join(root, file)),
        ]);

  return all.filter(
    (file) =>
      !basename(file).startsWith('.') &&
      (PHOTO.test(file) || HEIC.test(file) || GPX.test(file)),
  );
}

/** Optimises `files`, a line for each one it changed or couldn't */
export async function optimise(
  files,
  { log = console.log, remove = toTrash } = {},
) {
  const changed = [];
  let before = 0;
  let after = 0;

  for (const file of files) {
    const name = relativeName(file);

    try {
      const result =
        HEIC.test(file) && !canReadHeic()
          ? { skipped: 'HEIC can only be read on a Mac: export it as JPEG' }
          : GPX.test(file)
            ? await optimiseGpx(file)
            : await optimisePhoto(file, remove);

      if (result.skipped) {
        log(`${name}: ${result.skipped}`);
      } else if (result.out) {
        before += result.before;
        after += result.after;
        changed.push(...result.changed);
        log(
          `${name} → ${basename(result.out)}, ${size(result.before)} → ${size(result.after)}`,
        );
      }
    } catch (error) {
      log(`${name}: ${error.message}, left as it is`);
    }
  }

  if (before) log(`All together ${size(before)} → ${size(after)}`);

  return changed;
}

/**
 * A photo as AVIF covering PHOTO_LONG × PHOTO_SHORT; the original goes and
 * the Markdown in its folder (and the post's, for a gallery photo) follows
 */
export async function optimisePhoto(file, remove = toTrash) {
  const out = file.replace(/\.[^.]+$/, '.avif');

  if (existsSync(out)) return { skipped: `${basename(out)} is already there` };

  const source = HEIC.test(file) ? heicAsJpeg(file) : file;

  try {
    return await photoAsAvif(file, source, out, remove);
  } finally {
    if (source !== file) await rm(source, { force: true });
  }
}

async function photoAsAvif(file, source, out, remove) {
  const { width, height, exif } = await sharp(source).metadata();

  if (!width) return { skipped: 'not a photo' };

  const data = await sharp(source)
    .rotate()
    .resize(...cover(width, height), {
      fit: 'outside',
      withoutEnlargement: true,
    })
    .withExif(await keptExif(exif))
    .avif({ quality: PHOTO_QUALITY })
    .toBuffer();
  const before = statSync(file).size;

  if (data.length >= before) return { skipped: undefined };

  await writeFile(out, data);
  await remove(file);
  const relinked = await relink(file, out);

  return { out, before, after: data.length, changed: [file, out, ...relinked] };
}

/** Whether this computer reads HEIC: a Mac, with its `sips` */
export function canReadHeic() {
  return process.platform === 'darwin' && existsSync('/usr/bin/sips');
}

// A HEIC (an iPhone's photo) as a JPEG of the same size, its GPS and
// capture time with it, in the system's temporary folder
function heicAsJpeg(file) {
  const jpeg = join(
    tmpdir(),
    `cowtent-${process.pid}-${Date.now()}-${basename(file)}.jpg`,
  );

  execFileSync(
    '/usr/bin/sips',
    [
      '-s',
      'format',
      'jpeg',
      '-s',
      'formatOptions',
      'best',
      file,
      '--out',
      jpeg,
    ],
    { stdio: 'ignore' },
  );
  return jpeg;
}

/**
 * The original to the Trash, so it can be put back: a Mac's `trash`, a
 * Linux desktop's `gio trash`; without either it's deleted
 */
export async function toTrash(file) {
  const trashes = [
    ['/usr/bin/trash', [file]],
    ['gio', ['trash', file]],
  ];

  for (const [command, args] of trashes) {
    try {
      execFileSync(command, args, { stdio: 'ignore' });
      if (!existsSync(file)) return;
    } catch {
      // Not on this computer: the next one
    }
  }
  await rm(file, { force: true });
}

// The box the photo still covers, the long side along its long side
function cover(width, height) {
  return width >= height
    ? [PHOTO_LONG, PHOTO_SHORT]
    : [PHOTO_SHORT, PHOTO_LONG];
}

/**
 * Of a photo's EXIF only where and when it was taken: what lib/gallery.mjs
 * reads. The camera, the lens and the rest go, the rotation is applied.
 */
async function keptExif(exif) {
  const tags = exif
    ? await exifr
        .parse(tiffOf(exif), {
          gps: true,
          translateValues: false,
          reviveValues: false,
        })
        .catch(() => undefined)
    : undefined;
  const when = pick(tags, ['DateTimeOriginal', 'OffsetTimeOriginal']);
  const where = pick(tags, [
    'GPSLatitudeRef',
    'GPSLongitudeRef',
    'GPSAltitudeRef',
    'GPSDateStamp',
  ]);

  for (const key of ['GPSLatitude', 'GPSLongitude', 'GPSTimeStamp']) {
    if (Array.isArray(tags?.[key]))
      where[key] = tags[key].map(rational).join(' ');
  }
  if (Number.isFinite(tags?.GPSAltitude))
    where.GPSAltitude = rational(tags.GPSAltitude);
  if (Number.isFinite(where.GPSAltitudeRef))
    where.GPSAltitudeRef = String(where.GPSAltitudeRef);

  return { IFD2: when, IFD3: where };
}

function pick(tags, keys) {
  return Object.fromEntries(
    keys
      .filter((key) => tags?.[key] != null && tags[key] !== '')
      .map((key) => [key, String(tags[key])]),
  );
}

const rational = (value) => `${Math.round(value * 10000)}/10000`;

/** The TIFF part of an EXIF block, with or without its `Exif\0\0` start */
export function tiffOf(exif) {
  return exif.subarray(0, 6).toString('latin1') === 'Exif\0\0'
    ? exif.subarray(6)
    : exif;
}

// `](./01.jpg)` → `](./01.avif)` in the Markdown that shows the photo:
// next to it, or the post's for a gallery photo (`](./gallery/01.jpg)`)
async function relink(file, out) {
  const folders = [dirname(file)];
  const changed = [];

  if (basename(dirname(file)) === 'gallery')
    folders.push(dirname(dirname(file)));

  for (const folder of folders) {
    const from = relative(folder, file).split(sep).join('/');
    const to = relative(folder, out).split(sep).join('/');
    const names = [from, encodeURI(from), from.replaceAll(' ', '%20')];

    for (const md of readdirSync(folder).filter((name) =>
      name.endsWith('.md'),
    )) {
      const path = join(folder, md);
      const text = await readFile(path, 'utf8');
      const linked = names.reduce(
        (all, name) =>
          all
            .replaceAll(`](./${name})`, `](./${to})`)
            .replaceAll(`](${name})`, `](${to})`),
        text,
      );

      if (linked !== text) {
        await writeFile(path, linked);
        changed.push(path);
      }
    }
  }

  return changed;
}

/**
 * A GPX with each track at most GPX_POINTS points, the ones that keep its
 * shape (Ramer-Douglas-Peucker), each with its elevation and time; the
 * extras (heart rate, cadence, temperature) go
 */
export async function optimiseGpx(file) {
  const gpx = await readFile(file, 'utf8');
  const smaller = simplifyGpx(gpx);
  const before = Buffer.byteLength(gpx);
  const after = Buffer.byteLength(smaller);

  if (after >= before * 0.9) return { skipped: undefined };

  await writeFile(`${file}.optimising`, smaller);
  await rename(`${file}.optimising`, file);

  return { out: file, before, after, changed: [file] };
}

/** The GPX text, simplified (optimiseGpx) */
export function simplifyGpx(gpx, limit = GPX_POINTS) {
  const name = gpx.match(/<name>([\s\S]*?)<\/name>/)?.[1];
  const waypoints = [...gpx.matchAll(/<wpt\b[\s\S]*?(?:\/>|<\/wpt>)/g)].map(
    ([wpt]) => point(wpt, 'wpt', true),
  );
  const tracks = [...gpx.matchAll(/<trk\b[\s\S]*?<\/trk>/g)].map(([trk]) => ({
    name: trk.match(/<name>([\s\S]*?)<\/name>/)?.[1],
    segments: [...trk.matchAll(/<trkseg\b[\s\S]*?<\/trkseg>/g)].map(
      ([segment]) => pointsOf(segment, 'trkpt'),
    ),
  }));
  const routes = [...gpx.matchAll(/<rte\b[\s\S]*?<\/rte>/g)].map(([rte]) => ({
    name: rte.match(/<name>([\s\S]*?)<\/name>/)?.[1],
    points: pointsOf(rte, 'rtept'),
  }));
  let kept = tracks;

  // The smallest tolerance (in metres) that brings the tracks under the limit
  for (let tolerance = 3; count(kept) > limit; tolerance *= 1.5) {
    kept = tracks.map((track) => ({
      ...track,
      segments: track.segments.map((points) => simplify(points, tolerance)),
    }));
  }

  const line = (p, tag, indent) =>
    `${indent}<${tag} lat="${p.lat}" lon="${p.lon}">${p.ele ?? ''}${p.time ?? ''}${p.extra ?? ''}</${tag}>`;

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="cowtent" xmlns="http://www.topografix.com/GPX/1/1">',
    ...(name ? [`  <metadata><name>${name}</name></metadata>`] : []),
    ...waypoints.map((p) => line(p, 'wpt', '  ')),
    ...routes.map(
      (route) =>
        `  <rte>${route.name ? `<name>${route.name}</name>` : ''}\n${route.points.map((p) => line(p, 'rtept', '    ')).join('\n')}\n  </rte>`,
    ),
    ...kept.map(
      (track) =>
        `  <trk>${track.name ? `<name>${track.name}</name>` : ''}\n${track.segments
          .map(
            (points) =>
              `    <trkseg>\n${points.map((p) => line(p, 'trkpt', '      ')).join('\n')}\n    </trkseg>`,
          )
          .join('\n')}\n  </trk>`,
    ),
    '</gpx>',
    '',
  ].join('\n');
}

function count(tracks) {
  return tracks
    .flatMap((track) => track.segments)
    .reduce((sum, points) => sum + points.length, 0);
}

function pointsOf(text, tag) {
  return [
    ...text.matchAll(
      new RegExp(`<${tag}\\b[\\s\\S]*?(?:\\/>|<\\/${tag}>)`, 'g'),
    ),
  ].map(([p]) => point(p, tag));
}

// lat and lon to about 10 cm, the elevation to 10 cm; a waypoint keeps its name
function point(text, tag, named = false) {
  const lat = Number(text.match(/\blat="([^"]+)"/)?.[1]);
  const lon = Number(text.match(/\blon="([^"]+)"/)?.[1]);
  const ele = text.match(/<ele>\s*([-\d.]+)\s*<\/ele>/)?.[1];
  const time = text.match(/<time>\s*([^<\s]+)\s*<\/time>/)?.[1];
  const extra = named
    ? ['name', 'desc', 'sym']
        .map(
          (key) =>
            text.match(new RegExp(`<${key}>[\\s\\S]*?<\\/${key}>`))?.[0] ?? '',
        )
        .join('')
    : '';

  return {
    lat: +lat.toFixed(6),
    lon: +lon.toFixed(6),
    ele: ele == null ? undefined : `<ele>${+Number(ele).toFixed(1)}</ele>`,
    time: time ? `<time>${time}</time>` : undefined,
    extra,
    tag,
  };
}

/** Ramer-Douglas-Peucker: the points within `tolerance` metres of the line */
export function simplify(points, tolerance) {
  if (points.length < 3) return points;

  const lat0 = (points[0].lat * Math.PI) / 180;
  const xy = points.map((p) => [
    p.lon * 111320 * Math.cos(lat0),
    p.lat * 110540,
  ]);
  const keep = new Uint8Array(points.length);
  const stack = [[0, points.length - 1]];

  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = xy[a];
    const [bx, by] = xy[b];
    const length = Math.hypot(bx - ax, by - ay);
    let furthest = -1;
    let index;

    for (let i = a + 1; i < b; i++) {
      const [px, py] = xy[i];
      const distance =
        length < 1e-6
          ? Math.hypot(px - ax, py - ay)
          : Math.abs((by - ay) * (px - ax) - (bx - ax) * (py - ay)) / length;

      if (distance > furthest) [furthest, index] = [distance, i];
    }
    if (furthest > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }

  return points.filter((_, i) => keep[i]);
}

/** The photos and GPX files staged in git (for the pre-commit hook) */
export function stagedFiles(root) {
  const out = execFileSync(
    'git',
    ['diff', '--cached', '--name-only', '--diff-filter=AM', '-z'],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );

  return out
    .split('\0')
    .filter(Boolean)
    .map((file) => join(root, file));
}

function walk(dir) {
  if (!existsSync(dir)) return [];

  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.name === 'node_modules' || entry.name.startsWith('.')
      ? []
      : entry.isDirectory()
        ? walk(join(dir, entry.name))
        : [join(dir, entry.name)],
  );
}

const relativeName = (file) => relative(process.cwd(), file) || file;

function size(bytes) {
  return bytes > 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;
}
