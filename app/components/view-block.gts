import { hash } from '@ember/helper';

import { modifier } from 'ember-modifier';
import { t } from 'ember-intl';

import { barChart } from '../content/table-graph.ts';
import { SmartTable } from './smart-table.gts';

import type { TOC } from '@ember/component/template-only';
import type { Pin } from '../content/pins-map.ts';
import type { Chart, GraphData } from '../content/table-graph.ts';
import type { TableData } from './smart-table.gts';

/**
 * A ```view block's data, from the build (viewDataOf, lib/views.mjs): a
 * list or a table of posts, or a graph of them
 */
export type ViewData =
  | {
      as: 'list' | 'table';
      /** Its columns sort, it has a Filter (a view block's both) */
      sort: boolean;
      filter: boolean;
      /** A list's: its posts a page at a time, this many a page (per-page:) */
      perPage?: number;
      data: TableData;
    }
  | { as: 'graph'; graph: GraphData; locale: string }
  /** A map: a list's Filter and tabs over its posts' pins */
  | {
      as: 'map';
      sort: boolean;
      filter: boolean;
      perPage?: undefined;
      data: TableData;
      pins: Pin[];
    };

const isList = (view: ViewData) => view.as === 'list';

// A list's, a table's or a map's (its Filter), undefined for a graph
const tableOf = (view: ViewData) => (view.as === 'graph' ? undefined : view);

// A graph's, undefined for the others
const graphOf = (view: ViewData) => (view.as === 'graph' ? view : undefined);

// A map's pins, undefined for the others
const pinsOf = (view: ViewData) => (view.as === 'map' ? view.pins : undefined);

// Its bars, drawn by Chart.js in the browser only: the prerender draws no
// canvas
const bars = modifier(
  (
    canvas: HTMLCanvasElement,
    [labels, chart, index, locale]: [string[], Chart, number, string],
  ) => {
    if (import.meta.env.SSR) return;

    const drawn = barChart(canvas, labels, chart, index, locale);

    return () => void drawn.then((remove) => remove());
  },
);

/**
 * A ```view block in a post or page, where it's written (its template,
 * lib/template.mjs): its posts as the theme lists them, a table to sort
 * and filter (SmartTable), a graph, or a map of their places (PinsMap in
 * a SmartTable, for its Filter);
 * or a Markdown table marked sort or
 * filter (lib/table.mjs), a SmartTable too.
 */
export const ViewBlock: TOC<{ Args: { view: ViewData } }> = <template>
  {{#let (tableOf @view) as |table|}}
    {{#if table}}
      <SmartTable
        @data={{table.data}}
        @sort={{table.sort}}
        @filter={{table.filter}}
        @list={{isList table}}
        @pins={{pinsOf table}}
        @perPage={{table.perPage}}
        @words={{hash
          filter=(t "post.table.filter")
          clear=(t "post.table.clear")
          remove=(t "post.table.remove")
          empty=(t "post.table.empty")
          count=(t "post.table.count" shown="{shown}" all="{all}")
          total=(t "post.table.total")
          all=(t "post.table.all")
          locale=(t "locale")
          pages=(t "post.table.pages")
          previous=(t "post.table.previous")
          next=(t "post.table.next")
          previousPage=(t "post.table.previous-page")
          nextPage=(t "post.table.next-page")
          page=(t "post.table.page" page="{page}")
          morePages=(t "post.table.more-pages")
        }}
      />
    {{else}}
      {{#let (graphOf @view) as |view|}}
        {{#if view}}
          {{! A bar chart a column, its grid a faint line of the text's colour }}
          <div class="table-graph not-prose my-6 grid gap-8">
            {{#each view.graph.charts as |chart index|}}
              <figure class="m-0">
                <figcaption
                  class="mb-1 text-sm font-semibold"
                >{{chart.title}}</figcaption>
                <div class="relative h-64">
                  <canvas
                    class="text-current/15"
                    role="img"
                    aria-label={{chart.label}}
                    {{bars view.graph.labels chart index view.locale}}
                  ></canvas>
                </div>
              </figure>
            {{/each}}
          </div>
        {{/if}}
      {{/let}}
    {{/if}}
  {{/let}}
</template>;
