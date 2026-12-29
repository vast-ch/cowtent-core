import { limitsOf } from './limits.mjs';

const hours = (time) => {
  const [h = 0, m = 0, s = 0] = String(time).split(':').map(Number);

  return h + m / 60 + s / 3600;
};

/**
 * The numbers of the front matter the front page can be filtered by, as tags
 * that aren't in the front matter (app/content/fact-tags.ts). They are
 * ranges named by their upper limit: `distance/under-20km` is every post
 * with 15 to 20 km, when the limit below is 15 km. The last one is open:
 * `distance/over-100km`.
 */
export const DIMENSIONS = [
  { group: 'ascent', unit: 'm', of: (facts) => facts.ascent },
  { group: 'distance', unit: 'km', of: (facts) => facts.distance },
  {
    group: 'time',
    unit: 'h',
    of: (facts) => {
      const time = facts.duration ?? facts.movingTime;

      return time === undefined ? undefined : hours(time);
    },
  },
  {
    // Ascent over distance, in % (pct in the id, as % is no good in a URL)
    group: 'gradient',
    unit: 'pct',
    of: ({ ascent, distance }) =>
      ascent === undefined || !distance ? undefined : ascent / distance / 10,
    // Steps of 5 %: a hill doesn't get twice as steep a step
    round: (value) => Math.floor(value / 5) * 5 + 5,
  },
];

/**
 * The limits of each group, from the facts of the posts on the front page:
 * worked out at build time (virtual:blog-limits, lib/vite-plugin-blog.mjs),
 * as they don't change while a reader filters.
 */
export function factLimits(facts) {
  return Object.fromEntries(
    DIMENSIONS.map(({ group, of, round }) => [
      group,
      limitsOf(
        facts
          .map((one) => one && of(one))
          .filter((value) => value !== undefined && value > 0),
        round,
      ),
    ]),
  );
}
