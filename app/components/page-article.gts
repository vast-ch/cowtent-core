import { ResponsiveImage } from '@responsive-image/ember';
import { pageTitle } from 'ember-page-title';

import { Head } from './head.gts';
import { Prose } from './prose.gts';
import { pageCover } from '../content/covers.ts';
import { PROSE_SIZES, photoUrl } from '../content/photo.ts';
import { sectionModels } from '../content/sections.ts';
import { widthOf, widthClass } from '../content/width.ts';

import type { TOC } from '@ember/component/template-only';
import type { PageModel } from '../content/section-model.ts';

// Its folder's address, / for the home's
const path = (id: string) => `/${sectionModels(id).join('/')}`;

// Whether the page's title is its folder's name, which a theme may show
// over the page already (the alps band, SectionName)
const eq = (a: string, b: string) => a === b;

const previewImage = (id: string) => {
  const cover = pageCover(id);

  return cover ? photoUrl(cover.photo) : undefined;
};

/**
 * A folder's page of its own (About me…): title, photo, text.
 */
export const PageArticle: TOC<{ Args: { model: PageModel } }> = <template>
  {{#let @model.page as |page|}}
    {{pageTitle page.title}}
    <Head
      @title={{page.title}}
      @image={{previewImage page.id}}
      @path={{path page.id}}
    />

    <article
      class="mx-auto {{widthClass page.width}}"
      data-page-width={{widthOf page.width}}
    >
      <h1
        class="font-display text-4xl font-semibold text-stone-900 sm:text-5xl"
        data-section-name={{if (eq page.title @model.section.label) ""}}
      >
        {{page.title}}
      </h1>
      {{#let (pageCover page.id) as |cover|}}
        {{#if cover}}
          <ResponsiveImage
            @src={{cover.photo}}
            @sizes={{PROSE_SIZES}}
            alt={{cover.alt}}
            loading="eager"
            class="mt-8 max-h-[32rem] w-full rounded-3xl object-cover"
          />
        {{/if}}
      {{/let}}
      {{#if @model.body}}
        <Prose @body={{@model.body}} class="mt-10" />
      {{/if}}
    </article>
  {{/let}}
</template>;
