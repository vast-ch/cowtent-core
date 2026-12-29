import { readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A page's cover, or the sidebar's (site/), is the photo in its folder
 * named `cover`, in any case, with its alt text after ` - ` (a post's is
 * its views' cover:, lib/views.mjs):
 *
 *   pages/a/cover.jpg                        → no alt text
 *   pages/a/Cover - The ridge at dawn.JPEG   → "The ridge at dawn"
 *   pages/a/cover The ridge at dawn.jpg      → the same, the older way
 *
 * Returns `{ src, alt }`, or undefined without one.
 */
const SEPARATOR = /\s+-\s+|\s+/;
const COVER = new RegExp(
  `^cover(?:(?:${SEPARATOR.source})(.*))?\\.(?:jpe?g|png|webp|avif)$`,
  'is',
);

export function coverOf(dir) {
  const covers = readdirSync(dir).filter((file) => COVER.test(file));

  if (covers.length > 1) {
    throw new Error(
      `${dir}: one cover photo per folder, found ${covers.join(', ')}`,
    );
  }

  const [file] = covers;

  if (file === undefined) return undefined;
  // The bundler reads ? and # in an import as the start of a query
  if (/[?#]/.test(file)) {
    throw new Error(
      `${join(dir, file)}: a cover photo's name can't have a ? or #, rename it`,
    );
  }

  return { src: `./${file}`, alt: (file.match(COVER)[1] ?? '').trim() };
}

/**
 * Whether a file is a cover photo, for the dev server, which reloads the
 * page or the sidebar when one is added, renamed or removed
 */
export function isCoverPhoto(path) {
  return COVER.test(path.split(/[\\/]/).at(-1));
}
