import Component from '@glimmer/component';
import { service } from '@ember/service';
import { cached, tracked } from '@glimmer/tracking';
import { fn, hash } from '@ember/helper';
import { on } from '@ember/modifier';
import { LinkTo } from '@ember/routing';

import { Pagination, Table, Tabs, ToggleButton } from 'frontile';
import { modifier } from 'ember-modifier';

import { Inline } from './inline.gts';
import { Stars } from './stars.gts';
import { PinsMap } from './pins-map.gts';
import { ScatterGraph } from './scatter-graph.gts';
import { ThemePostList } from './themed.gts';
import { themeColour } from '../content/theme-colours.ts';
import { scaleStyle } from '../content/scale-colour.ts';
import { allPosts } from '../content/requests.ts';
import { readPicks, writePicks, type Picks } from '../content/table-filter.ts';
import { formatNumber, SEPARATOR, totalOf } from '../../lib/table-format.mjs';
import {
  filterOf,
  kindOf,
  matches,
  normalise,
  sortedOrder,
} from '../content/smart-table.ts';

import type { NumberFormat } from '../../lib/table-format.mjs';
import type { Pin } from '../content/pins-map.ts';
import type { ScatterData } from '../content/scatter-graph.ts';
import type { Filter, Kind, Picked } from '../content/smart-table.ts';
import type { SortItem } from 'frontile';
import type Owner from '@ember/owner';
import type { Post } from '../content/schemas.ts';
import type { Part } from './inline.gts';
import type Store from '../services/store.ts';
import type RouterService from '@ember/routing/router-service';
import { postModels } from '../content/sections.ts';

/**
 * What a table of posts (lib/views.mjs) says about a column on its
 * header; a Markdown table has none of it
 */
export interface ColumnData {
  /** Its id, a table of posts' (lib/views.mjs) */
  id?: string;
  kind?: Kind;
  /** Whether it filters by its values (or ranges), however many */
  filter?: 'choices' | 'none';
  /** sum, avg, min, max or count, of the rows shown */
  total?: string;
  format?: NumberFormat['format'];
  /** Its field's format from the language files, "{a} km" */
  pattern?: string;
  /** Its ranges to filter by, in order (< 10 km … > 50 km), from the build */
  ranges?: string[];
  /** Only filtered by, not shown (the tags of a table without them) */
  hidden?: boolean;
  /** Several values a cell (tags), filtered by each */
  multiple?: boolean;
  /** Its cells open their row's post (the title's) */
  link?: boolean;
}

/** A table of posts, from the build (app/components/view-block.gts) */
export interface TableData {
  /** The columns' names, as text */
  headers: string[];
  columns?: ColumnData[];
  /**
   * A tab a value of a column, like a spreadsheet's sheets (a table of
   * posts with tabs:): their order and the column's name; All, every
   * row, comes first and is the one it opens on
   */
  tabs?: {
    values: string[];
    label: string;
    /** Its column's id, its key in the address (?filter=year:2019) */
    id?: string;
  };
  /**
   * Each row's cells: their parts to show (lib/links.mjs), as text to filter, and as the value
   * to sort and total by when it has one (a table of posts)
   */
  rows: {
    parts: Part[][];
    text: string[];
    values?: (string | undefined)[];
    /** The tab it's in */
    tab?: string;
    /** The post it is, in a list of posts (as: list) */
    post?: string;
    /** Where each cell is on its column's colour scale, 0 to 1 (scale:) */
    scales?: (number | undefined)[];
    /** The range each cell's number is in, to filter by (< 20 km) */
    ranges?: (string | undefined)[];
  }[];
}

export interface TableWords {
  filter: string;
  clear: string;
  /** A picked value's pill, which takes it away */
  remove: string;
  empty: string;
  /** "{shown} of {all}" */
  count: string;
  /** The footer, under the totals */
  total: string;
  /** The tab with every row */
  all: string;
  locale: string;
  /** The pager under a list of posts: its name, its buttons' words, "Page {page}" */
  pages: string;
  previous: string;
  next: string;
  previousPage: string;
  nextPage: string;
  page: string;
  morePages: string;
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
  Args: {
    data: TableData;
    sort: boolean;
    filter: boolean;
    /** The rows shown as the theme lists posts, not as a table (as: list) */
    list?: boolean;
    /** A list's: its posts a page at a time, this many a page (per-page:) */
    perPage?: number;
    /** A map's pins, drawn in place of the rows: those of the rows shown */
    pins?: Pin[];
    /** A scatter graph's dots, drawn in place of the rows: likewise */
    scatter?: ScatterData;
    words: TableWords;
  };
}> {
  @service declare store: Store;
  @tracked allPosts?: Post[];

  constructor(owner: Owner, args: SmartTable['args']) {
    super(owner, args);

    if (args.list) {
      void this.store.request(allPosts()).then(({ content }) => {
        this.allPosts = content.data;
      });
    }
  }

  /** The posts of the rows shown, by their id (a map's pins, a graph's dots) */
  get shownPosts(): string[] {
    return this.items.map((item) => String(item['post']));
  }

  /** The posts of the rows shown, in their order (as: list) */
  get posts(): Post[] {
    const byId = new Map(this.allPosts?.map((post) => [post.id, post]));

    return this.items.flatMap((item) => {
      const post = byId.get(this.args.data.rows[Number(item.index)]!.post!);

      return post ? [post] : [];
    });
  }

  @service declare router: RouterService;
  @tracked isOpen = false;

  /** The page of the list shown, 1 the first: the address's (?page=2), at most the last */
  get page() {
    const asked = Number(this.router.currentRoute?.queryParams['page']);
    const last = Math.max(1, Math.ceil(this.posts.length / this.perPage));

    return Number.isInteger(asked) && asked > 1 ? Math.min(asked, last) : 1;
  }

  /** How many posts a page shows: all of them without per-page: */
  get perPage() {
    return this.args.perPage ?? Math.max(1, this.posts.length);
  }

  /** The posts of the page shown */
  get pagePosts() {
    const from = (this.page - 1) * this.perPage;

    return this.posts.slice(from, from + this.perPage);
  }

  get hasPages() {
    return this.posts.length > this.perPage;
  }

  get pagerLabels() {
    const words = this.args.words;

    return {
      previous: words.previous,
      next: words.next,
      previousPage: words.previousPage,
      nextPage: words.nextPage,
      morePages: words.morePages,
      page: (page: number) => words.page.replace('{page}', String(page)),
    };
  }

  // The list's element, to scroll back to its top on another page
  element?: HTMLElement;

  setElement = modifier((element: HTMLElement) => {
    this.element = element;
  });

  // Into the address, a page a step back in the browser's history: to
  // bookmark or send; then up to the list's first post
  goTo = (page: number) => {
    void this.router
      .transitionTo({
        queryParams: { page: page === 1 ? null : String(page) },
      })
      .then(() => this.element?.scrollIntoView({ block: 'start' }));
  };

  /** The one with every row, then the tabs */
  get tabs() {
    const tabs = this.args.data.tabs;

    return tabs ? [ALL, ...tabs.values] : undefined;
  }

  /** The tab's key in the address, ?filter=year:2019 */
  get tabKey() {
    const tabs = this.args.data.tabs;

    return tabs ? (tabs.id ?? tabs.label) : undefined;
  }

  /** The tab shown: the address's, else All */
  get tab() {
    const tabs = this.args.data.tabs;
    const picked = tabs ? this.picks.get(this.tabKey!)?.[0] : undefined;

    return picked !== undefined && tabs!.values.includes(picked) ? picked : ALL;
  }

  pickTab = (tab: string) => {
    const picks = new Map(this.picks);

    // All is where it opens: nothing of it in the address
    if (tab === ALL) picks.delete(this.tabKey!);
    else picks.set(this.tabKey!, [tab]);
    this.savePicks(picks);
  };

  tabName = (tab: string) => (tab === ALL ? this.args.words.all : tab);

  /** Whether a row is in the tab shown */
  inTab = (index: number) =>
    this.tab === ALL || this.args.data.rows[index]?.tab === this.tab;

  /** How many rows the tab has, before the filter */
  get tabCount() {
    return this.args.data.rows.filter((_, index) => this.inTab(index)).length;
  }

  /** What a table of posts says of a column (lib/views.mjs) */
  columnData = (column: number) => this.args.data.columns?.[column];

  get hasValues() {
    return this.args.data.rows.some((row) => row.values !== undefined);
  }

  @cached
  get texts() {
    return this.args.data.rows.map((row) => row.text);
  }

  /**
   * What each row filters by: its cells' text, a number's range's name in
   * its place (< 20 km, written by the build)
   */
  @cached
  get filterTexts() {
    return this.args.data.rows.map((row) =>
      row.text.map((text, column) =>
        this.columnData(column)?.ranges
          ? (row.ranges?.[column] ?? '')
          : this.columnData(column)?.multiple
            ? (row.values?.[column] ?? '')
            : text,
      ),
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
        this.columnData(column)?.kind ??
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
          // ★★★★☆, 2025-08-22 for a date), its ranges in their order; a
          // written one's dates by text
          this.hasValues || this.kinds[column] !== 'date'
            ? this.kinds[column]
            : 'text',
          this.columnData(column)?.filter,
          this.columnData(column)?.ranges
            ? this.rangeKeys(column)
            : this.hasValues
              ? this.args.data.rows.map((row) => row.values?.[column])
              : undefined,
        ),
      }))
      .filter(({ filter }) => filter.type === 'choices');
  }

  /**
   * The values each filter column still has, in the tab and with what's
   * picked in the other columns: a choice that would leave no row is
   * struck through, as the sidebar's were
   */
  @cached
  get available() {
    const available = new Map<number, Set<string>>();

    for (const { column } of this.filters) {
      const others = new Map(this.picked);

      others.delete(column);

      const values = new Set<string>();

      this.filterTexts.forEach((row, index) => {
        if (!this.inTab(index) || !matches(row, others)) return;
        for (const value of (row[column] ?? '').split(SEPARATOR)) {
          values.add(normalise(value));
        }
      });
      available.set(column, values);
    }

    return available;
  }

  /** What's picked, in the filters' order, each with its filter's colour */
  get pickedPills() {
    return this.filters.flatMap(({ name, column, filter }, index) =>
      valuesOf(filter)
        .filter((value) => this.isPicked(column, value))
        .map((value) => ({ name, column, value, index })),
    );
  }

  leadsNowhere = (column: number, value: string) =>
    !this.isPicked(column, value) && !this.available.get(column)?.has(value);

  get canFilter() {
    return this.args.filter && this.filters.length > 0;
  }

  get columns() {
    return this.args.data.headers.flatMap((name, column) =>
      this.columnData(column)?.hidden
        ? []
        : [{ key: keyOf(column), name, isSortable: this.args.sort }],
    );
  }

  get items(): Item[] {
    return this.args.data.rows.flatMap((row, index) =>
      this.inTab(index) && matches(this.filterTexts[index]!, this.picked)
        ? [
            Object.fromEntries([
              ['key', String(index)],
              ['index', String(index)],
              ['post', row.post ?? ''],
              ...(row.scales ?? []).flatMap((scale, column) =>
                scale === undefined ? [] : [[`s${column}`, String(scale)]],
              ),
              // A rating, drawn by Stars: its value, 1 to 5
              ...(row.values ?? []).flatMap((value, column) =>
                this.columnData(column)?.format === 'stars' &&
                value !== undefined
                  ? [[`r${column}`, value]]
                  : [],
              ),
            ]) as Item,
          ]
        : [],
    );
  }

  // What a range sorts by in the filter: its place in the column's ranges
  rangeKeys(column: number) {
    const names = this.args.data.columns![column]!.ranges!;

    return this.args.data.rows.map((row) => {
      const name = row.ranges?.[column];

      return name === undefined ? undefined : String(names.indexOf(name));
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

    return columns.flatMap((column, index) => {
      if (column.hidden) return [];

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

      return [{ key: keyOf(index), name }];
    });
  }

  /**
   * The post a cell opens, its folder and id, when its column links (the
   * title), else undefined
   */
  linkOf = (row: { data: Item }, column: { key: string }) =>
    this.columnData(Number(column.key.slice(1)))?.link && row.data.post
      ? postModels(row.data.post)
      : undefined;

  /** A cell's parts: its text, emphasis and links (lib/links.mjs) */
  partsOf = (row: { data: Item }, column: { key: string }) =>
    this.args.data.rows[Number(row.data['index'])]?.parts[
      Number(column.key.slice(1))
    ] ?? [];

  /** A column's key in the address: its id, else its name */
  keyOf = (column: number) =>
    this.columnData(column)?.id ?? this.args.data.headers[column]!;

  /** Every table's picks of the page, from its address (?filter=) */
  get picks(): Picks {
    return readPicks(
      this.router.currentRoute?.queryParams['filter'] as string | undefined,
    );
  }

  /** What's picked in each of this table's columns */
  @cached
  get picked(): Map<number, Picked> {
    const picks = this.picks;
    const picked = new Map<number, Picked>();

    this.args.data.headers.forEach((_, column) => {
      const values = picks.get(this.keyOf(column));

      if (values) picked.set(column, new Set(values));
    });

    return picked;
  }

  // Into the address, which is what's picked: to bookmark or send; a
  // list from its first page again
  savePicks(picks: Picks) {
    void this.router.replaceWith({
      queryParams: { filter: writePicks(picks), page: null },
    });
  }

  isPicked = (column: number, value: string) => {
    const pick = this.picked.get(column);

    return pick instanceof Set && pick.has(value);
  };

  pick = (column: number, value: string, isSelected: boolean) => {
    const picks = new Map(this.picks);
    const key = this.keyOf(column);
    const values = (picks.get(key) ?? []).filter((one) => one !== value);

    picks.set(key, isSelected ? [...values, value] : values);
    this.savePicks(picks);
  };

  // This table's picks; another table's of the page stay
  clear = () => {
    const picks = new Map(this.picks);

    this.args.data.headers.forEach((_, column) =>
      picks.delete(this.keyOf(column)),
    );
    this.savePicks(picks);
  };

  toggle = () => {
    this.isOpen = !this.isOpen;
  };

  <template>
    <div
      class="smart-table not-prose [&_[data-part=sort-button]]:flex
        {{if @list 'mb-8' 'my-8'}}
        {{alignOf this.kinds}}"
      {{this.setElement}}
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
        <div class="flex flex-wrap items-center gap-2 text-sm">
          {{! The size of the pills next to it }}
          <ToggleButton
            @isSelected={{this.isOpen}}
            @onChange={{this.toggle}}
            @size="xs"
            @class="smart-table-toggle h-7 gap-1.5 px-3 text-sm font-medium"
            aria-expanded={{if this.isOpen "true" "false"}}
          >
            <svg
              viewBox="0 0 24 24"
              class="size-3.5"
              aria-hidden="true"
              fill="currentColor"
            ><path d="M3 5h18l-7 8v6l-4 2v-8z" /></svg>
            {{@words.filter}}
            {{! A chevron: down to open the filters, up to close them }}
            <svg
              viewBox="0 0 24 24"
              class="size-3.5 transition-transform
                {{if this.isOpen 'rotate-180'}}"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="3"
              stroke-linecap="round"
              stroke-linejoin="round"
            ><path d="m6 9 6 6 6-6" /></svg>
          </ToggleButton>
          {{! What's picked, each a pill in its filter's colour: a click
              takes it away }}
          {{#each this.pickedPills as |p|}}
            <button
              type="button"
              class="smart-table-picked inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium
                {{colourOf p.index 'picked'}}"
              title="{{p.name}}: {{p.value}}"
              aria-label="{{@words.remove}}: {{p.name}} {{p.value}}"
              {{on "click" (fn this.pick p.column p.value false)}}
            >{{p.value}}<span aria-hidden="true">×</span></button>
          {{/each}}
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
            class="smart-table-filters mt-2 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] items-center gap-x-2.5 gap-y-1 rounded-lg bg-stone-50 px-2.5 py-1.5 ring-1 ring-stone-200"
          >
            {{#each this.filters as |f index|}}
              <span
                class="max-w-36 truncate text-xs font-semibold sm:max-w-48
                  {{colourOf index 'label'}}"
                title={{f.name}}
              >{{f.name}}</span>
              <div
                class="smart-table-filter flex min-w-0 [scrollbar-width:none] items-center gap-0.5 overflow-x-auto"
                role="group"
                aria-label={{f.name}}
                data-column={{f.column}}
              >
                {{#each (valuesOf f.filter) as |value|}}
                  <ToggleButton
                    @size="xs"
                    @isSelected={{this.isPicked f.column value}}
                    @onChange={{fn this.pick f.column value}}
                    @class="smart-table-choice h-6 shrink-0 px-2 text-xs whitespace-nowrap font-normal
                      {{colourOf
                      index
                      (if (this.isPicked f.column value) 'picked' 'choice')
                    }}
                      {{if
                      (this.leadsNowhere f.column value)
                      'line-through opacity-50'
                    }}"
                    data-test-leads-nowhere={{this.leadsNowhere f.column value}}
                  >{{value}}</ToggleButton>
                {{/each}}
              </div>
            {{/each}}
          </div>
        {{/if}}
      {{/if}}

      {{#if @pins}}
        <PinsMap @pins={{@pins}} @shown={{this.shownPosts}} />
      {{else if @scatter}}
        <ScatterGraph
          @scatter={{@scatter}}
          @locale={{@words.locale}}
          @shown={{this.shownPosts}}
        />
      {{else if @list}}
        <div class="mt-6">
          {{#if this.posts.length}}
            <ThemePostList @posts={{this.pagePosts}} />
            {{#if this.hasPages}}
              <Pagination
                @total={{this.posts.length}}
                @pageSize={{this.perPage}}
                @page={{this.page}}
                @onChange={{this.goTo}}
                @label={{@words.pages}}
                @labels={{this.pagerLabels}}
                {{! In the theme's colours, the page shown colour-1 }}
                @classes={{hash
                  page="text-stone-700 data-[active=true]:bg-colour-1-600 data-[active=true]:text-white"
                  prev="text-stone-700"
                  next="text-stone-700"
                  ellipsis="text-stone-500"
                }}
                class="smart-table-pages mt-10"
              />
            {{/if}}
          {{else if this.allPosts}}
            <p class="text-stone-600">{{@words.empty}}</p>
          {{/if}}
        </div>
      {{else}}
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
              {{else if (this.linkOf c.row c.column)}}
                <LinkTo
                  @route="item"
                  @models={{this.linkOf c.row c.column}}
                ><Inline @parts={{this.partsOf c.row c.column}} /></LinkTo>
              {{else if scale}}
                {{! The colour scale: green the lowest of its column, red the
                highest (lib/views.mjs) }}
                <span
                  class="smart-table-scale -mx-1.5 rounded-md px-1.5 py-0.5 text-stone-900"
                  style={{scale}}
                ><Inline @parts={{this.partsOf c.row c.column}} /></span>
              {{else}}
                <Inline @parts={{this.partsOf c.row c.column}} />
              {{/if}}
            {{/let}}
          </:cell>
        </Table>
      {{/if}}
    </div>
  </template>
}

// A filter's colour, the theme's colour-1, colour-2... in turn: its name,
// a choice, a choice picked
const colourOf = (index: number, part: 'label' | 'choice' | 'picked') =>
  themeColour(index)[part];

const valuesOf = (filter: Filter) =>
  filter.type === 'choices' ? filter.values : [];
// A cell's colour on its column's scale: green the lowest, red the
// highest, or the blog's scale-colours: (lib/table-format.mjs)
const scaleOf = (row: { data: Item }, column: { key: string }) => {
  const scale = row.data[`s${column.key.slice(1)}`];

  return scaleStyle(scale === undefined ? undefined : Number(scale));
};
// A rating's stars, 1 to 5, else undefined
const ratingOf = (row: { data: Item }, column: { key: string }) => {
  const rating = row.data[`r${column.key.slice(1)}`];

  return rating === undefined ? undefined : Number(rating);
};
