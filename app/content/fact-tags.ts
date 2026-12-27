import { limitsOf, rangeOf } from '../../lib/limits.mjs';
import { ratingTag } from '../../lib/rating.mjs';

import type { Facts } from './schemas.ts';

export type PostMeta = {
  id: string;
  tags?: string[];
  facts?: Facts;
  listed?: boolean;
};

// A draft's meta is null in a build (lib/vite-plugin-blog.mjs)
const POSTS = Object.values(
  import.meta.glob<PostMeta | null>('@content/posts/*/index.md', {
    query: '?meta',
    import: 'default',
    eager: true,
  }),
  // listed: false isn't on the front page, so not in its filters either
).filter((post): post is PostMeta => post !== null && post.listed !== false);

const hours = (time: string) => {
  const [h = 0, m = 0, s = 0] = time.split(':').map(Number);

  return h + m / 60 + s / 3600;
};

/**
 * The numbers in `facts:` that the front page can be filtered by, as tags
 * that aren't in the front matter. They are intervals named by their upper
 * limit: `distance/under-20km` is every post with 15 to 20 km, when the
 * limit below is 15 km. The last one is open: `distance/over-100km`.
 */
const DIMENSIONS: {
  group: string;
  unit: string;
  of: (facts: Facts) => number | undefined;
  round?: (value: number) => number;
}[] = [
  { group: 'ascent', unit: 'm', of: (facts: Facts) => facts.ascent },
  { group: 'distance', unit: 'km', of: (facts: Facts) => facts.distance },
  {
    group: 'time',
    unit: 'h',
    of: (facts: Facts) => {
      const time = facts.duration ?? facts.movingTime;

      return time === undefined ? undefined : hours(time);
    },
  },
  {
    // Ascent over distance, in % (pct in the id, as % is no good in a URL)
    group: 'gradient',
    unit: 'pct',
    of: ({ ascent, distance }: Facts) =>
      ascent === undefined || !distance ? undefined : ascent / distance / 10,
    // Steps of 5 %: a hill doesn't get twice as steep a step
    round: (value: number) => Math.floor(value / 5) * 5 + 5,
  },
];

const LIMITS = new Map(
  DIMENSIONS.map(({ group, of, round }) => [
    group,
    limitsOf(
      POSTS.map((post) => post.facts && of(post.facts)).filter(
        (value): value is number => value !== undefined && value > 0,
      ),
      round,
    ),
  ]),
);

const FACT_TAG =
  /^(ascent|distance|time|gradient)\/(under|over)-([\d.]+)(?:m|km|h|pct)$/;

/**
 * The interval a post is in, one a group. Above the last limit but one is
 * the open interval at the top.
 */
function factTags(facts: Facts | undefined): string[] {
  if (!facts) return [];

  return [
    ...(facts.rating ? [ratingTag(facts.rating)] : []),
    ...intervalTags(facts),
  ];
}

function intervalTags(facts: Facts): string[] {
  return DIMENSIONS.flatMap(({ group, unit, of }) => {
    const value = of(facts);

    if (value === undefined || value <= 0) return [];

    const { limit, over } = rangeOf(LIMITS.get(group)!, value);

    return [`${group}/${over ? 'over' : 'under'}-${limit}${unit}`];
  });
}

/**
 * The groups of the tags that come from the facts, as the sidebar lists
 * them under Filters.
 */
export const FILTER_GROUPS = [
  'rating',
  'ascent',
  'distance',
  'time',
  'gradient',
];

/**
 * A post's tags from the front matter, and the ones from its facts.
 */
export const tagsOf = (post: PostMeta) => [
  ...(post.tags ?? []),
  ...factTags(post.facts),
];

/**
 * The limit of a fact tag (1500 for ascent/under-1500m), for its name and
 * its order; undefined for any other tag. The open interval goes after the
 * one that ends at its limit.
 */
export function factLimit(id: string): number | undefined {
  const match = FACT_TAG.exec(id);

  return match ? Number(match[3]) : undefined;
}

/**
 * The key of a fact tag's name under filters: in languages/*.yaml: one for
 * the intervals of a group, which takes the limit (`filters.ascent-under`:
 * "< {value} m"), and one for its open interval (`filters.ascent-over`).
 */
export function factKey(id: string): string | undefined {
  const match = FACT_TAG.exec(id);

  return match ? `filters.${match[1]}-${match[2]}` : undefined;
}
