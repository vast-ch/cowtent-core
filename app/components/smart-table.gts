import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { fn, hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { htmlSafe } from '@ember/template';

import { Table, ToggleButton } from 'frontile';

import { formatNumber, totalOf } from '../../lib/table-format.mjs';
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
  /** Whether it filters by its values, however many */
  filter?: 'choices' | 'none';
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
   * Each row's cells: as HTML to show, as text to filter, and as the value
   * to sort and total by when it has one (a table of posts)
   */
  rows: { html: string[]; text: string[]; values?: (string | undefined)[] }[];
}

export interface TableWords {
  filter: string;
  clear: string;
  empty: string;
  /** "{shown} of {all}" */
  count: string;
  /** The footer, under the totals */
  total: string;
  locale: string;
}

type Item = Record<string, string> & { key: string; index: string };

const keyOf = (column: number) => `c${column}`;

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

  get texts() {
    return this.args.data.rows.map((row) => row.text);
  }

  /** What each row sorts by: its cells' values, else their text */
  get keys() {
    return this.args.data.rows.map((row) =>
      row.text.map((text, column) => row.values?.[column] ?? text),
    );
  }

  get kinds(): Kind[] {
    return this.args.data.headers.map(
      (_, column) =>
        this.args.data.columns?.[column]?.kind ??
        kindOf(this.keys.map((row) => row[column] ?? '')),
    );
  }

  /** Only the columns with values that repeat */
  get filters(): { name: string; column: number; filter: Filter }[] {
    return this.args.data.headers
      .map((name, column) => ({
        name,
        column,
        filter: filterOf(
          this.texts.map((row) => row[column] ?? ''),
          // The values to click are text, a column of numbers too
          this.kinds[column] === 'date' ? 'text' : this.kinds[column],
          this.args.data.columns?.[column]?.filter,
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
      matches(row.text, this.picked)
        ? [
            Object.fromEntries([
              ['key', String(index)],
              ['index', String(index)],
              ...row.html.map((html, column) => [keyOf(column), html]),
            ]) as Item,
          ]
        : [],
    );
  }

  get count() {
    return this.args.words.count
      .replace('{shown}', String(this.items.length))
      .replace('{all}', String(this.texts.length));
  }

  get isFiltered() {
    return this.items.length < this.texts.length;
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
    <div class="smart-table not-prose my-8">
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
        <:cell as |c|>{{cellOf c.row c.column}}</:cell>
      </Table>
    </div>
  </template>
}

const valuesOf = (filter: Filter) =>
  filter.type === 'choices' ? filter.values : [];
const cellOf = (row: { data: Item }, column: { key: string }) =>
  htmlSafe(row.data[column.key] ?? '');
