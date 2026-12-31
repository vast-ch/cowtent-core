import { withPattern } from './table-format.mjs';

/**
 * Ranges of numbers to filter by, named by their upper limit (< 20 km)
 * and the open one at the top (> 50 km): the sidebar's filters of the
 * facts (app/content/fact-tags.ts) and a table of posts' number columns
 * in its filter: (app/components/smart-table.gts) alike.
 */

// Round numbers: 1, 1.5, 2, 3, 5, 10, 15, 20, 30, 50, 100, …
const STEPS = [1, 1.5, 2, 3, 5];

const MAX_LIMITS = 5;

/**
 * The smallest round number above the value.
 */
function roundAbove(value) {
  for (let scale = 10 ** Math.floor(Math.log10(value)); ; scale *= 10) {
    for (const step of STEPS) {
      const limit = Number((step * scale).toPrecision(6));

      if (limit > value) return limit;
    }
  }
}

// The interval a value is in: the first limit above it
const intervalOf = (limits, value) => limits.find((limit) => value < limit);

/**
 * The limits come from the values: for every one the round number just
 * above it, so each limit is close to a real value. While there are too
 * many, the interval with the fewest values merges into its neighbour
 * with fewer.
 */
export function limitsOf(values, round = roundAbove) {
  let limits = [...new Set(values.map(round))].sort((a, b) => a - b);

  const valuesIn = (index) =>
    values.filter((value) => intervalOf(limits, value) === limits[index])
      .length;

  while (limits.length > MAX_LIMITS) {
    let fewest = 0;

    for (let index = 1; index < limits.length; index++) {
      if (valuesIn(index) < valuesIn(fewest)) fewest = index;
    }

    // Without its limit, an interval joins the one above; without the
    // limit below it, the one below
    const below = fewest - 1;
    const joinBelow =
      fewest === limits.length - 1 ||
      (below >= 0 && valuesIn(below) < valuesIn(fewest + 1));

    limits = limits.filter(
      (_, index) => index !== (joinBelow ? below : fewest),
    );
  }

  return limits;
}

/**
 * The range a value is in: { limit, over }, over for the open one at the
 * top, from the last limit but one up: the ranges below are up to their
 * limit, without it (50 km is in > 50 km, not < 50 km)
 */
export function rangeOf(limits, value) {
  const top = limits.at(-2);

  return top !== undefined && value >= top
    ? { limit: top, over: true }
    : { limit: intervalOf(limits, value), over: false };
}

/**
 * A range's name, < 20 km or the open > 50 km: its limit in the pattern,
 * its field's format ("{a, number, ::.0} km", lib/table-format.mjs)
 */
export function rangeName(limits, value, pattern) {
  const { limit, over } = rangeOf(limits, value);

  return `${over ? '>' : '<'} ${withPattern(pattern, [String(limit)])}`;
}

/**
 * The names of the ranges, in their order: < each limit but the last,
 * then the open one over the last but one
 */
export function rangeNames(limits, pattern) {
  const top = limits.at(-2);
  const named = (limit) => withPattern(pattern, [String(limit)]);

  return top === undefined
    ? limits.map((limit) => `< ${named(limit)}`)
    : [
        ...limits.slice(0, -1).map((limit) => `< ${named(limit)}`),
        `> ${named(top)}`,
      ];
}
