/**
 * How wide a post or page may be: `width:` in its front matter, a size of
 * Tailwind's container scale (max-w-3xl … max-w-7xl), or full. Without
 * one it's 3xl, a line easy to read; a page of wide tables wants more.
 * The classes are in app/content/width.ts, the themes make room for a
 * wider one (app/themes/*\/layout.gts).
 */
export const WIDTHS = ['3xl', '4xl', '5xl', '6xl', '7xl', 'full'];

export const DEFAULT_WIDTH = '3xl';

export function readWidth(meta, path) {
  if (meta.width === undefined) return undefined;
  if (!WIDTHS.includes(String(meta.width))) {
    throw new Error(
      `${path}: width must be one of ${WIDTHS.join(', ')}, got ${JSON.stringify(meta.width)}`,
    );
  }

  return String(meta.width);
}
