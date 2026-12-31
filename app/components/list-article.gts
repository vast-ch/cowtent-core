import { pageTitle } from 'ember-page-title';

import { Head } from './head.gts';
import { ViewBlock } from './view-block.gts';
import { listPath } from '../content/sections.ts';
import { widthOf, widthClass } from '../content/width.ts';

import type { TOC } from '@ember/component/template-only';
import type { ListModel } from '../content/section-model.ts';

// Whether its title is its folder's name, which a theme may show over the
// page already (the alps band, SectionName)
const eq = (a: string, b: string) => a === b;

/**
 * A list of a folder's posts on its page: its title, then its posts as
 * its view says (lib/views.mjs): the theme's list, a table or bar charts.
 */
export const ListArticle: TOC<{ Args: { model: ListModel } }> = <template>
  {{pageTitle @model.title}}
  <Head
    @title={{@model.title}}
    @path={{listPath @model.section.id @model.name}}
  />

  <article
    class="mx-auto {{widthClass @model.width}}"
    data-page-width={{widthOf @model.width}}
    data-test-list={{@model.name}}
  >
    <h1
      class="font-display text-4xl font-semibold text-stone-900 sm:text-5xl"
      data-section-name={{if (eq @model.title @model.section.label) ""}}
    >
      {{@model.title}}
    </h1>
    <div class="mt-10">
      <ViewBlock @view={{@model.view}} />
    </div>
  </article>
</template>;
