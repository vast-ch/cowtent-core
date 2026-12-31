import { hash } from '@ember/helper';
import { LinkTo } from '@ember/routing';

import { t } from 'ember-intl';

import { sectionModels, sectionRoute } from '../content/sections.ts';
import { pickOne } from '../content/table-filter.ts';
import { scaleStyle } from '../content/scale-colour.ts';
import { Inline } from './inline.gts';
import { Stars } from './stars.gts';

import type { TOC } from '@ember/component/template-only';

import type { Facts as FactsData } from '../content/schemas.ts';

const TH = 'w-1/3 py-2 pr-4 align-top font-medium text-slate-900';
const TD =
  'py-2 align-top [&_a]:text-colour-1-700 [&_a]:underline hover:[&_a]:text-colour-1-900';

/**
 * A post's facts as a table, before the story: its front matter drawn by
 * its folder's view (lib/views.mjs), formatted at build time (lib/facts.mjs); values may
 * hold links.
 */
export const Facts: TOC<{
  Args: {
    facts?: FactsData;
    /** The post's folder, whose first list a value links to, filtered */
    section: string;
  };
}> = <template>
  <section class="mb-12" aria-labelledby="facts-title" data-test-facts>
    <h2 id="facts-title" class="section-heading">
      {{t "post.facts.heading"}}
    </h2>
    <table class="mt-6 w-full text-left text-sm/6 text-slate-700">
      <tbody class="divide-y divide-slate-200">
        {{#each @facts.rows as |row|}}
          <tr data-test-fact={{row.label}}>
            <th scope="row" class={{TH}}>{{row.label}}</th>
            <td class={{TD}}>{{#if row.filter}}{{#let row.filter as |f|}}
                  {{! Each a link to its folder's first list, picked }}
                  {{#each f.values as |value index|}}{{if index ", "}}<LinkTo
                      @route={{sectionRoute @section}}
                      @models={{sectionModels @section}}
                      @query={{hash filter=(pickOne f.key value)}}
                      data-test-fact-filter={{f.key}}
                    >{{#if row.stars}}<Stars
                          @rating={{row.stars}}
                        />{{else}}{{value}}{{/if}}</LinkTo>{{/each}}
                {{/let}}{{else if
                (scaleStyle row.scale)
              }}{{! Its table's colour (lib/facts.mjs) }}<span
                  class="facts-scale -mx-1.5 rounded-md px-1.5 py-0.5 text-stone-900"
                  style={{scaleStyle row.scale}}
                ><Inline @parts={{row.parts}} /></span>{{else}}<Inline
                  @parts={{row.parts}}
                />{{/if}}</td>
          </tr>
        {{/each}}
      </tbody>
    </table>
  </section>
</template>;
