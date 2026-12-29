import { DEFAULT_WIDTH } from '../../lib/width.mjs';

/**
 * The class of each `width:` of a post or page (lib/width.mjs), written out
 * so that Tailwind finds them.
 */
const CLASSES: Record<string, string> = {
  xs: 'max-w-2xl',
  sm: 'max-w-3xl',
  md: 'max-w-4xl',
  lg: 'max-w-5xl',
  xl: 'max-w-7xl',
  full: 'max-w-none',
};

export const widthClass = (width?: string) =>
  CLASSES[width ?? DEFAULT_WIDTH] ?? CLASSES[DEFAULT_WIDTH]!;

/** Its width, `width:` or the default, on the article (data-page-width) */
export const widthOf = (width?: string) => width ?? DEFAULT_WIDTH;
