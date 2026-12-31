import { htmlSafe } from '@ember/template';

import site from 'virtual:blog-site';

import { scaleColour } from '../../lib/table-format.mjs';

/**
 * A value's colour on its field's scale (scale:, 0 the lowest, 1 the
 * highest of its folder's posts, lib/views.mjs): green to red, or the
 * blog's scale-colours: (lib/table-format.mjs)
 */
export const blogScaleColour = (scale: number) =>
  scaleColour(
    scale,
    site.scaleColours.length > 0 ? site.scaleColours : undefined,
  );

/** The same as a style: a table cell's or a fact's background */
export const scaleStyle = (scale: number | undefined) =>
  scale === undefined
    ? undefined
    : htmlSafe(`background-color: ${blogScaleColour(scale)}`);

/**
 * The colours of these places on the scale as the page works them out,
 * for what takes no CSS variables (a canvas, MapLibre): read off an
 * element put in `container` for the while
 */
export function resolvedScaleColours(
  container: HTMLElement,
  scales: number[],
): string[] {
  const probe = document.createElement('span');

  container.append(probe);

  const colours = scales.map((scale) => {
    probe.style.color = blogScaleColour(scale);

    return getComputedStyle(probe).color;
  });

  probe.remove();

  return colours;
}
