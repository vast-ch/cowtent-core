import { withDefaults } from '@warp-drive/core/reactive';

import type { Type } from '@warp-drive/core/types/symbols';

import type { Part } from '../components/inline.gts';

/**
 * The front matter of the Markdown files, as WarpDrive resources.
 *
 * Any front-matter key not listed here is still in the cache,
 * it just needs a field to be read.
 */

export const PostSchema = withDefaults({
  type: 'post',
  fields: [
    { kind: 'field', name: 'title' },
    // The folder of posts/ it's in, its id (lib/content.mjs)
    { kind: 'field', name: 'section' },
    { kind: 'field', name: 'date' },
    { kind: 'field', name: 'excerpt' },
    // false for a draft, which only the dev server has (lib/content.mjs)
    { kind: 'field', name: 'published' },
    // false for one in no feed, search or tags, nor newer or older
    { kind: 'field', name: 'listed' },
    // Made from the front matter: the numbers, points and rows (lib/facts.mjs)
    { kind: 'field', name: 'facts' },
    // Ids like munro or rating/4-stars, named in translations/
    { kind: 'field', name: 'tags' },
    // How wide it may be: xs, sm, md, lg, xl or full (lib/width.mjs)
    { kind: 'field', name: 'width' },
  ],
});

export const PageSchema = withDefaults({
  type: 'page',
  fields: [
    { kind: 'field', name: 'title' },
    { kind: 'field', name: 'width' },
  ],
});

export const schemas = [PostSchema, PageSchema];

/** A place on the way (points:); latitude and longitude put a pin on the map */
export interface Point {
  name: string;
  /** m */
  altitude?: number;
  link?: string;
  latitude?: number;
  longitude?: number;
}

/**
 * A post's facts, made at build time by lib/facts.mjs from its front
 * matter: the numbers the sidebar filters by, the points for the map, and
 * the rows of its fact box.
 */
export interface Facts {
  /** 1 to 5 stars */
  rating?: number;
  /** Places on the way, in order; altitude in m; latitude and longitude for a pin */
  points?: Point[];
  /** km */
  distance?: number;
  /** m */
  ascent?: number;
  /** h:mm or h:mm:ss */
  duration?: string;
  /** The table to show: labels are text, values their parts (lib/links.mjs) */
  // A stars row has them, for Stars; a filtered one, what it picks in the
  // filter of its folder's first list (app/content/table-filter.ts)
  rows: {
    key: string;
    label: string;
    parts: Part[];
    stars?: number;
    filter?: { key: string; values: string[] };
    /** Where it is on its field's colour scale, 0 to 1 (scale:) */
    scale?: number;
  }[];
}

export interface Post {
  [Type]: 'post';
  id: string;
  /** The folder of posts/ it's in, its id */
  section: string;
  title: string;
  date: string;
  excerpt: string;
  published?: boolean;
  listed?: boolean;
  facts?: Facts;
  tags?: string[];
  /** xs, sm, md, lg, xl or full, Frontile's sizes (lib/width.mjs) */
  width?: string;
}

export interface Page {
  [Type]: 'page';
  id: string;
  title: string;
  width?: string;
}
