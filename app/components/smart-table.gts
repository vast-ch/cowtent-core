import Component from '@glimmer/component';
import { cached, tracked } from '@glimmer/tracking';
import { fn, hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { htmlSafe } from '@ember/template';

import { Table, Tabs, ToggleButton } from 'frontile';
import site from 'virtual:blog-site';

import { tabOf } from '../../lib/expression.mjs';
import { limitsOf, rangeOf } from '../../lib/limits.mjs';
import { Stars } from './stars.gts';
import { formatNumber, scaleColour, totalOf } from '../../lib/table-format.mjs';
import {
  filterOf,
  kindOf,
  matches,
  sortedOrder,
} from '../content/smart-table.ts';

import type { NumberFormat } from '../../lib/table-format.mjs';
import type { Filter, Kind, Picked } from '../content/smart-table.ts';
import type { SortItem } from 'frontile';

/**
 * What a table of posts (lib/data-table.mjs) says about a column on its
 * header; a Markdown table has none of it
 */
export interface ColumnData {
  kind?: Kind;
  /**
   * Whether it filters by its values, however many, by ranges of its
   * numbers (< 20 km, lib/limits.mjs), or not at all
   */
  filter?: 'choices' | 'ranges' | 'none';
  /** sum, avg, min, max or count, of the rows shown */
  total?: string;
  format?: NumberFormat['format'];
  unit?: string;
  decimals?: number;
}

/** A Markdown table, read from its HTML (app/components/prose.gts) */
export interface TableData {
  /** The columns' names, as text */
  headers: string[];
  columns?: ColumnData[];
  /**
   * A tab a value of a column, like a spreadsheet's sheets (a table of
   * posts with tabs:): their order, the column's name, the one it opens on
   * (its name, `all` the one with every row, or an expression:
   * `year(today())` this year's, lib/expression.mjs)
   */
  tabs?: { values: string[]; label: string; initial?: string };
  /**
   * Each row's cells: as HTML to show, as text to filter, and as the value
   * to sort and total by when it has one (a table of posts)
   */
  rows: {
    html: string[];
    text: string[];
    values?: (string | undefined)[];
    /** The tab it's in */
    tab?: string;
    /** Where each cell is on its column's colour scale, 0 to 1 (scale:) */
    scales?: (number | undefined)[];
  }[];
}

export interface TableWords {
  filter: string;
  clear: string;
  empty: string;
  /** "{shown} of {all}" */
  count: string;
  /** The footer, under the totals */
  total: string;
  /** The tab with every row */
  all: string;
  locale: string;
}

type Item = Record<string, string> & { key: string; index: string };

const keyOf = (column: number) => `c${column}`;

// Numbers and dates align right, text left: the classes of the columns
// aligned right, header, body and footer (listed in app/styles/app.css,
// up to 50 columns)
const alignOf = (kinds: Kind[]) =>
  kinds
    .flatMap((kind, column) =>
      kind === 'text'
        ? []
        : [
            `[&_[data-key=${keyOf(column)}]]:text-right`,
            `[&_[data-column=${keyOf(column)}]]:text-right`,
            `[&_[data-key=${keyOf(column)}]_[data-part=sort-button]]:flex-row-reverse`,
          ],
    )
    .join(' ');

// The tab with every row, which no value of a column is
const ALL = '\u0000all';

/**
 * A Markdown table in a post, on Frontile's Table. Marked `sort`, every
 * column sorts by what it holds (dates, numbers, text:
 * app/content/smart-table.ts); marked `filter`, a Filter button shows the
 * values of each column where they repeat, to pick.
 */
export class SmartTable extends Component<{
  Args: { data: TableData; sort: boolean; filter: boolean; words: TableWords };
}> {
  @tracked picked = new Map<number, Picked>();
  @tracked isOpen = false;
  @tracked pickedTab?: string;

  /** The tabs, then the one with every row */
  get tabs() {
    const tabs = this.args.data.tabs;

    return tabs ? [...tabs.values, ALL] : undefined;
  }

  /** The tab shown: the one clicked, else the one it opens on */
  get tab() {
    const tabs = this.args.data.tabs;

    if (!tabs) return ALL;
    if (this.pickedTab !== undefined) return this.pickedTab;
    if (tabs.initial === 'all') return ALL;

    // Worked out here, on the reader's day: year(today()) is this year
    const wanted = tabs.initial === undefined ? undefined : tabOf(tabs.initial);

    return wanted !== undefined && tabs.values.includes(wanted)
      ? wanted
      : (tabs.values[0] ?? ALL);
  }

  pickTab = (tab: string) => {
    this.pickedTab = tab;
  };

  tabName = (tab: string) => (tab === ALL ? this.args.words.all : tab);

  /** Whether a row is in the tab shown */
  inTab = (index: number) =>
    this.tab === ALL || this.args.data.rows[index]?.tab === this.tab;

  /** How many rows the tab has, before the filter */
  get tabCount() {
    return this.args.data.rows.filter((_, index) => this.inTab(index)).length;
  }

  get hasValues() {
    return this.args.data.rows.some((row) => row.values !== undefined);
  }

  @cached
  get texts() {
    return this.args.data.rows.map((row) => row.text);
  }

  /**
   * The columns that filter by ranges (filter: true on a number): the
   * limits of each from its values, as the sidebar's (lib/limits.mjs),
   * time in hours
   */
  @cached
  get ranges() {
    const ranges = new Map<number, { limits: number[]; unit?: string }>();

    this.args.data.columns?.forEach((column, index) => {
      if (column.filter !== 'ranges') return;

      const values = this.args.data.rows
        .map((row) => rangeValue(column, row.values?.[index]))
        .filter((value): value is number => value !== undefined && value > 0);

      ranges.set(index, {
        limits: limitsOf(values),
        unit: column.format === 'duration' ? 'h' : column.unit,
      });
    });

    return ranges;
  }

  /**
   * What each row filters by: its cells' text, a range's name in place of
   * a number (< 20 km), and what that sorts by (its limit)
   */
  @cached
  get filterTexts() {
    return this.args.data.rows.map((row) =>
      row.text.map((text, column) => {
        const range = this.ranges.get(column);

        if (!range) return text;

        const value = rangeValue(
          this.args.data.columns![column]!,
          row.values?.[column],
        );

        return value === undefined || value <= 0
          ? ''
          : rangeName(range, value).name;
      }),
    );
  }

  /** What each row sorts by: its cells' values, else their text */
  @cached
  get keys() {
    return this.args.data.rows.map((row) =>
      row.text.map((text, column) => row.values?.[column] ?? text),
    );
  }

  @cached
  get kinds(): Kind[] {
    return this.args.data.headers.map(
      (_, column) =>
        this.args.data.columns?.[column]?.kind ??
        kindOf(this.keys.map((row) => row[column] ?? '')),
    );
  }

  /** Only the columns with values that repeat */
  @cached
  get filters(): { name: string; column: number; filter: Filter }[] {
    return this.args.data.headers
      .map((name, column) => ({
        name,
        column,
        filter: filterOf(
          this.filterTexts.map((row) => row[column] ?? ''),
          // A table of posts sorts its values by their data-value (4 for
          // ★★★★☆, 2025-08-22 for a date); a written one's dates by text
          this.hasValues || this.kinds[column] !== 'date'
            ? this.kinds[column]
            : 'text',
          this.ranges.has(column)
            ? 'choices'
            : (this.args.data.columns?.[column]?.filter as
                'choices' | 'none' | undefined),
          this.ranges.has(column)
            ? this.rangeKeys(column)
            : this.hasValues
              ? this.args.data.rows.map((row) => row.values?.[column])
              : undefined,
        ),
      }))
      .filter(({ filter }) => filter.type === 'choices');
  }

  get canFilter() {
    return this.args.filter && this.filters.length > 0;
  }

  get columns() {
    return this.args.data.headers.map((name, column) => ({
      key: keyOf(column),
      name,
      isSortable: this.args.sort,
    }));
  }

  get items(): Item[] {
    return this.args.data.rows.flatMap((row, index) =>
      this.inTab(index) && matches(this.filterTexts[index]!, this.picked)
        ? [
            Object.fromEntries([
              ['key', String(index)],
              ['index', String(index)],
              ...row.html.map((html, column) => [keyOf(column), html]),
              ...(row.scales ?? []).flatMap((scale, column) =>
                scale === undefined ? [] : [[`s${column}`, String(scale)]],
              ),
              // A rating, drawn by Stars: its value, 1 to 5
              ...(row.values ?? []).flatMap((value, column) =>
                this.args.data.columns?.[column]?.format === 'stars' &&
                value !== undefined
                  ? [[`r${column}`, value]]
                  : [],
              ),
            ]) as Item,
          ]
        : [],
    );
  }

  // What a range sorts by in the filter: its limit, the open one last
  rangeKeys(column: number) {
    const range = this.ranges.get(column)!;

    return this.args.data.rows.map((row) => {
      const value = rangeValue(
        this.args.data.columns![column]!,
        row.values?.[column],
      );

      return value === undefined || value <= 0
        ? undefined
        : String(rangeName(range, value).key);
    });
  }

  get count() {
    return this.args.words.count
      .replace('{shown}', String(this.items.length))
      .replace('{all}', String(this.tabCount));
  }

  get isFiltered() {
    return this.items.length < this.tabCount;
  }

  sort = (items: Item[], sort: SortItem<Item>): Item[] => {
    const column = Number(String(sort.property).slice(1));

    if (String(sort.direction) === 'none') return items;

    const rows = items.map((item) => this.keys[Number(item.index)]!);

    return sortedOrder(
      rows,
      column,
      sort.direction as 'ascending' | 'descending',
      this.kinds[column],
    ).map((index) => items[index]!);
  };

  /**
   * The footer of a table of posts: each column's total over the rows
   * shown, formatted like its cells (lib/table-format.mjs)
   */
  get footer() {
    const columns = this.args.data.columns;

    if (!columns?.some((column) => column.total)) return undefined;

    const shown = this.items.map((item) => this.keys[Number(item.index)]!);

    return columns.map((column, index) => {
      const name = column.total
        ? formatNumber(
            totalOf(
              column.total,
              shown.map((row) =>
                row[index] === undefined || row[index] === ''
                  ? undefined
                  : Number(row[index]),
              ),
            ),
            column,
            this.args.words.locale,
          )
        : index === 0
          ? this.args.words.total
          : '';

      return { key: keyOf(index), name };
    });
  }

  isPicked = (column: number, value: string) => {
    const pick = this.picked.get(column);

    return pick instanceof Set && pick.has(value);
  };

  pick = (column: number, value: string, isSelected: boolean) => {
    const picked = new Map(this.picked);
    const values = new Set(
      picked.get(column) instanceof Set
        ? (picked.get(column) as Set<string>)
        : [],
    );

    if (isSelected) values.add(value);
    else values.delete(value);
    picked.set(column, values);
    this.picked = picked;
  };

  clear = () => {
    this.picked = new Map();
  };

  toggle = () => {
    this.isOpen = !this.isOpen;
  };

  <template>
    <div
      class="smart-table not-prose my-8 [&_[data-part=sort-button]]:flex
        {{alignOf this.kinds}}"
    >
      {{#if this.tabs}}
        <Tabs
          @value={{this.tab}}
          @onChange={{this.pickTab}}
          @variant="underline"
          @size="sm"
          class="smart-table-tabs mb-3 [scrollbar-width:none] overflow-x-auto"
          aria-label={{@data.tabs.label}}
          as |t|
        >
          <t.List>
            {{#each this.tabs as |tab|}}
              <t.Tab @value={{tab}} class="smart-table-tab">{{this.tabName
                  tab
                }}</t.Tab>
            {{/each}}
          </t.List>
        </Tabs>
      {{/if}}
      {{#if this.canFilter}}
        <div class="flex flex-wrap items-center gap-3 text-sm">
          <ToggleButton
            @isSelected={{this.isOpen}}
            @onChange={{this.toggle}}
            @size="sm"
            class="smart-table-toggle"
          >
            <svg
              viewBox="0 0 24 24"
              class="size-4"
              aria-hidden="true"
              fill="currentColor"
            ><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
            {{@words.filter}}
          </ToggleButton>
          {{#if this.isFiltered}}
            <span class="smart-table-count text-stone-500">{{this.count}}</span>
            <button
              type="button"
              class="smart-table-clear cursor-pointer text-colour-1-700 underline underline-offset-4"
              {{on "click" this.clear}}
            >{{@words.clear}}</button>
          {{/if}}
        </div>

        {{#if this.isOpen}}
          <div
            class="smart-table-filters mt-3 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 rounded-xl bg-stone-50 px-3 py-2.5 ring-1 ring-stone-200"
          >
            {{#each this.filters as |f|}}
              <span
                class="max-w-36 truncate text-xs font-semibold text-stone-500 sm:max-w-48"
                title={{f.name}}
              >{{f.name}}</span>
              <div
                class="smart-table-filter flex min-w-0 [scrollbar-width:none] items-center gap-1 overflow-x-auto py-0.5"
                role="group"
                aria-label={{f.name}}
                data-column={{f.column}}
              >
                {{#each (valuesOf f.filter) as |value|}}
                  <ToggleButton
                    @size="xs"
                    @isSelected={{this.isPicked f.column value}}
                    @onChange={{fn this.pick f.column value}}
                    @class="smart-table-choice shrink-0 whitespace-nowrap font-normal"
                  >{{value}}</ToggleButton>
                {{/each}}
              </div>
            {{/each}}
          </div>
        {{/if}}
      {{/if}}

      <Table
        @columns={{this.columns}}
        @items={{this.items}}
        @onSort={{this.sort}}
        @isScrollable={{true}}
        @emptyContent={{@words.empty}}
        @footerColumns={{this.footer}}
        @classes={{hash
          wrapper="mt-3"
          td="whitespace-nowrap [&_a]:text-colour-1-700 [&_a]:underline [&_a]:decoration-colour-1-300 [&_a]:underline-offset-4 hover:[&_a]:decoration-colour-1-700"
          tfoot="smart-table-totals font-semibold whitespace-nowrap"
        }}
      >
        <:cell as |c|>
          {{#let
            (scaleOf c.row c.column) (ratingOf c.row c.column)
            as |scale rating|
          }}
            {{#if rating}}
              <Stars @rating={{rating}} />
            {{else if scale}}
              {{! The colour scale: green the lowest of its column, red the
                highest (lib/data-table.mjs) }}
              <span
                class="smart-table-scale -mx-1.5 rounded-md px-1.5 py-0.5 text-stone-900"
                style={{scale}}
              >{{cellOf c.row c.column}}</span>
            {{else}}
              {{cellOf c.row c.column}}
            {{/if}}
          {{/let}}
        </:cell>
      </Table>
    </div>
  </template>
}

const valuesOf = (filter: Filter) =>
  filter.type === 'choices' ? filter.values : [];
// A cell's colour on its column's scale: green the lowest, red the
// highest, or the blog's scale-colours: (lib/table-format.mjs)
const scaleOf = (row: { data: Item }, column: { key: string }) => {
  const scale = row.data[`s${column.key.slice(1)}`];

  return scale === undefined
    ? undefined
    : htmlSafe(
        `background-color: ${scaleColour(
          Number(scale),
          site.scaleColours.length > 0 ? site.scaleColours : undefined,
        )}`,
      );
};
// A cell's number as its range's: a time in hours, not minutes
const rangeValue = (column: ColumnData, value: string | undefined) => {
  if (value === undefined || value === '') return undefined;

  const number = Number(value);

  return column.format === 'duration' ? number / 60 : number;
};

// A range's name, < 20 km or the open > 50 km, and what it sorts by
const rangeName = (
  { limits, unit }: { limits: number[]; unit?: string },
  value: number,
) => {
  const { limit, over } = rangeOf(limits, value);
  const name = `${over ? '>' : '<'} ${limit}${unit ? ` ${unit}` : ''}`;

  return { name, key: over ? limit! + 0.5 : limit! };
};

// A rating's stars, 1 to 5, else undefined
const ratingOf = (row: { data: Item }, column: { key: string }) => {
  const rating = row.data[`r${column.key.slice(1)}`];

  return rating === undefined ? undefined : Number(rating);
};
const cellOf = (row: { data: Item }, column: { key: string }) =>
  htmlSafe(row.data[column.key] ?? '');
