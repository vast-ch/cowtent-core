import { DEFAULT_WIDTH } from '../../lib/width.mjs';

/**
 * The class of each `width:` of a post or page (lib/width.mjs), written out
 * so that Tailwind finds them.
 */
const CLASSES: Record<string, string> = {
  '3xl': 'max-w-3xl',
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-none',
};

export const widthClass = (width?: string) =>
  CLASSES[width ?? DEFAULT_WIDTH] ?? CLASSES[DEFAULT_WIDTH]!;

/** Its width, `width:` or the default, on the article (data-page-width) */
export const widthOf = (width?: string) => width ?? DEFAULT_WIDTH;
