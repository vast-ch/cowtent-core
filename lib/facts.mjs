import { stars } from './rating.mjs';
import { SEPARATOR } from './table-format.mjs';
import { cellOf, labelOf, OWN, readValue, valuesOf } from './views.mjs';

/**
 * A post's facts: the table before its story and in the feed, drawn by a
 * view's layout `as: detail` (lib/views.mjs). A post's own page uses core's
 * index view (views/index.yaml), or the blog's in its place.
 *
 * The layout's `facts:` are its rows, in that order, any of the view's
 * columns. Without them, every key of the front matter is a row, in the
 * order written, but the post's own (title, date, tags, published, listed,
 * width). A key looks like the view's column of its name says (its words,
 * type, unit and decimals); without one, like its value:
 *
 *   location: Grindelwald           text, Markdown links too
 *   distance: 53.1                  a number, its decimals as written
 *   winner: "4:48:26"               h:mm or h:mm:ss: a duration
 *   website: https://…              a link
 *   region: [Bern, Valais]          a list
 *   points: [{ name, altitude }…]   the places on the way
 *   links: { Strava: https://… }    a link each
 *
 * Its label is the column's words in the language files
 * (views.<view>.columns.<key>), else the key: `category-position` reads
 * "Category position", `Parking` as it is. A text or stars column with
 * `filter: true` links each value to the front page, filtered by it, if
 * the front page (`home`, the index view) has that filter.
 *
 * Also the numbers the sidebar filters by (lib/fact-limits.mjs) and the
 * points for the route's map, as they are.
 */
export function factsOf(view, layout, meta, path, language, home = view) {
  const fail = (message) => {
    throw new Error(`${path}: ${message} (${view.path})`);
  };
  const values = valuesOf(view, meta, path);
  const ids =
    layout?.facts ??
    Object.keys(meta).filter(
      (key) =>
        !OWN.includes(key) && meta[key] !== undefined && meta[key] !== null,
    );

  const rows = ids
    .map((id) => {
      const own = view.columns.find(
        (column) =>
          column.id === id &&
          (layout?.facts !== undefined || column.keys.includes(id)),
      );
      const column = own ?? columnOf(id, meta[id], view.name, fail);
      const value = own
        ? values[id]
        : readValue(column, meta[id], (message) => fail(`${id} ${message}`));

      if (value === undefined) return undefined;

      const cell = cellOf(column, value, language);
      const homeColumn = home.columns.find((one) => one.id === column.id);
      const filter =
        column.filter &&
        homeColumn?.filter &&
        ['text', 'stars'].includes(column.type)
          ? {
              key: column.id,
              values:
                column.type === 'stars'
                  ? [stars(value)]
                  : cell.value.split(SEPARATOR),
            }
          : undefined;

      return {
        key: id,
        label: labelOf(column.label, language, column.words),
        html: cell.html,
        ...(column.type === 'stars' && { stars: value }),
        ...(filter && { filter }),
      };
    })
    .filter(Boolean);

  const typed = Object.fromEntries(
    ['rating', 'distance', 'ascent', 'duration', 'movingTime', 'points']
      .filter((key) => meta[key] !== undefined && meta[key] !== null)
      .map((key) => [
        key,
        ['duration', 'movingTime'].includes(key)
          ? String(meta[key])
          : meta[key],
      ]),
  );

  return rows.length || Object.keys(typed).length
    ? { ...typed, rows }
    : undefined;
}

const TIME = /^\d+:[0-5]\d(:[0-5]\d)?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const URL = /^https?:\/\//;

// A key no column describes: a column like its value
function columnOf(id, raw, view, fail) {
  const scalar = (one) => ['string', 'number', 'boolean'].includes(typeof one);
  let type = 'text';
  let decimals;

  if (Array.isArray(raw)) {
    if (raw.every((one) => typeof one?.name === 'string')) type = 'points';
    else if (!raw.every(scalar)) {
      fail(
        `${id} is a list of maps: only places on the way (name, altitude) show`,
      );
    }
  } else if (raw instanceof Date) {
    type = 'date';
  } else if (typeof raw === 'object') {
    if (!Object.values(raw).every((url) => URL.test(String(url)))) {
      fail(`${id} is a map: only links (a label and its URL each) show`);
    }
    type = 'links';
  } else if (typeof raw === 'number') {
    type = 'number';
    decimals = String(raw).split('.')[1]?.length ?? 0;
  } else if (TIME.test(String(raw))) {
    type = 'duration';
  } else if (DATE.test(String(raw))) {
    type = 'date';
  } else if (URL.test(String(raw))) {
    type = 'url';
  }

  return {
    id,
    keys: [id],
    type,
    decimals,
    label: labelFor(id),
    words: [`views.${view}.columns.${id}`, `columns.${id}`],
    valueWords: [`views.${view}.values.${id}`, `values.${id}`],
  };
}

// category-position → Category position, movingTime → Moving time
function labelFor(key) {
  if (/[A-Z\s]/.test(key[0]) || /\s/.test(key)) return key;

  const words = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .toLowerCase();

  return words[0].toUpperCase() + words.slice(1);
}

/**
 * The facts as an HTML table, for the feed.
 */
export function factsTable(facts) {
  if (!facts?.rows.length) return '';

  const rows = facts.rows
    .map(({ label, html }) => `<tr><th>${label}</th><td>${html}</td></tr>`)
    .join('');

  return `<table>${rows}</table>`;
}
