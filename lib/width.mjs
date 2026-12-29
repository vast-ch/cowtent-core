/**
 * How wide a post or page may be: `width:` in its front matter, on
 * Frontile's scale of sizes, from narrow to wide, then full, all the room
 * the theme leaves beside its sidebar. Without one it's md, a line easy to
 * read; a page of wide tables says full. The classes are in
 * app/content/width.ts.
 */
export const WIDTHS = ['xs', 'sm', 'md', 'lg', 'xl', 'full'];

export const DEFAULT_WIDTH = 'md';

export function readWidth(meta, path) {
  if (meta.width === undefined) return undefined;
  if (!WIDTHS.includes(String(meta.width))) {
    throw new Error(
      `${path}: width must be one of ${WIDTHS.join(', ')}, got ${JSON.stringify(meta.width)}`,
    );
  }

  return String(meta.width);
}
