import { join, posix } from 'node:path';

import { fromHtml } from 'hast-util-from-html';
import { toString } from 'hast-util-to-string';
import { SKIP, visit } from 'unist-util-visit';
import { parse as parseYaml } from 'yaml';

import { evaluate, namesOf, parse, tabOf } from './expression.mjs';
import { inline } from './inline.mjs';
import { partsOf } from './links.mjs';
import { filesOf } from './route.mjs';
import { tagName } from './language.mjs';
import { limitsOf, rangeName, rangeNames } from './limits.mjs';
import { dataOf } from './site.mjs';
import { namesIn, readYaml } from './yaml.mjs';
import { formatNumber, SEPARATOR, totalOf, TOTALS } from './table-format.mjs';

/**
 * Views of posts (README, "Pages and views of posts"): a view in views/
 * is one way of showing posts: which are its rows (`where:`, by their
 * fields; without it every listed post), which fields it shows
 * (`columns:`) and filters by (`filter:`), and how (`as:` a table, bar
 * charts, the theme's list of posts, or a post's page, detail,
 * lib/facts.mjs), sorted, in tabs, in groups. What each field is, read
 * from the front matter or worked out from the others, is site/data.yaml,
 * the same for every view. Core has adventures, adventure, races-all,
 * races-statistics and race; a blog's own views/<name>.yaml adds one or
 * takes the place of core's.
 *
 * A page shows one with a fenced block, and says which page each field
 * opens (`links:`, a field and the file of a page showing a detail view):
 *
 *   ```view
 *   view: races-all
 *   links:
 *     title: ../race/index.md
 *     location: ../adventure/index.md
 *   ```
 *
 * It's written at build time as a plain table marked to sort and filter,
 * with each cell's value and each column's kind and total
 * (app/components/smart-table.gts turns it into Frontile's Table, with the
 * totals of the rows shown). The prerender and the feed keep the plain
 * table.
 */

const CORE = join(import.meta.dirname, '../views');

const TYPES = [
  'title',
  'text',
  'date',
  'number',
  'stars',
  'money',
  'duration',
  'pace',
  'url',
  // A list of the post's tags, filtered by each one
  'tags',
  // Places on the way, in order: { name, altitude, link, latitude, longitude }
  'points',
  // label: URL, a link each
  'links',
];

/**
 * The keys of the post itself, not its data: a post's page doesn't show
 * them as facts (lib/facts.mjs), though a view's columns can read them
 */
export const OWN = [
  'title',
  'date',
  'tags',
  'published',
  'listed',
  'width',
  'excerpt',
  // Not in the front matter: what the build adds to it (lib/content.mjs)
  'id',
  'path',
  'source',
];

const TIME = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * The views of a blog by name: core's, and the blog's in its own views/
 * folder, which win.
 */
export function readViews(contentDir) {
  const views = new Map();
  const fields = readData(contentDir);

  for (const dir of [CORE, join(contentDir, 'views')]) {
    for (const name of namesIn(dir)) {
      const path = join(dir, `${name}.yaml`);

      if (!/^[a-z][a-z0-9-]*$/.test(name)) {
        throw new Error(
          `${path}: a view's name is a word like races, small letters and -`,
        );
      }

      views.set(name, readView(name, readYaml(join(dir, name)), path, fields));
    }
  }

  return views;
}

/**
 * The fields of the posts' front matter, what each one is (data:, in
 * site/data.yaml or site/index.yaml): core's, and the blog's own in the
 * place of core's of the same name. Every view reads them.
 */
export function readData(contentDir) {
  return fieldsOf(dataOf(contentDir));
}

/** Fields checked, from a map of id to { field, path } */
export function readFields(raw) {
  // A field's id is its key in the map, in the order written (an id
  // starts with a letter, so no number key goes first)
  const fields = [...raw].map(([id, { field, path }]) =>
    readColumn(id, field, (message) => {
      throw new Error(`${path}: ${message}`);
    }),
  );
  const ids = fields.map((field) => field.id);

  for (const field of fields) {
    if (field.compute === undefined) continue;

    try {
      field.tree = parse(field.compute, ids);
    } catch (error) {
      throw new Error(
        `${raw.get(field.id).path}: ${field.id}: ${error.message}`,
      );
    }
  }

  // A computed field can't need itself, through others or not
  const byId = new Map(fields.map((field) => [field.id, field]));
  const visiting = new Set();
  const check = (id) => {
    const field = byId.get(id);

    if (!field.tree) return;
    if (visiting.has(id)) {
      throw new Error(`${raw.get(id).path}: ${id} needs itself`);
    }
    visiting.add(id);
    for (const name of namesOf(field.tree)) check(name);
    visiting.delete(id);
  };

  for (const id of ids) check(id);

  return fields;
}

/** Fields from a plain map, for a view of its own (the tests) */
export function fieldsOf(map, path = 'site/data.yaml') {
  return readFields(
    new Map(Object.entries(map).map(([id, field]) => [id, { field, path }])),
  );
}

let coreFields;

/**
 * A view checked: every mistake in it is an error that says where. Its
 * fields are the blog's (readData), else core's.
 */
export function readView(
  name,
  raw,
  path = `views/${name}.yaml`,
  fields = (coreFields ??= readData('/nowhere')),
) {
  const fail = (message) => {
    throw new Error(`${path}: ${message}`);
  };

  if (!raw || typeof raw !== 'object') fail('must be a map');

  const unknown = Object.keys(raw).filter(
    (key) =>
      ![
        'where',
        'columns',
        'filter',
        'map',
        'gallery',
        'cover',
        'as',
        'sort',
        'group',
        'tabs',
        'tab',
        'facts',
      ].includes(key),
  );

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);
  // Every field, each worded as the view's own, else every view's
  const columns = fields.map((field) => ({
    ...field,
    // Its words in the language files (languages/<language>.yaml): the
    // view's own, else every view's (data.<id>), else its id
    words: [`views.${name}.data.${field.id}`, `data.${field.id}`],
    // A text's values can be worded in the language files
    // (values.<field>.<value>): Ultra is Ultralauf
    valueWords: [`views.${name}.values.${field.id}`, `values.${field.id}`],
  }));
  const ids = columns.map((column) => column.id);

  // How it shows them
  const { where, map, gallery, cover, ...shown } = raw;
  const settings = checkTabs(readLayout(shown, ids, fail), fail);
  // Files of each post, worked out in its folder by files()
  // (lib/route.mjs): a post's page's GPX files on its map and the photos
  // of its gallery, and in any view its cover
  const files = (key, source) => {
    if (source === undefined) return undefined;
    if (key !== 'cover' && settings.as !== 'detail') {
      fail(`${key}: is a post's page's, as: detail`);
    }
    try {
      const tree = parse(String(source), []);

      regexesOf(tree).forEach(([pattern, flags]) => new RegExp(pattern, flags));

      return tree;
    } catch (error) {
      fail(`${key}: ${error.message}`);
    }
  };

  // Its posts: those whose values are the where's (where: { tags: race });
  // without it, every post on the front page
  readLayout({ where }, ids, fail);

  return {
    name,
    path,
    where,
    map: files('map', map),
    gallery: files('gallery', gallery),
    cover: files('cover', cover),
    columns,
    settings,
  };
}

/** Whether a view is a post's page (as: detail): a page with it has one of
 * each of its posts, /<page>/<post id> */
export function isDetail(view) {
  return view?.settings.as === 'detail';
}

/**
 * The page every post has, its address in the feed, in links between
 * posts and wherever a post is named: /adventure/<post id>
 */
export const ADVENTURE = 'adventure';

// The regular expressions of an expression's files() calls, to check them
function regexesOf(tree) {
  if (tree.call === 'files') {
    return [tree.args.map((arg) => arg.text)];
  }

  return [tree.args, tree.left, tree.right, tree.value]
    .flat()
    .filter(Boolean)
    .flatMap(regexesOf);
}

const PHOTO = /\.(jpe?g|png|webp|avif)$/i;

// A view's files of a post, its key worked out in the post's folder
// (files(), lib/route.mjs), those of a kind
function viewFiles(view, key, postDir, kind) {
  if (view?.[key] === undefined) return [];

  return [
    evaluate(view[key], {}, { files: (p, f) => filesOf(postDir, p, f) }) ?? [],
  ]
    .flat()
    .filter(({ file } = {}) => kind.test(file ?? ''));
}

/** The GPX files on the map of a post's page in a detail view, its map: */
export function mapFiles(view, postDir) {
  return viewFiles(view, 'map', postDir, /\.gpx$/i);
}

/** The photos of the gallery of a post's page in a detail view, its gallery: */
export function galleryFiles(view, postDir) {
  return viewFiles(view, 'gallery', postDir, PHOTO);
}

/** A post's cover in a view, the first photo of its cover: */
export function coverFile(view, postDir) {
  return viewFiles(view, 'cover', postDir, PHOTO)[0];
}

function readColumn(id, settings, fail) {
  // Nothing under it (`position:`): a number, read by its id
  const raw = settings ?? {};

  if (!/^[a-z][\w-]*$/i.test(id)) {
    fail(`${id}: a field's name is a word like distance`);
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    fail(`${id}: must be a map of its settings`);
  }
  const known = [
    'key',
    'compute',
    'type',
    'unit',
    'decimals',
    'total',
    'scale',
  ];
  const unknown = Object.keys(raw).filter((key) => !known.includes(key));

  if (unknown.length) fail(`${id} has unknown ${unknown.join(', ')}`);
  if (raw.key !== undefined && raw.compute !== undefined) {
    fail(`${id} has key: or compute:, not both`);
  }

  // Without key: or compute:, the key of the same name in the front matter
  const keys =
    raw.key !== undefined
      ? [raw.key].flat()
      : raw.compute === undefined
        ? [id]
        : [];

  for (const key of keys) {
    if (typeof key !== 'string') fail(`${id}: key: must be a path`);
  }

  const type = raw.type ?? 'number';

  if (!TYPES.includes(type)) {
    fail(`${id}: type: ${type} is not one of ${TYPES.join(', ')}`);
  }
  if (raw.compute !== undefined && !isNumeric(type)) {
    fail(`${id}: a computed column is a number, not ${type}`);
  }
  if (raw.total !== undefined && !TOTALS.includes(raw.total)) {
    fail(`${id}: total: is one of ${TOTALS.join(', ')}`);
  }
  if (raw.scale !== undefined) {
    if (!['up', 'down'].includes(raw.scale)) {
      fail(
        `${id}: scale: is up (the lowest green, the highest red) or down, got ${JSON.stringify(raw.scale)}`,
      );
    }
    if (!isNumeric(type)) fail(`${id}: only numbers have a scale:`);
  }
  if (raw.decimals !== undefined && !Number.isInteger(raw.decimals)) {
    fail(`${id}: decimals: must be a whole number`);
  }

  return {
    id,
    keys,
    compute: raw.compute,
    type,
    label: id,
    unit: raw.unit,
    decimals: raw.decimals,
    total: raw.total,
    scale: raw.scale,
  };
}

function readLayout(raw, ids, fail) {
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== 'object') fail('must be a map');

  const unknown = Object.keys(raw).filter(
    (key) =>
      ![
        'where',
        'sort',
        'columns',
        'filter',
        'group',
        'tabs',
        'tab',
        'as',
        'facts',
      ].includes(key),
  );

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);

  const column = (id, what) => {
    if (!ids.includes(id)) {
      fail(
        `${what}: there is no field ${id} in site/data.yaml, only ${ids.join(', ')}`,
      );
    }
  };

  if (
    raw.where !== undefined &&
    (raw.where === null ||
      typeof raw.where !== 'object' ||
      Array.isArray(raw.where))
  ) {
    fail('where: must be a map, a field and the value it has');
  }
  for (const id of Object.keys(raw.where ?? {})) column(id, 'where');
  if (raw.facts !== undefined) {
    if (raw.as !== 'detail') fail("facts: is for a post's page, as: detail");
    if (!Array.isArray(raw.facts)) fail('facts: must be a list of fields');
    for (const id of raw.facts) column(id, 'facts');
  }
  if (raw.sort !== undefined)
    column(String(raw.sort).replace(/^-/, ''), 'sort');
  if (raw.group !== undefined) column(raw.group, 'group');
  // tabs: null in a block takes away its view's
  if (raw.tabs !== undefined && raw.tabs !== null)
    column(String(raw.tabs).replace(/^-/, ''), 'tabs');
  for (const key of ['columns', 'filter']) {
    if (raw[key] === undefined) continue;
    if (!Array.isArray(raw[key])) fail(`${key}: must be a list of fields`);
    for (const id of raw[key]) column(id, key);
  }

  return raw;
}

// A layout's or block's settings all together: the tab it opens on needs tabs
function checkTabs(settings, fail) {
  if (settings.tab !== undefined && (settings.tabs ?? null) === null) {
    fail('tab: is the tab it opens on, it needs tabs:');
  }
  if (
    settings.as !== undefined &&
    !['table', 'graph', 'list', 'detail'].includes(settings.as)
  ) {
    fail(
      `as: is table (the default), graph, list or detail, got ${JSON.stringify(settings.as)}`,
    );
  }
  if (settings.as === 'graph' && settings.group === undefined) {
    fail('as: graph draws a group: a chart a column, the groups along it');
  }
  if (settings.tab !== undefined) {
    try {
      tabOf(settings.tab);
    } catch (error) {
      fail(`tab: ${error.message}`);
    }
  }

  return settings;
}

const isNumeric = (type) =>
  ['number', 'stars', 'money', 'duration', 'pace'].includes(type);

/**
 * A label in the blog's language: its words in the language files (the
 * first of keys there, like views.races-all.columns.distance or
 * columns.distance), else `label`, the column's id
 */
export function labelOf(label, language, keys) {
  return String(wordsOf(language, keys) ?? label);
}

/** The words of the first of keys the language files have */
export function wordsOf(language, keys, suffix = '') {
  return [keys ?? []]
    .flat()
    .map((key) => language.messages[`${key}${suffix}`])
    .find((words) => words !== undefined);
}

/**
 * Whether a post is a row of a view: its values are the view's where:,
 * or, without one, it's on the front page
 */
export function isIn(view, meta) {
  // A post's page is every post's, listed: false too
  if (view.where === undefined) return isDetail(view) || meta.listed !== false;

  return Object.entries(view.where).every(([id, wanted]) => {
    const column = view.columns.find((c) => c.id === id);
    const key = column.keys.find((k) => get(meta, k) !== undefined);
    let value;

    try {
      value =
        key === undefined
          ? undefined
          : readValue(column, get(meta, key), (m) => {
              throw new Error(m);
            });
    } catch {
      return false;
    }

    return [wanted].flat().some((one) => matches(value, one));
  });
}

/** The views a post is a row of */
export function viewsOf(views, meta) {
  return [...views.values()].filter((view) => isIn(view, meta));
}

const get = (object, path) =>
  path
    .split('.')
    .reduce(
      (value, key) =>
        value !== null && typeof value === 'object' ? value[key] : undefined,
      object,
    );

/**
 * A post's values in a template's columns, by column id: numbers for the
 * numbers (durations in minutes), dates as YYYY-MM-DD, { amount, currency }
 * for money, text for the rest. Every value is checked against its column.
 */
export function valuesOf(template, meta, path = meta.path ?? meta.id) {
  // The keys the post has, read flat from its front matter
  const fail = (message) => {
    throw new Error(`${path}: ${message} (${template.path})`);
  };

  const values = {};

  for (const column of template.columns) {
    if (column.compute !== undefined) continue;

    const key = column.keys.find((k) => get(meta, k) !== undefined);

    if (key === undefined) continue;

    values[column.id] = readValue(column, get(meta, key), (message) =>
      fail(`${key} ${message}`),
    );
  }

  // The computed ones, each after those it needs
  const done = new Set();
  const compute = (column) => {
    if (done.has(column.id)) return;
    done.add(column.id);

    for (const name of namesOf(column.tree)) {
      const other = template.columns.find((c) => c.id === name);

      if (other.tree) compute(other);
    }

    const numbers = Object.fromEntries(
      Object.entries(values).map(([id, value]) => [
        id,
        typeof value === 'object' && value !== null ? value.amount : value,
      ]),
    );
    const value = evaluate(column.tree, numbers);

    if (value !== undefined) values[column.id] = value;
  };

  for (const column of template.columns) if (column.tree) compute(column);

  return values;
}

export function readValue(column, raw, fail) {
  switch (column.type) {
    case 'title':
      if (typeof raw === 'object') fail('must be text');

      return String(raw);
    // A text, or a few (region: [Bern, Fribourg]), filtered by each
    case 'text':
      if (Array.isArray(raw) && raw.every((one) => typeof one !== 'object')) {
        return raw.map(String);
      }
      if (typeof raw === 'object') fail('must be text, or a list of texts');

      return String(raw);
    case 'url':
      if (!/^https?:\/\//.test(String(raw)))
        fail(`must be a URL, got ${JSON.stringify(raw)}`);

      return String(raw);
    case 'date': {
      const date = new Date(raw);

      if (Number.isNaN(date.getTime()))
        fail(`must be YYYY-MM-DD, got ${JSON.stringify(raw)}`);

      return date.toISOString().slice(0, 10);
    }
    case 'duration':
    case 'pace': {
      const match = String(raw).match(TIME);

      if (!match) fail(`must be h:mm or h:mm:ss, got ${JSON.stringify(raw)}`);

      const [, h, m, s = '0'] = match;

      return +h * 60 + +m + +s / 60;
    }
    case 'tags':
      if (!Array.isArray(raw) || raw.some((tag) => typeof tag !== 'string')) {
        fail(`must be a list of tags, got ${JSON.stringify(raw)}`);
      }

      return raw;
    case 'stars':
      if (!(Number.isInteger(raw) && raw >= 1 && raw <= 5)) {
        fail(`must be 1, 2, 3, 4 or 5, got ${JSON.stringify(raw)}`);
      }

      return raw;
    case 'money':
      return moneyOf(raw, fail);
    case 'points':
      return readPoints(raw, fail);
    case 'links':
      if (
        raw === null ||
        typeof raw !== 'object' ||
        Array.isArray(raw) ||
        !Object.values(raw).every((url) => /^https?:\/\//.test(String(url)))
      ) {
        fail('must be a map of links, each a label and its URL');
      }

      return Object.fromEntries(
        Object.entries(raw).map(([label, url]) => [label, String(url)]),
      );
    default:
      if (typeof raw !== 'number')
        fail(`must be a plain number, got ${JSON.stringify(raw)}`);

      return raw;
  }
}

// 149, "CHF 149", "149 CHF", "€40", "EUR 35.50"
function moneyOf(raw, fail) {
  if (typeof raw === 'number') return { amount: raw };

  const match = String(raw)
    .trim()
    .match(/^([^\d\s.,-]*)\s*(\d+(?:[.,]\d{1,2})?)\s*([^\d\s.,-]*)$/u);

  if (!match || (match[1] && match[3])) {
    fail(`must be an amount like 149 or CHF 149, got ${JSON.stringify(raw)}`);
  }

  const currency = match[1] || match[3] || undefined;

  return { amount: Number(match[2].replace(',', '.')), currency };
}

// A cell as a link to href, unless it's empty or has links of its own
function linked(cell, href) {
  return href && cell.html !== '' && !cell.html.includes('<a ')
    ? { ...cell, html: `<a href="${escape(href)}">${cell.html}</a>` }
    : cell;
}

/** A cell: its HTML, and the value it sorts and filters by */
export function cellOf(column, value, language) {
  if (value === undefined) return { html: '', value: '' };

  const locale = language.locale;

  switch (column.type) {
    case 'title':
      return { html: escape(value), value: String(value) };
    case 'text': {
      // Worded in the language files (type Ultra is Ultralauf), else as
      // written, Markdown links too; a list's each, apart in its value
      const cells = [value].flat().map((one) => {
        const words = wordsOf(language, column.valueWords, `.${one}`);

        return words === undefined
          ? { html: inline(one), value: String(one) }
          : { html: escape(String(words)), value: String(words) };
      });

      return {
        html: cells.map((cell) => cell.html).join(', '),
        value: cells.map((cell) => cell.value).join(SEPARATOR),
      };
    }
    case 'tags': {
      const names = value.map((tag) => tagName(language, tag));

      return {
        html: escape(names.join(', ')),
        value: names.join(SEPARATOR),
      };
    }
    case 'points':
      return {
        html: value
          .map(({ name, altitude, link }) => {
            const label = link
              ? `<a href="${escape(link)}">${escape(name)}</a>`
              : escape(name);

            return altitude === undefined
              ? label
              : `${label} (${formatNumber(altitude, { unit: 'm' }, locale)})`;
          })
          .join(' → '),
        value: value.map(({ name }) => name).join(SEPARATOR),
      };
    case 'links':
      return {
        html: Object.entries(value)
          .map(
            ([label, url]) => `<a href="${escape(url)}">${escape(label)}</a>`,
          )
          .join(' · '),
        value: Object.keys(value).join(SEPARATOR),
      };
    case 'url':
      return {
        html: `<a href="${escape(value)}">${escape(hostOf(value))}</a>`,
        value: String(value),
      };
    case 'date':
      return {
        html: escape(
          new Date(value).toLocaleDateString(locale, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }),
        ),
        value,
      };
    case 'money': {
      const amount = typeof value === 'object' ? value.amount : value;
      const currency = typeof value === 'object' ? value.currency : undefined;

      return {
        html: escape(
          formatNumber(amount, { unit: currency ?? column.unit }, locale),
        ),
        value: String(amount),
      };
    }
    default:
      return {
        html: escape(formatNumber(value, formatOf(column), locale)),
        value: String(value),
      };
  }
}

// How the browser formats the column's numbers too (lib/table-format.mjs)
function formatOf(column) {
  const format =
    {
      duration: 'duration',
      pace: 'pace',
      stars: 'stars',
    }[column.type] ?? 'number';

  return { format, unit: column.unit, decimals: column.decimals };
}

const kindOf = (column) =>
  column.type === 'date' ? 'date' : isNumeric(column.type) ? 'number' : 'text';

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * A view block's settings: the view, a layout of it, and any of the
 * layout's settings to change.
 */
export function readSpec(source, views, fail) {
  let raw;

  try {
    raw = parseYaml(source) ?? {};
  } catch (error) {
    fail(`the view block isn't YAML: ${error.message}`);
  }

  if (typeof raw !== 'object') fail('the view block must be a map');

  const unknown = Object.keys(raw).filter(
    (key) =>
      ![
        'view',
        'links',
        'where',
        'sort',
        'columns',
        'filter',
        'group',
        'tabs',
        'tab',
        'graph',
      ].includes(key),
  );

  if (unknown.length) fail(`the view block has unknown ${unknown.join(', ')}`);

  const template = views.get(raw.view);

  if (!template) {
    fail(
      `the view block needs a view:, one of ${[...views.keys()].join(', ')}`,
    );
  }

  // eslint-disable-next-line no-unused-vars
  const { view: _, links, ...own } = raw;
  const settings = {
    ...template.settings,
    ...readLayout(
      own,
      template.columns.map((c) => c.id),
      (message) => fail(`the view block: ${message}`),
    ),
  };

  // tabs: null takes away the view's tabs, and the one it opened on
  if (own.tabs === null && own.tab === undefined) delete settings.tab;
  checkTabs(settings, (message) => fail(`the view block: ${message}`));
  if (links !== undefined) {
    settings.links = linksOf(links, settings, (message) =>
      fail(`the view block: links: ${message}`),
    );
  }
  if (settings.as === 'list' && settings.links?.title === undefined) {
    fail(
      "the view block: a list's cards open its title's page, say which: links: title: ../adventure/index.md",
    );
  }
  if (isDetail(template) && Object.keys(raw).length > 1) {
    fail(`the view block: ${template.name} is a post's page, just view:`);
  }

  return { template, settings };
}

/**
 * A view block's links: each a field it shows and the page it opens,
 * written as the file of the page from the page's own (../race/index.md),
 * read as the page's id (race). A list's only field is its title; a graph
 * opens nothing.
 */
function linksOf(links, settings, fail) {
  if (typeof links !== 'object' || links === null || Array.isArray(links)) {
    fail('a field and the page it opens, like title: ../race/index.md');
  }

  const shown =
    settings.as === 'list'
      ? ['title']
      : settings.as === 'table'
        ? (settings.columns ?? [])
        : [];

  return Object.fromEntries(
    Object.entries(links).map(([field, file]) => {
      if (!shown.includes(field)) {
        fail(
          shown.length
            ? `${field} isn't shown, only ${shown.join(', ')}`
            : `a ${settings.as} opens no page`,
        );
      }

      const page = /^pages\/([a-z0-9-]+)\/index\.md$/.exec(
        typeof file === 'string' ? posix.join('pages/page', file) : '',
      )?.[1];

      if (!page) {
        fail(
          `${field}: ${JSON.stringify(file)} is no page, one is like ../race/index.md`,
        );
      }

      return [field, page];
    }),
  );
}

/**
 * The rows of a table: the posts of its template, each with its values,
 * picked by `where` and in the order of `sort`: without one, by its date
 * column, the oldest first, else by its title column.
 */
export function rowsOf(template, posts, { where = {}, sort } = {}) {
  sort ??= defaultSort(template);

  const rows = posts
    .filter((post) => isIn(template, post))
    .map((post) => ({ post, values: valuesOf(template, post, post.path) }))
    .filter(({ values }) =>
      Object.entries(where).every(([id, wanted]) =>
        [wanted].flat().some((one) => matches(values[id], one)),
      ),
    );

  if (sort === undefined) return rows;

  const id = String(sort).replace(/^-/, '');
  const sign = String(sort).startsWith('-') ? -1 : 1;

  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => {
      const x = plain(a.row.values[id]);
      const y = plain(b.row.values[id]);

      if (x === undefined || y === undefined) {
        return x === y ? a.index - b.index : x === undefined ? 1 : -1;
      }

      const order =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y));

      return sign * order || a.index - b.index;
    })
    .map(({ row }) => row);
}

// A table's order without sort:: its date, else its title
function defaultSort(template) {
  const by = (type) =>
    template.columns.find((column) => column.type === type)?.id;

  return by('date') ?? by('title');
}

// What a column's numbers are counted in along an axis or in its ranges:
// a time in hours (its values are minutes), a pace in none of its own
const countUnit = (column) =>
  column.type === 'duration'
    ? 'h'
    : column.type === 'pace'
      ? undefined
      : column.unit;

// A number in filter: filters by ranges, not its values
const filtersByRanges = (column, filter) =>
  filter.includes(column.id) &&
  isNumeric(column.type) &&
  column.type !== 'stars';

// Money's amount; anything else, a list too, as it is
const plain = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value.amount
    : value;

// A date matches its year or month too: date: 2025, date: 2025-08
function matches(value, wanted) {
  const v = plain(value);

  if (v === undefined) return wanted === null;
  if (typeof v === 'number') return v === Number(wanted);
  // A list (tags, region: [Bern, Fribourg]) matches each of its values
  if (Array.isArray(v)) return v.some((one) => String(one) === String(wanted));

  return String(v) === String(wanted) || String(v).startsWith(`${wanted}-`);
}

/**
 * What a table block shows: its columns, its rows' cells, the tabs, the
 * colour scales and the ranges to filter by; for as: graph, the graph's
 * data. renderTable writes it as HTML (the feed), viewDataOf hands it to
 * the app (app/components/view-block.gts).
 */
function modelOf(spec, { posts, language }) {
  const { template, settings } = spec;
  const byId = new Map(template.columns.map((column) => [column.id, column]));
  // The Filter's fields; a list has no columns but them
  const filter = settings.filter ?? [];
  let columns = (
    settings.as === 'list' ? filter : (settings.columns ?? [])
  ).map((id) => byId.get(id));
  const picked = rowsOf(template, posts, {
    where: settings.where,
    sort: settings.group === undefined ? settings.sort : undefined,
  });

  // A tab a value of a column, like the sheets of a spreadsheet: the
  // column itself leaves the table, its value is on each row
  const tabsBy =
    settings.tabs === undefined ||
    settings.tabs === null ||
    settings.group !== undefined
      ? undefined
      : byId.get(String(settings.tabs).replace(/^-/, ''));
  const tabOf = (values) =>
    tabsBy ? cellOf(tabsBy, values[tabsBy.id], language).value : undefined;
  const tabs = tabsBy
    ? orderedTabs(picked, tabsBy, tabOf, String(settings.tabs).startsWith('-'))
    : undefined;

  if (tabsBy) columns = columns.filter((column) => column.id !== tabsBy.id);

  // Prices in the currency they're all in; in several, they don't add up
  columns = columns.map((column) => {
    if (column.type !== 'money') return column;

    const currencies = new Set(
      picked
        .map(({ values }) => values[column.id])
        .filter((value) => value !== undefined)
        .map((value) => value.currency ?? column.unit),
    );

    return currencies.size > 1
      ? { ...column, total: undefined }
      : { ...column, unit: [...currencies][0] ?? column.unit };
  });

  let rows = picked.map(({ post, values }) => ({
    id: post.id,
    values,
    tab: tabOf(values),
    cells: columns.map((column) => cellOf(column, values[column.id], language)),
  }));

  // One row a value of the group column, the others' totals (a column
  // computed count() counts its rows)
  if (settings.group !== undefined) {
    const group = byId.get(settings.group);
    const totals = columns.filter((column) => column.total && column !== group);
    const groups = new Map();

    for (const row of rows) {
      const key = plain(row.values[group.id]);

      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row.values);
    }

    const grouped = [...groups].map(([key, members]) => {
      const values = {
        [group.id]: key,
        ...Object.fromEntries(
          totals.map((column) => [
            column.id,
            totalOf(
              column.total,
              members.map((m) => plain(m[column.id])),
            ),
          ]),
        ),
      };

      return { values };
    });

    columns = [group, ...totals];

    const sort = String(settings.sort ?? group.id);
    const id = sort.replace(/^-/, '');
    const sign = sort.startsWith('-') ? -1 : 1;

    grouped.sort((a, b) => {
      const x = a.values[id];
      const y = b.values[id];

      if (x === undefined || y === undefined) return x === undefined ? 1 : -1;

      return (
        sign *
        (typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y)))
      );
    });

    rows = grouped.map(({ values }) => ({
      values,
      cells: columns.map((column) =>
        cellOf(
          column.type === 'money' ? { ...column, type: 'number' } : column,
          values[column.id],
          language,
        ),
      ),
    }));
  }

  // A colour scale, like a spreadsheet's conditional formatting: where a
  // value is between the lowest and the highest of every post of the
  // template (or every group), whatever the filter; 0 green, 1 red
  const everyRow =
    settings.group === undefined
      ? rowsOf(template, posts).map(({ values }) => values)
      : rows.map(({ values }) => values);
  const scales = columns.map((column) => {
    if (!column.scale) return undefined;

    const numbers = everyRow
      .map((values) => plain(values[column.id]))
      .filter((value) => typeof value === 'number' && Number.isFinite(value));
    const min = Math.min(...numbers);
    const max = Math.max(...numbers);

    if (!(max > min)) return undefined;

    return (value) => {
      const v = plain(value);

      if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;

      const at = (v - min) / (max - min);

      return (column.scale === 'down' ? 1 - at : at).toFixed(2);
    };
  });

  if (settings.as === 'graph') {
    return { graph: graphDataOf(columns, rows, language) };
  }

  // A number in filter: filters by ranges, worked out here from
  // every row, as they don't change while a reader filters
  // (lib/limits.mjs, the sidebar's too): their names on its header, each
  // cell's own on it
  const ranges = columns.map((column) => {
    if (!filtersByRanges(column, filter) || settings.group !== undefined)
      return;

    const unit = countUnit(column);
    const numberOf = (value) => {
      const v = plain(value);

      if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) return;

      return column.type === 'duration' ? v / 60 : v;
    };
    const limits = limitsOf(
      rows
        .map((row) => numberOf(row.values[column.id]))
        .filter((value) => value !== undefined),
    );

    if (limits.length === 0) return;

    return {
      names: rangeNames(limits, unit),
      of: (value) => {
        const number = numberOf(value);

        return number === undefined
          ? undefined
          : rangeName(limits, number, unit);
      },
    };
  });

  return {
    template,
    settings,
    filter,
    columns,
    rows,
    tabs,
    tabsBy,
    scales,
    ranges,
  };
}

/**
 * What the build says of a column, the same in the HTML (its header's
 * data- attributes) and to the app: its kind, number format, total,
 * filter and ranges
 */
function columnDataOf(column, index, { rows, filter, ranges }) {
  const { format, decimals } = formatOf(column);

  return {
    // Its key in the filter's query parameter (app/content/table-filter.ts)
    id: column.id,
    kind: kindOf(column),
    format:
      kindOf(column) !== 'number'
        ? undefined
        : column.type === 'money'
          ? 'number'
          : format,
    unit: column.unit,
    decimals,
    total: column.total,
    // Several values a cell, filtered by each (tags, a list of texts)
    multiple:
      column.type === 'tags' ||
      rows.some((row) => Array.isArray(row.values[column.id])),
    filter: filter.includes(column.id) ? 'choices' : undefined,
    // A number filters by its ranges (< 20 km), not its values
    ranges: ranges[index]?.names,
  };
}

/**
 * A table block as HTML, for the feed: a table marked to sort and filter,
 * its columns' kinds, formats and totals on the headers, each cell's value
 * on it, and the totals of every row in the footer. A field in links:
 * opens the post on its page.
 */
export function renderTable(spec, { posts, language, link }) {
  const model = modelOf(spec, { posts, language });

  if (model.graph) return graphOf(model.graph, language);

  const { template, settings, filter, columns, rows, tabs, tabsBy, scales } =
    model;
  const ranges = model.ranges;

  const header = columns
    .map((column, index) => {
      const data = columnDataOf(column, index, { rows, filter, ranges });
      const attributes = {
        'data-id': data.id,
        'data-kind': data.kind,
        'data-format': data.format,
        'data-unit': data.unit,
        'data-decimals': data.decimals,
        'data-total': data.total,
        'data-multiple': data.multiple ? '' : undefined,
        'data-filter': data.filter,
        'data-ranges': data.ranges && JSON.stringify(data.ranges),
      };

      return `<th${attributesOf(attributes)}>${escape(labelOf(column.label, language, column.words))}</th>`;
    })
    .join('');

  const body = rows
    .map(
      (row) =>
        `<tr${attributesOf({
          'data-tab': row.tab || undefined,
          'data-post': settings.as === 'list' ? row.id : undefined,
        })}>${row.cells
          .map(
            (cell, index) =>
              `<td${attributesOf({
                'data-value': cell.value,
                'data-scale': scales[index]?.(row.values[columns[index].id]),
                'data-range': ranges[index]?.of(row.values[columns[index].id]),
              })}>${
                row.id !== undefined && settings.links?.[columns[index].id]
                  ? linked(
                      cell,
                      link(`${settings.links[columns[index].id]}/${row.id}`),
                    ).html
                  : cell.html
              }</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');

  const totals = columns.map((column) =>
    column.total
      ? totalOf(
          column.total,
          rows.map((row) => plain(row.values[column.id])),
        )
      : undefined,
  );
  const footer = totals.some((total) => total !== undefined)
    ? `<tfoot><tr>${columns
        .map((column, index) => {
          if (index === 0 && totals[0] === undefined) {
            return `<td>${escape(language.t('post.table.total'))}</td>`;
          }

          const unit = column.unit;

          return `<td>${
            totals[index] === undefined
              ? ''
              : escape(
                  formatNumber(
                    totals[index],
                    {
                      ...formatOf(column),
                      ...(column.type === 'money' && { format: 'number' }),
                      unit,
                    },
                    language.locale,
                  ),
                )
          }</td>`;
        })
        .join('')}</tr></tfoot>`
    : '';

  const table = attributesOf({
    'data-table': template.name,
    'data-tabs': tabs && JSON.stringify(tabs),
    'data-tab-label': tabsBy && labelOf(tabsBy.label, language, tabsBy.words),
    // Its key in the filter's query parameter: ?filter=year:2019
    'data-tab-id': tabsBy?.id,
    'data-tab-default':
      tabs && settings.tab !== undefined ? String(settings.tab) : undefined,
  });

  // as: list: the posts as the theme lists them, drawn in the browser
  // from the table's data (app/components/smart-table.gts); hidden, as
  // it's not what's shown
  // Its posts' cards open its title's page (data-link)
  const list =
    settings.as === 'list'
      ? ` data-list="" data-link="${escape(settings.links.title)}" hidden=""`
      : '';

  return `<table data-sort="" data-filter=""${list}${table}><thead><tr>${header}</tr></thead><tbody>${body}</tbody>${footer}</table>`;
}

/**
 * A table block for the app (app/components/view-block.gts): as: list or
 * table, its columns and rows as SmartTable takes them (each cell's HTML,
 * text and value, the post of each row, the page a column opens, from
 * links:); as: graph, the graph's data.
 */
export function viewDataOf(spec, { posts, language }) {
  const model = modelOf(spec, { posts, language });

  if (model.graph) {
    return { as: 'graph', graph: model.graph, locale: language.locale };
  }

  const { template, settings, filter, columns, rows, tabs, tabsBy, scales } =
    model;
  const ranges = model.ranges;

  return {
    as: settings.as,
    sort: true,
    filter: true,
    view: template.name,
    // A list's cards open its title's page
    link: settings.as === 'list' ? settings.links.title : undefined,
    data: {
      headers: columns.map((column) =>
        labelOf(column.label, language, column.words),
      ),
      columns: columns.map((column, index) => ({
        ...columnDataOf(column, index, { rows, filter, ranges }),
        link: settings.links?.[column.id],
      })),
      tabs: tabs && {
        values: tabs,
        label: labelOf(tabsBy.label, language, tabsBy.words),
        id: tabsBy.id,
        initial: settings.tab === undefined ? undefined : String(settings.tab),
      },
      rows: rows.map((row) => ({
        tab: row.tab || undefined,
        post: row.id,
        parts: row.cells.map((cell) => partsOf(cell.html)),
        text: row.cells.map((cell) =>
          toString(fromHtml(cell.html, { fragment: true })),
        ),
        values: row.cells.map((cell) => cell.value),
        scales: row.cells.map((_, index) => {
          const scale = scales[index]?.(row.values[columns[index].id]);

          return scale === undefined ? undefined : Number(scale);
        }),
        ranges: row.cells.map((_, index) =>
          ranges[index]?.of(row.values[columns[index].id]),
        ),
      })),
    },
  };
}

// The tabs' values in the column's order, or the other way with -
function orderedTabs(rows, column, tabOf, descending) {
  const tabs = new Map();

  for (const { values } of rows) {
    const tab = tabOf(values);

    if (tab && !tabs.has(tab)) tabs.set(tab, plain(values[column.id]));
  }

  return [...tabs]
    .sort(([, x], [, y]) => {
      const order =
        typeof x === 'number' && typeof y === 'number'
          ? x - y
          : String(x).localeCompare(String(y));

      return descending ? -order : order;
    })
    .map(([tab]) => tab);
}

function attributesOf(attributes) {
  return Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${escape(value)}"`)
    .join('');
}

/**
 * Turns every ```view block into its table. `table(source)` makes the
 * HTML (the feed); `view(source)` the number of the block's data instead,
 * a <cowtent-view> in its place that the page's template draws as a
 * ViewBlock (lib/template.mjs), none for a block that draws nothing (a
 * detail view's). Without either (the excerpt, a test) the blocks stay
 * code.
 */
export function remarkDataTables({ table, view } = {}) {
  return (tree) => {
    if (!table && !view) return;

    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'view' || !parent) return;

      if (table) {
        parent.children[index] = { type: 'html', value: table(node.value) };

        return;
      }

      const number = view(node.value);

      if (number === undefined) {
        parent.children.splice(index, 1);

        return [SKIP, index];
      }

      parent.children[index] = {
        type: 'viewBlock',
        data: { hName: 'cowtent-view', hProperties: { dataView: number } },
      };
    });
  };
}

function escape(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * as: graph: a bar chart a column but the first, the groups along it,
 * drawn in the browser (app/content/table-graph.ts) from data-graph: each
 * chart's title, what it says to a screen reader and its bars' numbers.
 * No table is written to be replaced.
 */
function graphDataOf(columns, rows, language) {
  const labels = rows.map((row) => String(plain(row.values[columns[0].id])));
  const charts = columns.slice(1).map((column) => {
    const index = columns.indexOf(column);
    const format = formatOf(column);
    const values = rows.map((row) => {
      const value = row.cells[index].value;

      return value === undefined || value === '' ? null : Number(value);
    });
    // The unit in brackets, as charts have it in Europe: Distance [km]
    const unit = countUnit(column);
    const name = labelOf(column.label, language, column.words);
    const title = unit ? `${name} [${unit}]` : name;
    const said = labels
      .map((label, i) =>
        values[i] === null
          ? undefined
          : `${label} ${formatNumber(values[i], format, language.locale)}`,
      )
      .filter(Boolean)
      .join(', ');

    return { title, label: `${title}: ${said}`, values, format };
  });

  return { labels, charts };
}

function graphOf(graph, language) {
  return `<div class="table-graph not-prose my-6 grid gap-8"${attributesOf({
    'data-graph': JSON.stringify(graph),
    'data-locale': language.locale,
  })}></div>`;
}

function readPoints(points, fail) {
  if (!Array.isArray(points)) fail('must be a list of places');

  return points.map((point, index) => {
    const at = (message) => fail(`[${index}] ${message}`);

    if (typeof point?.name !== 'string' || !point.name.trim()) {
      at('needs a name');
    }
    if (point.altitude !== undefined && typeof point.altitude !== 'number') {
      at(`altitude must be a plain number (${point.name})`);
    }
    if (point.link !== undefined && !/^https?:\/\//.test(point.link)) {
      at(`link must be a URL (${point.name})`);
    }
    if ((point.latitude === undefined) !== (point.longitude === undefined)) {
      at(`needs both latitude and longitude, or neither (${point.name})`);
    }
    if (
      point.latitude !== undefined &&
      !(
        typeof point.latitude === 'number' &&
        Math.abs(point.latitude) <= 90 &&
        typeof point.longitude === 'number' &&
        Math.abs(point.longitude) <= 180
      )
    ) {
      at(
        `latitude and longitude must be degrees, like 46.5503 and 7.9047 (${point.name})`,
      );
    }

    const unknown = Object.keys(point).filter(
      (key) =>
        !['name', 'altitude', 'link', 'latitude', 'longitude'].includes(key),
    );

    if (unknown.length) at(`has unknown ${unknown} (${point.name})`);

    return point;
  });
}
