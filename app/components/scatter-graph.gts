import Component from '@glimmer/component';
import { service } from '@ember/service';

import { modifier } from 'ember-modifier';

import { scatterGraph } from '../content/scatter-graph.ts';
import { postModels } from '../content/sections.ts';

import type RouterService from '@ember/routing/router-service';
import type { ScatterData, ScatterOnCanvas } from '../content/scatter-graph.ts';

/**
 * A list as: scatter-graph, a dot a post (app/content/scatter-graph.ts),
 * each opening its post; drawn in the browser only, the prerender draws
 * an empty box for it
 */
export class ScatterGraph extends Component<{
  Args: {
    scatter: ScatterData;
    locale: string;
    /** The posts whose dots show: those its Filter leaves (SmartTable) */
    shown: string[];
  };
}> {
  @service declare router: RouterService;

  drawn?: Promise<ScatterOnCanvas>;

  draw = modifier(
    (canvas: HTMLCanvasElement, [scatter, locale]: [ScatterData, string]) => {
      if (import.meta.env.SSR) return;

      const drawn = scatterGraph(
        canvas,
        scatter,
        locale,
        (post) => void this.router.transitionTo('item', ...postModels(post)),
      );

      this.drawn = drawn;

      return () => void drawn.then(({ remove }) => remove());
    },
  );

  // The dots of the posts shown, on the graph drawn: picked in the Filter
  shows = modifier((_canvas: HTMLCanvasElement, [shown]: [string[]]) => {
    void this.drawn?.then(({ show }) => show(shown));
  });

  <template>
    <div
      class="scatter-graph not-prose relative my-6 h-[28rem]"
      data-test-scatter-graph={{@scatter.points.length}}
    >
      <canvas
        class="text-current/15"
        role="img"
        aria-label={{@scatter.label}}
        {{this.draw @scatter @locale}}
        {{this.shows @shown}}
      ></canvas>
    </div>
  </template>
}
