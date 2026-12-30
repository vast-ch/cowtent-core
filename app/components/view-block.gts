import { hash } from '@ember/helper';

import { modifier } from 'ember-modifier';
import { t } from 'ember-intl';

import { tableGraph } from '../content/table-graph.ts';
import { SmartTable } from './smart-table.gts';

import type { TOC } from '@ember/component/template-only';
import type { GraphData } from '../content/table-graph.ts';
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
      /** Its view, a list's posts' covers its cover: (none for a table
       * written in Markdown) */
      view?: string;
      /** A list's: the page its posts' cards open (links: title:) */
      link?: string;
      data: TableData;
    }
  | { as: 'graph'; graph: GraphData; locale: string };

const isList = (view: ViewData) => view.as === 'list';

// A list's or a table's, undefined for a graph
const tableOf = (view: ViewData) => (view.as === 'graph' ? undefined : view);

// A bar chart a column, drawn in the browser only: the prerender has no
// canvas
const graph = modifier((element: HTMLElement, [view]: [ViewData]) => {
  if (import.meta.env.SSR || view.as !== 'graph') return;

  const drawn = tableGraph(element, view.graph, view.locale);

  return () => void drawn.then((remove) => remove());
});

/**
 * A ```view block in a post or page, where it's written (its template,
 * lib/template.mjs): its posts as the theme lists them, a table to sort
 * and filter (SmartTable), or a graph; or a Markdown table marked sort or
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
        @link={{table.link}}
        @view={{table.view}}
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
    {{else}}
      <div class="table-graph not-prose my-6 grid gap-8" {{graph @view}}></div>
    {{/if}}
  {{/let}}
</template>;
