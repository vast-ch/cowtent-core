import { themeColour, type ThemeColour } from './theme-colours.ts';

/**
 * The colours of a post's routes: the first in the theme's colour-2, the
 * next in colour-3, … colour-7, then round again (app/themes/<theme>/colours.css).
 * colour-1 stays the accent: the play button, the spot, the photo shown
 * (the classes: app/content/theme-colours.ts).
 */
export type RouteClasses = Pick<ThemeColour, 'fill' | 'ring' | 'bg'>;

// colour-2 … colour-7, six of them
const ROUTE_COLOURS = 6;

/** The classes of route `index` (0 the first) */
export function routeClasses(index: number): RouteClasses {
  return themeColour(1 + (index % ROUTE_COLOURS));
}

/**
 * Route `index`'s colour as the map can draw it: the theme's colour as
 * the page has it, made rgb by the canvas (MapLibre reads no oklch)
 */
export function routeColour(index: number): string {
  const name = `--color-colour-${2 + (index % ROUTE_COLOURS)}-600`;
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const context = document.createElement('canvas').getContext('2d');

  if (!value || !context) return '#e11d48';

  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);

  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;

  return `rgb(${r}, ${g}, ${b})`;
}
