import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { hash } from '@ember/helper';
import { htmlSafe } from '@ember/template';

import { modifier } from 'ember-modifier';
import { t } from 'ember-intl';

import { routeMap } from '../content/route-map.ts';
import { tableGraph } from '../content/table-graph.ts';
import { SmartTable } from './smart-table.gts';

import type { ColumnData, TableData } from './smart-table.gts';

// The GPX embedded in the text on maps, only their tracks: the post's
// points and photos are on its own route's map (app/components/route.gts)
const routeMaps = modifier((element: HTMLElement) => {
  const maps = [...element.querySelectorAll<HTMLElement>('.route-map')].map(
    (container) => routeMap(container, {}),
  );

  return () => {
    for (const map of maps) void map.then((m) => m.remove());
  };
});

// A table of posts with as: graph (lib/views.mjs): drawn from its data
// in the browser (app/content/table-graph.ts), never in the prerender, whose
// page keeps only the data
const tableGraphs = modifier(
  (element: HTMLElement, [, html]: [unknown, string]) => {
    void html;

    if (import.meta.env.SSR) return;

    const graphs = [
      ...element.querySelectorAll<HTMLElement>('[data-graph]'),
    ].map((graph) => tableGraph(graph));

    return () => {
      for (const graph of graphs) void graph.then((remove) => remove());
    };
  },
);

interface Mounted {
  into: HTMLElement;
  data: TableData;
  sort: boolean;
  filter: boolean;
  list: boolean;
  /** A list's: the page its posts' cards open (links: title: in its block) */
  link?: string;
  /** Its view, a list's posts' covers its cover: */
  view?: string;
}

/**
 * A rendered Markdown table read back: its column names and its cells, as
 * HTML (links and bold stay) and as text. Undefined in the prerender, whose
 * DOM has no rows to read.
 */
function readTable(table: HTMLTableElement): TableData | undefined {
  const parts = table as Partial<HTMLTableElement>;

  if (!parts.tBodies?.length || !parts.tHead?.rows?.length) return;

  const rows = [...table.tBodies[0]!.rows];
  const cells = [...table.tHead!.rows[0]!.cells];
  const headers = cells.map((cell) => cell.textContent?.trim() ?? '');

  if (!rows.length || !headers.length) return;

  // A table of posts (lib/views.mjs) says what its columns are, and
  // each cell's value
  const isOfPosts = table.dataset.table !== undefined;

  const { tabs, tabLabel, tabDefault, tabId } = table.dataset;

  return {
    headers,
    columns: isOfPosts ? cells.map(columnOf) : undefined,
    tabs: tabs
      ? {
          values: JSON.parse(tabs) as string[],
          label: tabLabel ?? '',
          id: tabId,
          initial: tabDefault,
        }
      : undefined,
    rows: rows.map((row) => ({
      tab: row.dataset.tab,
      post: row.dataset.post,
      html: [...row.cells].map((cell) => cell.innerHTML),
      text: [...row.cells].map((cell) => cell.textContent ?? ''),
      scales: isOfPosts
        ? [...row.cells].map((cell) =>
            cell.dataset.scale === undefined
              ? undefined
              : Number(cell.dataset.scale),
          )
        : undefined,
      values: isOfPosts
        ? [...row.cells].map((cell) => cell.dataset.value)
        : undefined,
      ranges: isOfPosts
        ? [...row.cells].map((cell) => cell.dataset.range)
        : undefined,
    })),
  };
}

function columnOf(cell: HTMLTableCellElement): ColumnData {
  const { id, kind, filter, total, format, unit, decimals, ranges, multiple } =
    cell.dataset;

  return {
    id,
    kind: kind as ColumnData['kind'],
    filter: filter as ColumnData['filter'],
    total,
    format: format as ColumnData['format'],
    unit,
    decimals: decimals === undefined ? undefined : Number(decimals),
    ranges: ranges === undefined ? undefined : (JSON.parse(ranges) as string[]),
    multiple: multiple !== undefined,
  };
}

/**
 * Markdown rendered at build time (lib/markdown.mjs), styled by
 * @tailwindcss/typography with the blog's fonts and colour. A GPX embedded
 * in it becomes a map (app/content/route-map.ts), a table marked `sort` or
 * `filter` (lib/table.mjs) Frontile's Table (app/components/smart-table.gts).
 */
export class Prose extends Component<{
  Element: HTMLDivElement;
  Args: { html: string };
}> {
  @tracked tables: Mounted[] = [];

  // Each marked table gives its place to a SmartTable; again when the HTML
  // is another post's
  smartTables = modifier(
    (element: HTMLElement, [, html]: [unknown, string]) => {
      void html;

      const mounted = [
        ...element.querySelectorAll<HTMLTableElement>(
          'table[data-sort], table[data-filter]',
        ),
      ].flatMap((table) => {
        const data = readTable(table);

        if (!data) return [];

        const into = document.createElement('div');

        table.before(into);
        table.hidden = true;

        return [
          {
            into,
            data,
            sort: table.hasAttribute('data-sort'),
            list: table.hasAttribute('data-list'),
            link: table.dataset.link,
            view: table.dataset.table,
            filter: table.hasAttribute('data-filter'),
          },
        ];
      });

      this.tables = mounted;

      return () => {
        for (const { into } of mounted) {
          into.nextElementSibling?.removeAttribute('hidden');
          into.remove();
        }
      };
    },
  );

  <template>
    <div
      class="prose prose-lg max-w-none prose-stone prose-headings:scroll-mt-8 prose-headings:font-display prose-headings:font-semibold prose-a:text-colour-1-700 prose-a:decoration-colour-1-300 prose-a:underline-offset-4 hover:prose-a:decoration-colour-1-700 prose-table:text-base prose-img:rounded-2xl"
      {{routeMaps}}
      {{this.smartTables this @html}}
      {{tableGraphs this @html}}
      ...attributes
    >
      {{htmlSafe @html}}
    </div>
    {{#each this.tables as |table|}}
      {{#in-element table.into insertBefore=null}}
        <SmartTable
          @data={{table.data}}
          @sort={{table.sort}}
          @list={{table.list}}
          @link={{table.link}}
          @view={{table.view}}
          @filter={{table.filter}}
          @words={{hash
            filter=(t "post.table.filter")
            clear=(t "post.table.clear")
            remove=(t "post.table.remove")
            empty=(t "post.table.empty")
            count=(t "post.table.count" shown="{shown}" all="{all}")
            total=(t "post.table.total")
            all=(t "post.table.all")
            locale=(t "locale")
          }}
        />
      {{/in-element}}
    {{/each}}
  </template>
}
