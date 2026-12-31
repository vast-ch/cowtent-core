import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';

import { evaluate, namesOf, parse } from './expression.mjs';
import { inline } from './inline.mjs';
import { joined, linkPart, textOf } from './links.mjs';
import { filesOf } from './route.mjs';
import { tagName } from './language.mjs';
import { limitsOf, rangeName, rangeNames } from './limits.mjs';
import { foldersOf } from './content.mjs';
import { factFieldsOf, fileSetsOf } from './site.mjs';
import { readWidth } from './width.mjs';
import { readYaml } from './yaml.mjs';
import {
  formatNumber,
  SEPARATOR,
  totalOf,
  TOTALS,
  withPattern,
} from './table-format.mjs';

/**
 * Views of posts (README, "Folders and views"): how the posts of a folder
 * of posts/ look, in its view.yaml over the ones under it (viewOf).
 * A view is
 *
 * - post:, the page of a post (lib/facts.mjs): its facts, map, gallery
 *   and cover;
 * - lists:, ways of showing the folder's posts, each a page of the menu
 *   by its name: which are its rows (`where:`, by their fields; without
 *   it every post of the folder), which fields it shows (`columns:`) and
 *   filters by (`filter:`), and how (`as:` a table, bar charts or the
 *   theme's list of posts), sorted, in tabs, in groups, a page at a time.
 *   A title opens its post's page.
 *
 * A folder's view.yaml is over its parent folder's, up to posts/, over
 * core's posts/view.yaml: its post: key by key, its lists: whole (viewOf). What each field is, read from the front matter
 * or worked out from the others, is site/facts.yaml, the same for every
 * view.
 *
 * A list's table is written at build time as a plain table marked to sort
 * and filter, with each cell's value and each column's kind and total
 * (app/components/smart-table.gts turns it into Frontile's Table, with the
 * totals of the rows shown).
 */

const CORE = join(import.meta.dirname, '../posts/view');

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
  'section',
  'path',
  'source',
];

const TIME = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/;

/** Core's view, its posts/view.yaml, under every blog's: `{ raw, path }` */
export function coreView() {
  return { raw: readYaml(CORE), path: `${CORE}.yaml` };
}

/**
 * The view of a folder of posts/ (a folder of posts or a post's): its
 * view.yaml over its parent folder's, up to posts/view.yaml, over core's
 * posts/view.yaml. Each over the one under it: its post: key by key, its
 * lists: in place of the other's. `{ raw, path }`, the path the nearest
 * view.yaml's.
 */
export function viewOf(contentDir, dir) {
  const posts = join(contentDir, 'posts');
  const dirs = [];

  for (
    let at = dir;
    at === posts || at.startsWith(posts + sep);
    at = dirname(at)
  ) {
    dirs.unshift(at);
  }

  return dirs.reduce((under, at) => {
    const path = join(at, 'view.yaml');

    if (!existsSync(path)) return under;

    return {
      raw: over(readYaml(join(at, 'view')) ?? {}, path, under.raw),
      path,
    };
  }, coreView());
}

// A view.yaml over the view under it
function over(raw, path, under) {
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${path}: must be a map`);
  }

  const unknown = Object.keys(raw).filter(
    (key) => !['post', 'lists'].includes(key),
  );

  if (unknown.length) {
    throw new Error(
      `${path}: has unknown ${unknown.join(', ')}, a view has post: and lists:`,
    );
  }

  return {
    post: { ...under.post, ...raw.post },
    lists: raw.lists ?? under.lists,
  };
}

// A field's format: its name in the language files (formats.<name>) and
// the fields it reads, {a} {b}...: km is km(<the field>),
// top(top, position, finishers) three
function readFormat(id, raw, fail) {
  if (raw === undefined) return undefined;

  const match = /^([a-z][\w-]*)(?:\(([^()]*)\))?$/i.exec(String(raw).trim());

  if (!match) {
    fail(`${id}: format: is a format's name, its fields in () when more`);
  }

  return {
    name: match[1],
    fields:
      match[2] === undefined
        ? [id]
        : match[2].split(',').map((field) => field.trim()),
  };
}

/** A field's format's words, from the language files (formats.<name>) */
export function patternOf(column, language) {
  if (column.format === undefined) return undefined;

  const words = language.messages[`formats.${column.format.name}`];

  if (words === undefined) {
    throw new Error(
      `${column.id}: format: ${column.format.name} is in no language file, formats: ${column.format.name}:`,
    );
  }

  return String(words);
}

/**
 * A folder's view (viewOf), checked: `{ path, post, lists }`, each list
 * with its name, title and width
 */
export function sectionView({ post, lists }, path, fields, files) {
  if (post === undefined) fail(path, 'needs post:, how a post looks');
  if (!lists || typeof lists !== 'object' || Array.isArray(lists)) {
    fail(path, 'needs lists:, a map of the lists of its posts by name');
  }
  if (!Object.keys(lists).length) fail(path, 'lists: needs a list');

  return {
    path,
    post: readView('post', post, path, fields, 'posts', files),
    lists: Object.entries(lists).map(([name, list]) => {
      if (!/^[a-z][a-z0-9-]*$/.test(name)) {
        fail(
          path,
          `lists: ${name}: a list's name is a word like stats, small letters and -`,
        );
      }

      const { title, width, ...shown } = list ?? {};

      return {
        ...readView(name, shown, `${path} (lists: ${name})`, fields, 'lists'),
        // Its name in the menu and its page's title (listTitle)
        title: title === undefined ? undefined : String(title),
        width: readWidth({ width }, `${path} (lists: ${name})`),
      };
    }),
  };
}

/**
 * A list's name in the menu and its page's title: its title:, else its
 * words in the language files (lists.<name>.title), else its name in
 * words: year-by-year is "Year by year"
 */
export const listTitle = (list, language) =>
  list.title ??
  language.messages[`lists.${list.name}.title`] ??
  `${list.name[0].toUpperCase()}${list.name.slice(1)}`.replace(/-/g, ' ');

const fail = (path, message) => {
  throw new Error(`${path}: ${message}`);
};

/**
 * The folders of posts/ (lib/content.mjs), in the menu's order, a folder
 * of posts with its view (post:, lists:), viewOf its folder
 */
export function readSections(contentDir) {
  const fields = readFactFields(contentDir);
  const files = readFileSets(contentDir);

  return foldersOf(contentDir).map((folder) => {
    if (folder.page) return folder;

    // Its view.yaml over the ones under it, so a setting it doesn't have,
    // commented out or not there, is theirs
    const { raw, path } = viewOf(contentDir, folder.dir);
    const { post, lists } = sectionView(raw, path, fields, files);
    // The posts with a view.yaml of their own: their pages by it, its
    // post: over the folder's
    const postViews = Object.fromEntries(
      readdirSync(folder.dir, { withFileTypes: true })
        .filter(
          (entry) =>
            entry.isDirectory() &&
            existsSync(join(folder.dir, entry.name, 'view.yaml')),
        )
        .map(({ name }) => {
          const dir = join(folder.dir, name);
          const own = viewOf(contentDir, dir);

          if (readYaml(join(dir, 'view'))?.lists !== undefined) {
            fail(own.path, "a post's view.yaml has only post:, its page");
          }

          return [
            dir,
            readView('post', own.raw.post, own.path, fields, 'posts', files),
          ];
        }),
    );

    return { ...folder, view: path, post, lists, postViews };
  });
}

/**
 * The menu (app/components/explore.gts), a folder of posts/ an entry, in
 * order: a page's link, a folder's with one list its link, with more a
 * heading over a link each. The home's first list or page is /.
 */
export function menuOf(sections, home, language) {
  const first = (section) =>
    section.id === home
      ? { route: 'index', models: [] }
      : { route: 'section', models: [section.id] };

  return sections.map((section) =>
    section.page || section.lists.length === 1
      ? { label: section.label, ...first(section) }
      : {
          label: section.label,
          items: section.lists.map((list, index) => ({
            label: listTitle(list, language),
            ...(index === 0
              ? first(section)
              : { route: 'item', models: [section.id, list.name] }),
          })),
        },
  );
}

/**
 * A post's page's view: its own folder's view.yaml over its section's,
 * else its section's
 */
export function postViewOf(sections, meta, path = meta.path ?? meta.id) {
  const section = sectionOfPost(sections, meta, path);

  return section.postViews[dirname(path)] ?? section.post;
}

/** A post's section, by its section id (lib/content.mjs) */
export function sectionOfPost(sections, meta, path = meta.path ?? meta.id) {
  const section = sections.find((s) => s.id === meta.section && !s.page);

  if (!section) throw new Error(`${path}: is in no folder of posts`);

  return section;
}

/**
 * The fields of the posts' front matter, what each one is (in
 * site/facts.yaml or site/index.yaml): core's, and the blog's own in the
 * place of core's of the same name. Every view reads them.
 */
export function readFactFields(contentDir) {
  return fieldsOf(factFieldsOf(contentDir));
}

/**
 * The sets of a post's files its page shows (site/files.yaml), by name,
 * each checked: `{ match, flags }`, its regular expression and its flags
 */
export function readFileSets(contentDir) {
  return Object.fromEntries(
    Object.entries(fileSetsOf(contentDir)).map(([name, set]) => {
      const { match, flags, ...rest } = set ?? {};
      const wrong = (message) => fail('site/files.yaml', `${name}: ${message}`);

      if (Object.keys(rest).length) {
        wrong(`has unknown ${Object.keys(rest).join(', ')}`);
      }
      if (typeof match !== 'string') {
        wrong('needs match:, a regular expression on the paths');
      }
      try {
        new RegExp(match, flags);
      } catch (error) {
        wrong(error.message);
      }

      return [
        name,
        { match, flags: flags === undefined ? undefined : String(flags) },
      ];
    }),
  );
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

  // A format reads fields there are; each of them, to read it with
  for (const field of fields) {
    if (field.format === undefined) continue;
    for (const name of field.format.fields) {
      if (!ids.includes(name)) {
        throw new Error(
          `${raw.get(field.id).path}: ${field.id}: format: there is no field ${name}`,
        );
      }
    }
    field.format.columns = field.format.fields.map((name) =>
      fields.find((other) => other.id === name),
    );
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
export function fieldsOf(map, path = 'site/facts.yaml') {
  return readFields(
    new Map(Object.entries(map).map(([id, field]) => [id, { field, path }])),
  );
}

let coreFields;
let coreFiles;

/**
 * A view checked: every mistake in it is an error that says where. Its
 * fields and its sets of files are the blog's (readFactFields,
 * readFileSets), else core's.
 */
export function readView(
  name,
  raw,
  path,
  fields = (coreFields ??= readFactFields('/nowhere')),
  kind = 'lists',
  fileSets = (coreFiles ??= readFileSets('/nowhere')),
) {
  path ??= `${name}/view.yaml`;

  const fail = (message) => {
    throw new Error(`${path}: ${message}`);
  };

  if (!raw || typeof raw !== 'object') fail('must be a map');

  const keys =
    kind === 'posts'
      ? ['map', 'gallery', 'cover', 'facts']
      : [
          'where',
          'columns',
          'graphs',
          'filter',
          'as',
          'sort',
          'group',
          'tabs',
          'per-page',
          'pins',
          'colour',
          'x',
          'y',
          'size',
        ];
  const unknown = Object.keys(raw).filter((key) => !keys.includes(key));

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);
  // Every field, each worded as the view's own, else every view's
  const columns = fields.map((field) => ({
    ...field,
    // Its words in the language files (languages/<language>.yaml): a
    // list's own (lists.<name>.facts.<id>), else every view's (facts.<id>),
    // else its id
    words: [
      ...(kind === 'lists' ? [`lists.${name}.facts.${field.id}`] : []),
      `facts.${field.id}`,
    ],
    // A text's values can be worded in the language files
    // (values.<field>.<value>): Ultra is Ultralauf
    valueWords: [
      ...(kind === 'lists' ? [`lists.${name}.values.${field.id}`] : []),
      `values.${field.id}`,
    ],
  }));
  const ids = columns.map((column) => column.id);

  if (kind === 'posts') {
    // Files of the post, a set of site/files.yaml by its name
    // (lib/route.mjs): the GPX files on its map, the photos of its gallery,
    // its cover
    const files = (key) => {
      if (raw[key] === undefined) return undefined;
      if (!Object.hasOwn(fileSets, raw[key])) {
        fail(
          `${key}: there is no ${raw[key]} in site/files.yaml, only ${Object.keys(fileSets).join(', ')}`,
        );
      }

      return fileSets[raw[key]];
    };

    if (raw.facts !== undefined) {
      if (!Array.isArray(raw.facts)) fail('facts: must be a list of fields');
      for (const id of raw.facts) {
        if (!ids.includes(id)) {
          fail(
            `facts: there is no field ${id} in site/facts.yaml, only ${ids.join(', ')}`,
          );
        }
      }
    }

    return {
      name,
      path,
      kind,
      map: files('map'),
      gallery: files('gallery'),
      cover: files('cover'),
      columns,
      settings: { facts: raw.facts },
    };
  }

  // Its posts: those of its folder whose values are the where's
  // (where: { type: Ultra }); without it, every post of its folder
  const { where, ...shown } = raw;
  const settings = checkTabs(readLayout(shown, ids, fail), fail);

  readLayout({ where }, ids, fail);

  // A map's pins: places on the way, all of a field's or one by its place
  if ((settings.as === 'map') !== (settings.pins !== undefined)) {
    fail('as: map has pins:, the places on the way it pins, and only it');
  }
  if (settings.colour !== undefined) {
    const byId = new Map(columns.map((column) => [column.id, column]));

    if (!['map', 'scatter-graph'].includes(settings.as)) {
      fail('colour: is for as: map or scatter-graph');
    }
    // A scatter graph's dots take any field's: a value each its colour
    if (settings.as === 'map' && !byId.get(settings.colour)?.scale) {
      fail(
        `colour: ${settings.colour} has no scale: in site/facts.yaml, the colours its pins take`,
      );
    }
  }
  // A scatter graph's dots: a post each, at its x: and y:, as big as its
  // size:
  for (const key of ['x', 'y', 'size']) {
    if (settings[key] === undefined) continue;
    if (settings.as !== 'scatter-graph') {
      fail(`${key}: is for a scatter graph, as: scatter-graph`);
    }
    const id = String(settings[key]).replace(/^-/, '');

    if (!isNumeric(columns.find((c) => c.id === id).type)) {
      fail(`${key}: ${id} is no number`);
    }
    if (key === 'size' && id !== settings[key]) {
      fail('size: is a field, no - before it');
    }
  }
  if (
    settings.as === 'scatter-graph' &&
    (settings.x === undefined || settings.y === undefined)
  ) {
    fail('as: scatter-graph has x: and y:, the fields across and up');
  }
  if (settings.as === 'map') {
    const byId = new Map(columns.map((column) => [column.id, column]));

    if (!Array.isArray(settings.pins) || !settings.pins.length) {
      fail('pins: is a list of places on the way: points, or points[0]');
    }
    settings.pins = settings.pins.map((pin) => {
      const match = /^([a-z][\w-]*)(?:\[(-?\d+)\])?$/.exec(String(pin));

      if (!match) {
        fail(`pins: ${pin} is a field, or one of its places: points[0]`);
      }
      if (byId.get(match[1])?.type !== 'points') {
        fail(`pins: ${match[1]} is no type: points field`);
      }

      return {
        id: match[1],
        at: match[2] === undefined ? undefined : Number(match[2]),
      };
    });
  }

  return { name, path, kind, where, columns, settings };
}

const PHOTO = /\.(jpe?g|png|webp|avif)$/i;

// A view's files of a post, its set's in the post's folder
// (site/files.yaml, lib/route.mjs), those of a kind
function viewFiles(view, key, postDir, kind) {
  if (view?.[key] === undefined) return [];

  return filesOf(postDir, view[key].match, view[key].flags).filter(({ file }) =>
    kind.test(file),
  );
}

/** The GPX files on the map of a post's page, its view's map: */
export function mapFiles(view, postDir) {
  return viewFiles(view, 'map', postDir, /\.gpx$/i);
}

/** The photos of the gallery of a post's page, its view's gallery: */
export function galleryFiles(view, postDir) {
  return viewFiles(view, 'gallery', postDir, PHOTO);
}

/** A post's cover, the first photo of its view's cover: */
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
  const known = ['key', 'compute', 'format', 'type', 'total', 'scale'];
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
  return {
    id,
    keys,
    compute: raw.compute,
    format: readFormat(id, raw.format, fail),
    type,
    label: id,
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
        'graphs',
        'filter',
        'group',
        'tabs',
        'as',
        'per-page',
        'pins',
        'colour',
        'x',
        'y',
        'size',
      ].includes(key),
  );

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);

  const column = (id, what) => {
    if (!ids.includes(id)) {
      fail(
        `${what}: there is no field ${id} in site/facts.yaml, only ${ids.join(', ')}`,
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
  if (raw.sort !== undefined)
    column(String(raw.sort).replace(/^-/, ''), 'sort');
  if (raw.group !== undefined) column(raw.group, 'group');
  for (const key of ['x', 'y', 'size']) {
    if (raw[key] !== undefined) column(String(raw[key]).replace(/^-/, ''), key);
  }
  // tabs: null in a block takes away its view's
  if (raw.tabs !== undefined && raw.tabs !== null)
    column(String(raw.tabs).replace(/^-/, ''), 'tabs');
  for (const key of ['columns', 'graphs', 'filter']) {
    if (raw[key] === undefined) continue;
    if (!Array.isArray(raw[key])) fail(`${key}: must be a list of fields`);
    for (const id of raw[key]) column(id, key);
  }

  return raw;
}

// A list's settings all together
function checkTabs(settings, fail) {
  if (
    settings.as !== undefined &&
    !['table', 'list', 'map', 'bar-graph', 'scatter-graph'].includes(
      settings.as,
    )
  ) {
    fail(
      `as: is table (the default), list, map, bar-graph or scatter-graph, got ${JSON.stringify(settings.as)}`,
    );
  }
  // A graph's charts are its graphs:, a table's columns its columns:
  if ((settings.as === 'bar-graph') !== (settings.graphs !== undefined)) {
    fail(
      'as: bar-graph has graphs:, the fields it draws a chart each, and only it',
    );
  }
  if (settings.as === 'bar-graph' && settings.columns !== undefined) {
    fail('as: bar-graph draws its graphs:, not columns:');
  }
  if (settings.as === 'bar-graph' && settings.group === undefined) {
    fail('as: bar-graph draws a group: a chart a column, the groups along it');
  }
  if (settings['per-page'] !== undefined) {
    if (settings.as !== 'list') fail('per-page: is for a list, as: list');
    if (!Number.isInteger(settings['per-page']) || settings['per-page'] < 1) {
      fail('per-page: is how many posts a page shows, a whole number');
    }
  }
  return settings;
}

const isNumeric = (type) =>
  ['number', 'stars', 'money', 'duration', 'pace'].includes(type);

/**
 * A label in the blog's language: its words in the language files (the
 * first of keys there, like views.lists.races-all.facts.distance or
 * data.distance), else `label`, the column's id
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
 * Whether a post of a list's folder is a row of it: its values are the
 * list's where:, any without one
 */
export function isIn(view, meta) {
  if (view.where === undefined) return true;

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

/** The lists of its section a post is a row of */
export function viewsOf(section, meta) {
  return section.lists.filter((view) => isIn(view, meta));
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

/**
 * A cell: its parts to show (lib/links.mjs), and the value it sorts and
 * filters by; `from` the file of the post it is of, for its links
 */
export function cellOf(column, value, language, from, values) {
  if (value === undefined) return { parts: [], value: '' };

  const locale = language.locale;

  switch (column.type) {
    case 'title':
      return { parts: [String(value)], value: String(value) };
    case 'text': {
      // In its format with the others it reads: place(country, region,
      // location) "{a} - {b} - {c}", none when one of them has none
      if (column.format !== undefined) {
        const text = withPattern(
          patternOf(column, language),
          formatTexts(
            column,
            textOf(
              cellOf({ ...column, format: undefined }, value, language, from)
                .parts,
            ),
            language,
            from,
            values,
          ),
          locale,
        );

        return text === undefined
          ? { parts: [], value: '' }
          : { parts: [text], value: text };
      }

      // Worded in the language files (country Norway is Norwegen), else
      // as written, Markdown links too; a list's each, apart in its value
      const cells = [value].flat().map((one) => {
        const words = wordsOf(language, column.valueWords, `.${one}`);

        return words === undefined
          ? { parts: inline(String(one), from), value: String(one) }
          : { parts: [String(words)], value: String(words) };
      });

      return {
        parts: joined(
          cells.map((cell) => cell.parts),
          ', ',
        ),
        value: cells.map((cell) => cell.value).join(SEPARATOR),
      };
    }
    case 'tags': {
      const names = value.map((tag) => tagName(language, tag));

      return {
        parts: [names.join(', ')],
        value: names.join(SEPARATOR),
      };
    }
    case 'points':
      return {
        parts: joined(
          value.map(({ name, altitude, link }) => [
            link ? linkPart(link, name) : name,
            ...(altitude === undefined
              ? []
              : [
                  ` (${formatNumber(altitude, { pattern: patternOf({ id: 'altitude', format: { name: 'm' } }, language) }, locale)})`,
                ]),
          ]),
          ' → ',
        ),
        value: value.map(({ name }) => name).join(SEPARATOR),
      };
    case 'links':
      return {
        parts: joined(
          Object.entries(value).map(([label, url]) => [linkPart(url, label)]),
          ' · ',
        ),
        value: Object.keys(value).join(SEPARATOR),
      };
    case 'url':
      return {
        parts: [linkPart(String(value), hostOf(value))],
        value: String(value),
      };
    case 'date':
      return {
        parts: [
          new Date(value).toLocaleDateString(locale, {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            timeZone: 'UTC',
          }),
        ],
        value,
      };
    case 'money': {
      const amount = typeof value === 'object' ? value.amount : value;
      const currency = typeof value === 'object' ? value.currency : undefined;

      return {
        parts: [
          formatNumber(
            amount,
            {
              pattern:
                (currency ?? column.currency) &&
                `{a, number, ::precision-integer} ${currency ?? column.currency}`,
            },
            locale,
          ),
        ],
        value: String(amount),
      };
    }
    default: {
      const { pattern, ...number } = formatOf(column, language);
      // A number in the pattern's own digits, a time as its clock
      const text = withPattern(
        pattern,
        formatTexts(
          column,
          number.format === 'number'
            ? value
            : formatNumber(value, number, locale),
          language,
          from,
          values,
        ),
        locale,
      );

      // A format that reads a field the post hasn't: as if no value
      return text === undefined
        ? { parts: [], value: '' }
        : { parts: [text], value: String(value) };
    }
  }
}

// A format's parameters: the field's own text, the others' cells (none
// without a value)
function formatTexts(column, own, language, from, values) {
  return (column.format?.columns ?? [column]).map((other) =>
    other.id === column.id
      ? own
      : values?.[other.id] === undefined
        ? undefined
        : textOf(cellOf(other, values[other.id], language, from).parts),
  );
}

// How the browser formats the column's numbers too (lib/table-format.mjs)
function formatOf(column, language) {
  const format =
    {
      duration: 'duration',
      pace: 'pace',
      stars: 'stars',
    }[column.type] ?? 'number';

  return {
    format,
    pattern: patternOf(column, language),
  };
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

// How a column's numbers read along an axis or in its ranges: a time in
// hours (its values are minutes), a pace as it is, others by their format
const countPattern = (column, language) =>
  column.type === 'duration'
    ? '{a, number, ::precision-integer} h'
    : column.type === 'pace'
      ? undefined
      : patternOf(column, language);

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
 * colour scales and the ranges to filter by; for as: bar-graph, the graph's
 * data, for the app (viewDataOf, app/components/view-block.gts).
 */
function modelOf(spec, { posts, language }) {
  const { template, settings } = spec;
  const byId = new Map(template.columns.map((column) => [column.id, column]));
  // The Filter's fields, the tags first in every one; a bar graph has none
  const filter =
    settings.as === 'bar-graph'
      ? []
      : [
          ...(byId.has('tags') ? ['tags'] : []),
          ...(settings.filter ?? []).filter((id) => id !== 'tags'),
        ];
  // The table's columns (a list has none, its posts are cards), then the
  // Filter's fields it doesn't show: filtered by, not drawn
  const shown =
    settings.as === 'list'
      ? []
      : ((settings.as === 'bar-graph' ? settings.graphs : settings.columns) ??
        []);
  let columns = [...shown, ...filter.filter((id) => !shown.includes(id))].map(
    (id) => byId.get(id),
  );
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
        .map((value) => value.currency),
    );

    return currencies.size > 1
      ? { ...column, total: undefined }
      : { ...column, currency: [...currencies][0] };
  });

  let rows = picked.map(({ post, values }) => ({
    id: post.id,
    values,
    tab: tabOf(values),
    cells: columns.map((column) =>
      cellOf(column, values[column.id], language, post.path, values),
    ),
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
        cellOf(column, values[column.id], language, undefined, values),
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
  const scales = columns.map((column) => scaleOf(column, everyRow));

  if (settings.as === 'bar-graph') {
    return { graph: graphDataOf(columns, rows, language) };
  }

  // A number in filter: filters by ranges, worked out here from
  // every row, as they don't change while a reader filters
  // (lib/limits.mjs, the sidebar's too): their names on its header, each
  // cell's own on it
  const ranges = columns.map((column) => {
    if (!filtersByRanges(column, filter) || settings.group !== undefined)
      return;

    const pattern = countPattern(column, language);

    // A format that reads other fields names no range
    if (pattern !== undefined && withPattern(pattern, ['0']) === undefined) {
      return;
    }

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
      names: rangeNames(limits, pattern),
      of: (value) => {
        const number = numberOf(value);

        return number === undefined
          ? undefined
          : rangeName(limits, number, pattern);
      },
    };
  });

  return {
    template,
    settings,
    filter,
    shown,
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
function columnDataOf(
  column,
  index,
  { rows, filter, shown, ranges, language },
) {
  const { format, pattern } = formatOf(column, language);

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
    // Its format's words, for the totals of the rows shown
    pattern:
      column.type === 'money'
        ? column.currency &&
          `{a, number, ::precision-integer} ${column.currency}`
        : pattern,
    total: column.total,
    // Several values a cell, filtered by each (tags, a list of texts)
    multiple:
      column.type === 'tags' ||
      rows.some((row) => Array.isArray(row.values[column.id])),
    filter: filter.includes(column.id) ? 'choices' : undefined,
    // A number filters by its ranges (< 20 km), not its values
    ranges: ranges[index]?.names,
    // Only filtered by, not a column of the table
    ...(!shown.includes(column.id) && { hidden: true }),
  };
}

/**
 * A table block for the app (app/components/view-block.gts): as: list or
 * table, its columns and rows as SmartTable takes them (each cell's HTML,
 * text and value, the post of each row, its title the link to it); as:
 * bar-graph, the graph's data; as: map, the pins of its posts' places;
 * as: scatter-graph, a dot a post.
 */
export function viewDataOf(list, { posts, language }) {
  // A map: a list's Filter and tabs over its pins
  if (list.settings.as === 'map') {
    return {
      ...viewDataOf(
        { ...list, settings: { ...list.settings, as: 'list' } },
        { posts, language },
      ),
      as: 'map',
      pins: pinsOf(list, posts),
    };
  }
  // A scatter graph: a list's Filter and tabs over its dots
  if (list.settings.as === 'scatter-graph') {
    return {
      ...viewDataOf(
        { ...list, settings: { ...list.settings, as: 'list' } },
        { posts, language },
      ),
      as: 'scatter-graph',
      scatter: scatterOf(list, posts, language),
      locale: language.locale,
    };
  }

  const model = modelOf(
    { template: list, settings: list.settings },
    { posts, language },
  );

  if (model.graph) {
    return { as: 'bar-graph', graph: model.graph, locale: language.locale };
  }

  const { settings, filter, shown, columns, rows, tabs, tabsBy, scales } =
    model;
  const ranges = model.ranges;

  return {
    as: settings.as,
    sort: true,
    filter: true,
    // A list's posts a page at a time, this many a page
    perPage: settings['per-page'],
    data: {
      headers: columns.map((column) =>
        labelOf(column.label, language, column.words),
      ),
      columns: columns.map((column, index) => ({
        ...columnDataOf(column, index, {
          rows,
          filter,
          shown,
          ranges,
          language,
        }),
        // Its title opens its post
        link: column.id === 'title' || undefined,
      })),
      tabs: tabs && {
        values: tabs,
        label: labelOf(tabsBy.label, language, tabsBy.words),
        id: tabsBy.id,
      },
      rows: rows.map((row) => ({
        tab: row.tab || undefined,
        post: row.id,
        parts: row.cells.map((cell) => cell.parts),
        text: row.cells.map((cell) => textOf(cell.parts)),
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

/**
 * Where a post's values are on their fields' colour scales (scale:), as
 * a list colours them: over the posts of the list, whatever its filter.
 * `{ [field]: (value) => "0.00" to "1.00" }`, each field with a scale:
 * and more than one value among them
 */
export function scalesOf(list, posts) {
  const everyRow = rowsOf(list, posts).map(({ values }) => values);

  return Object.fromEntries(
    list.columns
      .map((column) => [column.id, scaleOf(column, everyRow)])
      .filter(([, scale]) => scale),
  );
}

// A column's colour scale (scale: up or down) over every row's values:
// where a value is on it, 0 (green) to 1 (red), as text with two digits;
// none without a scale or one value
function scaleOf(column, everyRow) {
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
}

// A list as: map: each place its pins: say (points every one, points[0]
// the first, points[-1] the last) with latitude and longitude a pin, its
// label the post's title; with colour:, its place on that field's scale,
// the table's colours (scaleOf, over every post of its folder)
function pinsOf(list, posts) {
  const colour = list.columns.find(
    (column) => column.id === list.settings.colour,
  );
  const scale = colour && scalesOf(list, posts)[colour.id];

  return rowsOf(list, posts, list.settings).flatMap(({ post, values }) =>
    list.settings.pins.flatMap(({ id, at }) =>
      (at === undefined ? (values[id] ?? []) : [values[id]?.at(at)])
        .filter((point) => point?.latitude !== undefined)
        .map((point) => ({
          post: post.id,
          label: post.title,
          latitude: point.latitude,
          longitude: point.longitude,
          ...(scale?.(values[colour.id]) !== undefined && {
            scale: Number(scale(values[colour.id])),
          }),
        })),
    ),
  );
}

/**
 * as: scatter-graph: a dot a post, across at its x:, up at its y: (with
 * a - before it, the axis the other way round: y: -pace, the fastest at
 * the top), as big
 * as its size:; with colour:, a field with a scale: colours it as its
 * table does, any other a theme colour a value, in their order, named in
 * the legend (groups:, each dot its group's index); each axis's title and
 * format, and what it says to a screen reader. Only the posts with both an
 * x and a y.
 */
function scatterOf(list, posts, language) {
  const { size, colour } = list.settings;
  const [x, y] = [list.settings.x, list.settings.y].map((id) =>
    String(id).replace(/^-/, ''),
  );
  const byId = new Map(list.columns.map((column) => [column.id, column]));
  const axis = (key) => {
    const id = String(list.settings[key]).replace(/^-/, '');
    const column = byId.get(id);
    const name = labelOf(column.label, language, column.words);

    return {
      title: column.type === 'duration' ? `${name} [h]` : name,
      format: formatOf(column, language),
      ...(String(list.settings[key]).startsWith('-') && { reverse: true }),
    };
  };
  const scale = colour && scalesOf(list, posts)[colour];
  const coloured = colour && byId.get(colour);
  // Its values in their order, a group each: 2014, 2015...
  const number = (value) => {
    const v = plain(value);

    return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
  };
  const rows = rowsOf(list, posts, list.settings).filter(
    ({ values }) =>
      number(values[x]) !== undefined && number(values[y]) !== undefined,
  );
  const groupOf = (values) =>
    cellOf(coloured, values[colour], language, undefined, values).value;
  const groups =
    coloured && !coloured.scale
      ? [
          ...new Map(
            rows
              .map(({ values }) => [plain(values[colour]), groupOf(values)])
              .filter(([value]) => value !== undefined)
              .sort(([a], [b]) =>
                typeof a === 'number' && typeof b === 'number'
                  ? a - b
                  : String(a).localeCompare(String(b)),
              )
              .map(([, name]) => [name, name]),
          ).keys(),
        ]
      : undefined;
  const points = rows.flatMap(({ post, values }) => {
    const [at, up] = [number(values[x]), number(values[y])];

    return [
      {
        post: post.id,
        label: post.title,
        x: at,
        y: up,
        ...(size && { size: number(values[size]) ?? null }),
        ...(scale?.(values[colour]) !== undefined && {
          scale: Number(scale(values[colour])),
        }),
        ...(groups && { group: groups.indexOf(groupOf(values)) }),
      },
    ];
  });
  const axes = {
    x: axis('x'),
    y: axis('y'),
    ...(size && { size: axis('size') }),
  };
  const said = points
    .map(
      (point) =>
        `${point.label} ${formatNumber(point.x, axes.x.format, language.locale)}, ${formatNumber(point.y, axes.y.format, language.locale)}`,
    )
    .join('; ');

  return {
    ...axes,
    points,
    ...(groups && { groups }),
    label: `${axes.y.title} / ${axes.x.title}: ${said}`,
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

/**
 * as: bar-graph: a bar chart a column but the first, the groups along it,
 * drawn in the browser (app/components/view-block.gts): each
 * chart's title, what it says to a screen reader and its bars' numbers.
 * No table is written to be replaced.
 */
function graphDataOf(columns, rows, language) {
  const labels = rows.map((row) => String(plain(row.values[columns[0].id])));
  const charts = columns.slice(1).map((column) => {
    const index = columns.indexOf(column);
    const format = formatOf(column, language);
    const values = rows.map((row) => {
      const value = row.cells[index].value;

      return value === undefined || value === '' ? null : Number(value);
    });
    // A time's axis in hours, in brackets as charts have it in Europe:
    // Time [h]; the others' bars read by their format (27.1 km)
    const name = labelOf(column.label, language, column.words);
    const title = column.type === 'duration' ? `${name} [h]` : name;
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
