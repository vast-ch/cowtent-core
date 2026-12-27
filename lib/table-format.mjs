/**
 * How a number of a table template's column reads (lib/data-table.mjs), in
 * the build for its cells and in the browser for the totals of the rows
 * shown (app/components/smart-table.gts), so both read the same.
 *
 *   number     1,234.5 km, 11.1 %: `decimals` after the point (none by
 *              default, so a year is 2025), thousands grouped from
 *              10,000 up, then the unit
 *   duration   minutes as 6:45:49
 *   pace       minutes a unit as 14:58 /km
 *   stars      1 to 5 as ★★★★☆
 */
export function formatNumber(
  value,
  { format = 'number', unit, decimals },
  locale,
) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '';

  if (format === 'duration') return clock(value, true);
  if (format === 'pace') return withUnit(clock(value, false), unit);
  if (format === 'stars') {
    const stars = Math.max(0, Math.min(5, Math.round(value)));

    return '★'.repeat(stars) + '☆'.repeat(5 - stars);
  }

  // min2: 2025 and 4020 m as they are, 12,345 grouped
  const text = value.toLocaleString(locale, {
    minimumFractionDigits: decimals ?? 0,
    maximumFractionDigits: decimals ?? 0,
    useGrouping: 'min2',
  });

  return withUnit(text, unit);
}

// 405.82 minutes → 6:45:49 (with hours), 14.97 → 14:58 (minutes a km)
function clock(minutes, hours) {
  const seconds = Math.round(minutes * 60);
  const pad = (n) => String(n).padStart(2, '0');

  if (!hours) return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;

  return `${Math.floor(seconds / 3600)}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function withUnit(text, unit) {
  return unit ? `${text} ${unit}` : text;
}

/**
 * The total of a column over some rows' values: sum, avg, min, max, or
 * count (of the rows with a value). Undefined when none has one.
 */
export function totalOf(kind, values) {
  const numbers = values.filter(
    (value) => typeof value === 'number' && Number.isFinite(value),
  );

  if (kind === 'count') return values.filter((v) => v !== undefined).length;
  if (!numbers.length) return undefined;

  switch (kind) {
    case 'sum':
      return numbers.reduce((a, b) => a + b, 0);
    case 'avg':
      return numbers.reduce((a, b) => a + b, 0) / numbers.length;
    case 'min':
      return Math.min(...numbers);
    case 'max':
      return Math.max(...numbers);
    default:
      return undefined;
  }
}

export const TOTALS = ['sum', 'avg', 'min', 'max', 'count'];

// Between the values of a cell with several (tags) in its data-value: the
// browser splits them to filter by each (app/content/smart-table.ts)
export const SEPARATOR = '\u001f';

/**
 * The colour scale of tables of posts (scale: in tables/*.yaml) by default:
 * Frontile's green, yellow and red, so right in every theme
 */
export const SCALE_COLOURS = [
  'var(--color-success-mild)',
  'var(--color-warning-mild)',
  'var(--color-danger-mild)',
];

/**
 * The colour at where of a scale (0 the lowest value, 1 the highest):
 * the colours (scale-colours: in site.yaml) spread evenly over it, each
 * stretch between two of them mixed in a straight line
 */
export function scaleColour(where, colours = SCALE_COLOURS) {
  if (colours.length === 1) return colours[0];

  const at = Math.min(Math.max(where, 0), 1) * (colours.length - 1);
  const from = Math.min(Math.floor(at), colours.length - 2);
  const part = Math.round((at - from) * 100);

  return `color-mix(in oklch, ${colours[from + 1]} ${part}%, ${colours[from]})`;
}
