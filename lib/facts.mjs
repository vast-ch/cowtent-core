import { stars } from './rating.mjs';
import { SEPARATOR } from './table-format.mjs';
import { namesOf } from './expression.mjs';
import { cellOf, labelOf, OWN, readValue, valuesOf } from './views.mjs';

/**
 * A post's facts: the table before its story, by its post view
 * (view.yaml, lib/views.mjs).
 *
 * The view's `facts:` are its rows, in that order, any of the fields of
 * site/facts.yaml. Without them, its date is the first row, then every key
 * of the front matter in the order written, but the post's own (title,
 * tags, published, listed, width, excerpt, view) and its places on the
 * way (points:, the route's map's); then each field worked out from them
 * (compute:, like pace) when the post has what it needs, and its links
 * last. A key looks like its field says (its words, type and format);
 * without one, like its value:
 *
 *   location: Grindelwald           text, Markdown links too
 *   distance: 53.1                  a number, as written
 *   winner: "4:48:26"               h:mm or h:mm:ss: a duration
 *   website: https://…              a link
 *   region: [Bern, Valais]          a list
 *   links: { Strava: https://… }    a link each
 *
 * A field's format: (site/facts.yaml, its words in the language files)
 * can read other fields: top's, top(top, position, finishers),
 * "{a, number, ::precision-integer} % ({b} of {c})", is "18 % (34 of
 * 190)", and position and finishers are no rows of their own. A fact whose format reads a
 * field the post hasn't, or worked out from one, is none.
 *
 * Its label is the field's words in the language files (data.<key>, a
 * view's own under views.<view>.data), else the key: `category-position`
 * reads "Category position", `Parking` as it is. A text or stars field
 * the home (`home`, its view) has in its filter: links each value to the
 * home, filtered by it.
 *
 * A field with a scale: (site/facts.yaml) has its colour, `scale` 0 to 1,
 * where its value is among the home's posts (`scales`, scalesOf in
 * lib/views.mjs), as its table colours it.
 *
 * Also the numbers the sidebar filters by (lib/fact-limits.mjs) and the
 * points for the route's map, as they are.
 */
export function factsOf(
  view,
  layout,
  meta,
  path,
  language,
  home = view,
  scales = {},
) {
  const fail = (message) => {
    throw new Error(`${path}: ${message} (${view.path})`);
  };
  const values = valuesOf(view, meta, path);
  // Its date first, the day it was, then its other keys; not its places
  // on the way (points:), which are the route's map's
  const isPoints = (key) =>
    view.columns.find((column) => column.keys.includes(key))?.type === 'points';
  const keys = [
    'date',
    ...Object.keys(meta).filter((key) => !OWN.includes(key)),
  ].filter(
    (key) => meta[key] !== undefined && meta[key] !== null && !isPoints(key),
  );
  // Its links (references:) last, the fields worked out from its facts
  // (pace) before them: not those of its own keys (year) or of none
  // (count())
  const isLinks = (key) =>
    typeof meta[key] === 'object' && !Array.isArray(meta[key]);
  const ofFacts = (column) => {
    const names = namesOf(column.tree);

    return (
      names.length > 0 &&
      names.every((name) => {
        const other = view.columns.find((c) => c.id === name);

        return other.tree ? ofFacts(other) : !OWN.includes(name);
      })
    );
  };
  const computed = view.columns
    .filter((column) => column.tree && ofFacts(column))
    .filter((column) => values[column.id] !== undefined)
    .map((column) => column.id);
  const ids = layout?.facts ?? [
    ...keys.filter((key) => !isLinks(key)),
    ...computed,
    ...keys.filter(isLinks),
  ];

  const rowOf = (id) => {
    const own = view.columns.find(
      (column) =>
        column.id === id &&
        (layout?.facts !== undefined ||
          column.keys.includes(id) ||
          computed.includes(id)),
    );
    const column = own ?? columnOf(id, meta[id], view, fail);
    const value = own
      ? values[id]
      : readValue(column, meta[id], (message) => fail(`${id} ${message}`));

    if (value === undefined) return undefined;

    const cell = cellOf(column, value, language, path, values);

    if (cell.parts.length === 0) return undefined;
    // A word the home filters by links to it, filtered by the word
    const filter =
      (home.settings.filter ?? []).includes(column.id) &&
      ['text', 'stars'].includes(column.type)
        ? {
            key: column.id,
            values:
              column.type === 'stars'
                ? [stars(value)]
                : cell.value.split(SEPARATOR),
          }
        : undefined;

    // Its colour on its field's scale, as its folder's list has it
    const scale = scales[column.id]?.(value);

    return {
      key: id,
      label: labelOf(column.label, language, column.words),
      parts: cell.parts,
      ...(scale !== undefined && { scale: Number(scale) }),
      ...(column.type === 'stars' && { stars: value }),
      ...(filter && { filter }),
    };
  };
  const built = ids.map((id) => [id, rowOf(id)]).filter(([, row]) => row);
  // The fields a fact's format reads are no rows of their own
  const read = new Set(
    built.flatMap(([id]) =>
      (
        view.columns.find((column) => column.id === id)?.format?.fields ?? []
      ).filter((field) => field !== id),
    ),
  );
  const rows = built.filter(([id]) => !read.has(id)).map(([, row]) => row);

  const typed = Object.fromEntries(
    ['rating', 'distance', 'ascent', 'duration', 'points']
      .filter((key) => meta[key] !== undefined && meta[key] !== null)
      .map((key) => [key, key === 'duration' ? String(meta[key]) : meta[key]]),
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
    label: labelFor(id),
    words: [`views.${view.kind}.${view.name}.facts.${id}`, `facts.${id}`],
    valueWords: [
      `views.${view.kind}.${view.name}.values.${id}`,
      `values.${id}`,
    ],
  };
}

// category-position → Category position
function labelFor(key) {
  if (/[A-Z\s]/.test(key[0]) || /\s/.test(key)) return key;

  const words = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .toLowerCase();

  return words[0].toUpperCase() + words.slice(1);
}
