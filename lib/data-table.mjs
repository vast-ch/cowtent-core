import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { visit } from 'unist-util-visit';
import { parse as parseYaml } from 'yaml';

import { evaluate, namesOf, parse } from './expression.mjs';
import { inline } from './facts.mjs';
import { formatNumber, totalOf, TOTALS } from './table-format.mjs';

/**
 * Tables of posts (README, "Tables of posts"): a template in tables/ says
 * which posts are its rows (those with a block of its own in the front
 * matter, `race:`), its columns, read from the front matter or worked out
 * from the others, and its views. Core has tables/races.yaml; a blog's own
 * tables/<name>.yaml adds one or takes the place of core's.
 *
 * A page or post shows one with a fenced block:
 *
 *   ```table
 *   template: races
 *   view: planned
 *   ```
 *
 * It's written at build time as a plain table marked to sort and filter,
 * with each cell's value and each column's kind and total
 * (app/components/smart-table.gts turns it into Frontile's Table, with the
 * totals of the rows shown). The prerender and the feed keep the plain
 * table.
 */

const CORE = join(import.meta.dirname, '../tables');

const TYPES = [
  'title',
  'text',
  'choice',
  'date',
  'year',
  'number',
  'stars',
  'money',
  'duration',
  'pace',
  'url',
];

// The keys of the post itself: a template's block can't be one of them
const RESERVED = [
  'title',
  'date',
  'tags',
  'facts',
  'excerpt',
  'featured',
  'published',
  'listed',
  'id',
];

const TIME = /^(\d+):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * The templates of a blog by name: core's, and the blog's in its own
 * tables/ folder, which win.
 */
export function readTemplates(contentDir) {
  const templates = new Map();

  for (const dir of [CORE, join(contentDir, 'tables')]) {
    if (!existsSync(dir)) continue;

    for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
      const name = file.replace(/\.yaml$/, '');
      const path = join(dir, file);

      templates.set(
        name,
        readTemplate(name, parseYaml(readFileSync(path, 'utf8')), path),
      );
    }
  }

  return templates;
}

/**
 * A template checked: every mistake in it is an error that says where.
 */
export function readTemplate(name, raw, path = `tables/${name}.yaml`) {
  const fail = (message) => {
    throw new Error(`${path}: ${message}`);
  };

  if (!raw || typeof raw !== 'object') fail('must be a map');

  const unknown = Object.keys(raw).filter(
    (key) => !['label', 'from', 'count', 'columns', 'views'].includes(key),
  );

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);
  if (typeof raw.from !== 'string' || !/^[a-z][\w-]*$/.test(raw.from)) {
    fail('from: must be the name of the block of its posts, like race');
  }
  if (RESERVED.includes(raw.from)) {
    fail(`from: ${raw.from} is a key of every post, pick another`);
  }
  if (!Array.isArray(raw.columns) || !raw.columns.length) {
    fail('columns: must be a list');
  }

  const columns = raw.columns.map((column, index) =>
    readColumn(column, index, raw.from, fail),
  );
  const ids = columns.map((column) => column.id);
  const twice = ids.find((id, index) => ids.indexOf(id) !== index);

  if (twice) fail(`columns: ${twice} is there twice`);

  for (const column of columns) {
    if (column.compute === undefined) continue;

    try {
      column.tree = parse(column.compute, ids);
    } catch (error) {
      fail(`columns: ${column.id}: ${error.message}`);
    }
  }

  // A computed column can't need itself, through others or not
  const byId = new Map(columns.map((column) => [column.id, column]));
  const visiting = new Set();
  const check = (id) => {
    const column = byId.get(id);

    if (!column.tree) return;
    if (visiting.has(id)) fail(`columns: ${id} needs itself`);
    visiting.add(id);
    for (const name of namesOf(column.tree)) check(name);
    visiting.delete(id);
  };

  for (const id of ids) check(id);

  const views = Object.fromEntries(
    Object.entries(raw.views ?? {}).map(([view, settings]) => [
      view,
      readView(settings, ids, (message) => fail(`views.${view}: ${message}`)),
    ]),
  );

  return {
    name,
    path,
    label: raw.label ?? name,
    from: raw.from,
    count: raw.count ?? { en: 'Count', de: 'Anzahl' },
    columns,
    views,
  };
}

function readColumn(raw, index, from, fail) {
  const where = `columns[${index}]`;

  if (!raw || typeof raw !== 'object') fail(`${where} must be a map`);

  const id = raw.id;

  if (typeof id !== 'string' || !/^[a-z][\w-]*$/i.test(id)) {
    fail(`${where} needs an id, a word like distance`);
  }

  const known = [
    'id',
    'key',
    'compute',
    'type',
    'label',
    'unit',
    'decimals',
    'total',
    'filter',
    'fact',
    'values',
  ];
  const unknown = Object.keys(raw).filter((key) => !known.includes(key));

  if (unknown.length) fail(`columns: ${id} has unknown ${unknown.join(', ')}`);
  if ((raw.key === undefined) === (raw.compute === undefined)) {
    fail(`columns: ${id} needs either key: or compute:`);
  }

  const keys = raw.key === undefined ? [] : [raw.key].flat();

  for (const key of keys) {
    if (typeof key !== 'string') fail(`columns: ${id}: key: must be a path`);
  }

  const type = raw.type ?? 'number';

  if (!TYPES.includes(type)) {
    fail(`columns: ${id}: type: ${type} is not one of ${TYPES.join(', ')}`);
  }
  if (raw.compute !== undefined && !isNumeric(type) && type !== 'year') {
    fail(`columns: ${id}: a computed column is a number, not ${type}`);
  }
  if (type === 'choice' && (!raw.values || typeof raw.values !== 'object')) {
    fail(`columns: ${id}: a choice needs values:`);
  }
  if (raw.total !== undefined && !TOTALS.includes(raw.total)) {
    fail(`columns: ${id}: total: is one of ${TOTALS.join(', ')}`);
  }
  if (raw.decimals !== undefined && !Number.isInteger(raw.decimals)) {
    fail(`columns: ${id}: decimals: must be a whole number`);
  }

  return {
    id,
    keys,
    // The key in the template's block, for the error about one that isn't
    field: keys
      .find((key) => key.startsWith(`${from}.`))
      ?.slice(from.length + 1),
    compute: raw.compute,
    type,
    label: raw.label ?? id,
    unit: raw.unit,
    decimals: raw.decimals,
    total: raw.total,
    filter: raw.filter,
    fact: raw.fact === true,
    values: raw.values,
  };
}

function readView(raw, ids, fail) {
  if (raw === null || raw === undefined) return {};
  if (typeof raw !== 'object') fail('must be a map');

  const unknown = Object.keys(raw).filter(
    (key) => !['where', 'sort', 'columns', 'group'].includes(key),
  );

  if (unknown.length) fail(`has unknown ${unknown.join(', ')}`);

  const column = (id, what) => {
    if (!ids.includes(id)) {
      fail(`${what}: there is no column ${id}, only ${ids.join(', ')}`);
    }
  };

  for (const id of Object.keys(raw.where ?? {})) column(id, 'where');
  if (raw.sort !== undefined)
    column(String(raw.sort).replace(/^-/, ''), 'sort');
  if (raw.group !== undefined) column(raw.group, 'group');
  if (raw.columns !== undefined) {
    if (!Array.isArray(raw.columns)) fail('columns: must be a list');
    for (const id of raw.columns) column(id, 'columns');
  }

  return raw;
}

const isNumeric = (type) =>
  ['number', 'stars', 'money', 'duration', 'pace', 'year'].includes(type);

/** A label in the blog's language: text, or { en: …, de: … } */
export function labelOf(label, language) {
  if (typeof label !== 'object' || label === null) return String(label);

  return String(
    label[language.language] ?? label.en ?? Object.values(label)[0] ?? '',
  );
}

/**
 * The template a post is a row of: the one whose block it has. Several
 * blocks make it a row of several tables; this is the first.
 */
export function templatesOf(templates, meta) {
  return [...templates.values()].filter(
    (template) => meta[template.from] !== undefined,
  );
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
  const block = meta[template.from];
  const fail = (message) => {
    throw new Error(`${path}: ${message} (${template.path})`);
  };

  if (block === null || typeof block !== 'object' || Array.isArray(block)) {
    fail(`${template.from}: must be a map`);
  }

  const fields = template.columns.map((column) => column.field).filter(Boolean);
  const unknown = Object.keys(block).filter((key) => !fields.includes(key));

  if (unknown.length) {
    fail(
      `${template.from}.${unknown[0]} is not a column of the ${template.name} table, only ${fields.join(', ')}`,
    );
  }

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

function readValue(column, raw, fail) {
  switch (column.type) {
    case 'title':
    case 'text':
      if (typeof raw === 'object') fail('must be text');

      return String(raw);
    case 'url':
      if (!/^https?:\/\//.test(String(raw)))
        fail(`must be a URL, got ${JSON.stringify(raw)}`);

      return String(raw);
    case 'choice':
      if (!(String(raw) in column.values)) {
        fail(
          `must be one of ${Object.keys(column.values).join(', ')}, got ${JSON.stringify(raw)}`,
        );
      }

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
    case 'stars':
      if (!(Number.isInteger(raw) && raw >= 1 && raw <= 5)) {
        fail(`must be 1, 2, 3, 4 or 5, got ${JSON.stringify(raw)}`);
      }

      return raw;
    case 'money':
      return moneyOf(raw, fail);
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
 * The rows a post's template adds to its fact box: its columns marked
 * `fact: true` that have a value.
 */
export function factRowsOf(template, meta, language, path) {
  const values = valuesOf(template, meta, path);

  return template.columns
    .filter((column) => column.fact && values[column.id] !== undefined)
    .map((column) => ({
      label: escape(labelOf(column.label, language)),
      html: cellOf(column, values[column.id], language).html,
    }));
}

/** A cell: its HTML, and the value it sorts and filters by */
function cellOf(column, value, language, { link, id, title } = {}) {
  if (value === undefined) return { html: '', value: '' };

  const locale = language.locale;

  switch (column.type) {
    case 'title':
      return {
        html: link
          ? `<a href="${escape(link(id))}">${escape(title ?? value)}</a>`
          : escape(value),
        value: String(value),
      };
    case 'text':
      return { html: inline(value), value: String(value) };
    case 'url':
      return {
        html: `<a href="${escape(value)}">${escape(hostOf(value))}</a>`,
        value: String(value),
      };
    case 'choice': {
      const label = labelOf(column.values[value], language);

      return { html: escape(label), value: label };
    }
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
      year: 'plain',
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
 * A table block's settings: the template, a view of it, and any of the
 * view's settings to change.
 */
export function readSpec(source, templates, fail) {
  let raw;

  try {
    raw = parseYaml(source) ?? {};
  } catch (error) {
    fail(`the table block isn't YAML: ${error.message}`);
  }

  if (typeof raw !== 'object') fail('the table block must be a map');

  const unknown = Object.keys(raw).filter(
    (key) =>
      !['template', 'view', 'where', 'sort', 'columns', 'group'].includes(key),
  );

  if (unknown.length) fail(`the table block has unknown ${unknown.join(', ')}`);

  const template = templates.get(raw.template);

  if (!template) {
    fail(
      `the table block needs a template:, one of ${[...templates.keys()].join(', ')}`,
    );
  }

  if (raw.view !== undefined && !(raw.view in template.views)) {
    fail(
      `the ${template.name} table has no view ${raw.view}, only ${Object.keys(template.views).join(', ')}`,
    );
  }

  const own = { ...raw };
  const view = own.view;

  delete own.template;
  delete own.view;
  const settings = {
    ...(view === undefined ? {} : template.views[view]),
    ...readView(
      own,
      template.columns.map((c) => c.id),
      (message) => fail(`the table block: ${message}`),
    ),
  };

  return { template, settings };
}

/**
 * The rows of a table: the posts of its template, each with its values,
 * picked by `where` and in the order of `sort`.
 */
export function rowsOf(template, posts, { where = {}, sort } = {}) {
  const rows = posts
    .filter((post) => post[template.from] !== undefined)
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

const plain = (value) =>
  typeof value === 'object' && value !== null ? value.amount : value;

// A date matches its year or month too: date: 2025, date: 2025-08
function matches(value, wanted) {
  const v = plain(value);

  if (v === undefined) return wanted === null;
  if (typeof v === 'number') return v === Number(wanted);

  return String(v) === String(wanted) || String(v).startsWith(`${wanted}-`);
}

/**
 * A table block as HTML: a table marked to sort and filter, its columns'
 * kinds, formats and totals on the headers, each cell's value on it, and
 * the totals of every row in the footer.
 */
export function renderTable(spec, { posts, language, link }) {
  const { template, settings } = spec;
  const byId = new Map(template.columns.map((column) => [column.id, column]));
  let columns = (settings.columns ?? template.columns.map((c) => c.id)).map(
    (id) => byId.get(id),
  );
  const picked = rowsOf(template, posts, {
    where: settings.where,
    sort: settings.group === undefined ? settings.sort : undefined,
  });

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
    values,
    cells: columns.map((column) =>
      cellOf(column, values[column.id], language, {
        link,
        id: post.id,
        title: post.title,
      }),
    ),
  }));

  // One row a value of the group column, the others' totals
  if (settings.group !== undefined) {
    const group = byId.get(settings.group);
    const count = {
      id: 'count',
      type: 'number',
      label: template.count,
      total: 'sum',
    };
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
        count: members.length,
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

    columns = [group, count, ...totals];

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

  const header = columns
    .map((column) => {
      const { format, decimals } = formatOf(column);
      const unit = column.unit;
      const attributes = {
        'data-kind': kindOf(column),
        'data-format':
          kindOf(column) !== 'number'
            ? undefined
            : column.type === 'money'
              ? 'number'
              : format,
        'data-unit': unit,
        'data-decimals': decimals,
        'data-total': column.total,
        'data-filter':
          column.filter === true
            ? 'choices'
            : column.filter === false
              ? 'none'
              : undefined,
      };

      return `<th${attributesOf(attributes)}>${escape(labelOf(column.label, language))}</th>`;
    })
    .join('');

  const body = rows
    .map(
      (row) =>
        `<tr>${row.cells
          .map(
            (cell) =>
              `<td data-value="${escape(cell.value)}">${cell.html}</td>`,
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

  return `<table data-sort="" data-filter="" data-table="${escape(template.name)}"><thead><tr>${header}</tr></thead><tbody>${body}</tbody>${footer}</table>`;
}

function attributesOf(attributes) {
  return Object.entries(attributes)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` ${name}="${escape(value)}"`)
    .join('');
}

/**
 * Turns every ```table block into its table. `table(source)` makes the
 * HTML; without one (the excerpt, a test) the blocks stay code.
 */
export function remarkDataTables({ table } = {}) {
  return (tree) => {
    if (!table) return;

    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'table' || !parent) return;

      parent.children[index] = { type: 'html', value: table(node.value) };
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
