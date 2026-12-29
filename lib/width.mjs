/**
 * How wide a post or page may be: `width:` in its front matter, a size of
 * Tailwind's container scale (max-w-3xl … max-w-7xl), or full. Without
 * one it's full, all the room the theme leaves beside its sidebar; 3xl
 * is a line easy to read. The classes are in app/content/width.ts.
 */
export const WIDTHS = ['3xl', '4xl', '5xl', '6xl', '7xl', 'full'];

export const DEFAULT_WIDTH = 'full';

export function readWidth(meta, path) {
  if (meta.width === undefined) return undefined;
  if (!WIDTHS.includes(String(meta.width))) {
    throw new Error(
      `${path}: width must be one of ${WIDTHS.join(', ')}, got ${JSON.stringify(meta.width)}`,
    );
  }

  return String(meta.width);
}
