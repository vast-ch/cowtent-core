import { SEPARATOR } from '../../lib/table-format.mjs';

/**
 * The logic of a table in a post's Markdown marked `sort` or `filter`
 * (lib/table.mjs), on Frontile's Table (app/components/smart-table.gts):
 * the table works out what's in each column, there's nothing to set.
 *
 * A column sorts as dates when its cells are dates (2026-12-05,
 * 5.12.2026, 5 December 2026), as numbers when they have a number in them
 * (CHF 1,249, 2'548 m, 3.5, 2,5, 5:36), else alphabetically, "Item 2"
 * before "Item 10". Empty cells and dashes go last either way.
 *
 * A column whose values repeat ("✅", "❌", "Everyone") filters by clicking
 * them. Several values in a column show the rows with any of them, several
 * columns the rows that match each.
 */

/** A column with up to this many different values filters by its values */
export const MAX_CHOICES = 8;

export type Kind = 'date' | 'number' | 'text';

// The marks that point to a footnote, "❓¹", aren't part of the value
const FOOTNOTE = /[¹²³⁰⁴-⁹*†‡]+$/u;

const EMPTY = /^[\s\-‐-―?/.]*$|^n\/?a$/i;

/** A cell's text as one value: trimmed, one space, no footnote mark */
export function normalise(text: string): string {
  return text.replace(/\s+/g, ' ').trim().replace(FOOTNOTE, '').trim();
}

/** Nothing in it: empty, a dash, "n/a" */
export function isEmpty(text: string): boolean {
  return EMPTY.test(normalise(text));
}

const MONTHS = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];
const MONTH =
  '(jan|feb|m[aä]r|apr|ma[iy]|jun|jul|aug|sep|o[ck]t|nov|de[cz])[a-zä]*\\.?';

const ISO = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/;
const DOTTED = /\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/;
const SLASHED = /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/;
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})\\.? ${MONTH},? (\\d{4})\\b`, 'i');
const MONTH_DAY = new RegExp(`\\b${MONTH} (\\d{1,2}),? (\\d{4})\\b`, 'i');

const monthOf = (name: string) =>
  MONTHS.indexOf(
    name
      .toLowerCase()
      .replace('ä', 'a')
      .replace('mai', 'may')
      .replace('okt', 'oct')
      .replace('dez', 'dec')
      .slice(0, 3),
  );

/**
 * The first date in a cell, as ms, or undefined. Day first, as in Europe:
 * 05.12.2026 and 5/12/2026 are the 5th of December.
 */
export function dateOf(text: string): number | undefined {
  let match;
  let ymd: [number, number, number] | undefined;

  if ((match = text.match(ISO))) ymd = [+match[1]!, +match[2]! - 1, +match[3]!];
  else if ((match = text.match(DOTTED) ?? text.match(SLASHED)))
    ymd = [+match[3]!, +match[2]! - 1, +match[1]!];
  else if ((match = text.match(DAY_MONTH)))
    ymd = [+match[3]!, monthOf(match[2]!), +match[1]!];
  else if ((match = text.match(MONTH_DAY)))
    ymd = [+match[3]!, monthOf(match[1]!), +match[2]!];

  if (!ymd) return undefined;

  const [year, month, day] = ymd;

  if (month < 0 || month > 11 || day < 1 || day > 31) return undefined;

  return Date.UTC(year, month, day);
}

const DURATION = /\b(\d+):([0-5]\d)(?::([0-5]\d))?\b/;
// 1,249 and 2'548 are thousands, 2,5 and 3.5 a decimal
const NUMBER =
  /(?<![\d.,'’])([-−]?)(\d{1,3}(?:[',’ ]\d{3})+|\d+)(?:[.,](\d+))?/;
const FRACTIONS: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

/**
 * The first number in a cell, or undefined: "CHF 1,249" is 1249,
 * "2'548 m" 2548, "2,5" and "2.5" 2.5, "5:36" (a time) 336 minutes,
 * "½ day" 0.5.
 */
export function numberOf(text: string): number | undefined {
  const value = normalise(text);
  const duration = value.match(DURATION);

  if (duration && !/\d[.,]\d/.test(value.slice(0, duration.index))) {
    const [, h, m, s = '0'] = duration;

    return +h! * 60 + +m! + +s / 60;
  }

  const fraction = Object.keys(FRACTIONS).find((f) => value.includes(f));
  const match = value.match(NUMBER);

  if (!match) return fraction ? FRACTIONS[fraction] : undefined;

  const [, minus, whole, decimals] = match;
  const number = Number(
    `${minus ? '-' : ''}${whole!.replace(/[',’ ]/g, '')}${decimals ? `.${decimals}` : ''}`,
  );

  return Number.isFinite(number) ? number : undefined;
}

/**
 * What a column holds, from its cells: dates when most of them are dates,
 * numbers when most have a number, else text. The empty ones don't count.
 */
export function kindOf(cells: string[]): Kind {
  const filled = cells.filter((cell) => !isEmpty(cell));

  if (!filled.length) return 'text';

  const most = (test: (cell: string) => unknown) =>
    filled.filter((cell) => test(cell) !== undefined).length >=
    filled.length * 0.75;

  if (most(dateOf)) return 'date';
  if (most(numberOf)) return 'number';

  return 'text';
}

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

/**
 * What a cell sorts by in a column of `kind`: its date or number, its
 * text; undefined when it's empty or has no date or number in such a
 * column.
 */
export function keyOf(kind: Kind, cell: string): number | string | undefined {
  if (isEmpty(cell)) return undefined;
  if (kind === 'date') return dateOf(cell);
  if (kind === 'number') return numberOf(cell);

  return normalise(cell);
}

/**
 * Compares two cells of a column of `kind`, ascending. The ones without a
 * key (keyOf) go last.
 */
export function compare(kind: Kind, a: string, b: string): number {
  const x = keyOf(kind, a);
  const y = keyOf(kind, b);

  if (x === undefined || y === undefined)
    return x === undefined ? (y === undefined ? 0 : 1) : -1;

  return typeof x === 'number' && typeof y === 'number'
    ? x - y
    : collator.compare(String(x), String(y));
}

/**
 * The order of `rows` sorted by `column`: indexes into `rows`. Equal ones
 * keep their order, and the cells without a key stay last descending too.
 */
export function sortedOrder(
  rows: string[][],
  column: number,
  direction: 'ascending' | 'descending',
  kind: Kind = kindOf(rows.map((row) => row[column] ?? '')),
): number[] {
  const sign = direction === 'ascending' ? 1 : -1;

  return rows
    .map((row, index) => ({ cell: row[column] ?? '', index }))
    .sort((a, b) => {
      const missingA = keyOf(kind, a.cell) === undefined;
      const missingB = keyOf(kind, b.cell) === undefined;

      if (missingA !== missingB) return missingA ? 1 : -1;

      return sign * compare(kind, a.cell, b.cell) || a.index - b.index;
    })
    .map(({ index }) => index);
}

/** How a column filters: by clicking its values, or not at all */
export type Filter = { type: 'choices'; values: string[] } | { type: 'none' };

/**
 * A column's filter: its different values to click, in the column's order:
 * numbers by number, dates by date, text by text. A table of posts gives
 * each cell's value (`keys`, its data-value: 4 for ★★★★☆), the values
 * sort by that. Only when they repeat, at most half as many values as rows (✅ and ❌,
 * "Everyone"): a column where nearly every row is different (names,
 * prices) is to read, not to filter by.
 */
export function filterOf(
  cells: string[],
  kind: Kind = kindOf(cells),
  wanted?: 'choices' | 'none',
  keys?: (string | undefined)[],
): Filter {
  // A cell with several values (tags) offers each
  const parts = cells.map((cell) => cell.split(SEPARATOR).map(normalise));
  const values = [...new Set(parts.flat().filter((value) => value !== ''))];
  // What a value sorts by: its cell's value, else its text
  const keyOfValue = new Map<string, string>();

  parts.forEach((cell, index) => {
    for (const value of cell) {
      if (!keyOfValue.has(value))
        keyOfValue.set(
          value,
          cell.length > 1 ? value : (keys?.[index] ?? value),
        );
    }
  });

  // A table of posts says which of its columns filter (lib/data-table.mjs)
  if (wanted === 'none') return { type: 'none' };
  if (
    values.length < 2 ||
    (wanted !== 'choices' &&
      (values.length > MAX_CHOICES || values.length > cells.length / 2))
  )
    return { type: 'none' };

  return {
    type: 'choices',
    values: values.sort((a, b) =>
      compare(kind, keyOfValue.get(a) ?? a, keyOfValue.get(b) ?? b),
    ),
  };
}

/** What's picked in a column: any of these values */
export type Picked = Set<string>;

/**
 * Which rows to show: those whose cell is one of the values picked, in
 * every column with something picked.
 */
export function matches(row: string[], picked: Map<number, Picked>): boolean {
  for (const [column, values] of picked) {
    // Any of a cell's values (tags) picked
    if (
      values.size &&
      !(row[column] ?? '')
        .split(SEPARATOR)
        .some((value) => values.has(normalise(value)))
    )
      return false;
  }

  return true;
}
