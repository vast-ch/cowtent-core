import { ResponsiveImage } from '@responsive-image/ember';
import { pageTitle } from 'ember-page-title';

import { Head } from '../components/head.gts';
import { NotFound } from '../components/not-found.gts';
import { Prose } from '../components/prose.gts';
import { pageCover } from '../content/covers.ts';
import { menuLabel } from '../content/menu.ts';
import { PROSE_SIZES, photoUrl } from '../content/photo.ts';

import type { TOC } from '@ember/component/template-only';
import type { ComponentLike } from '@glint/template';
import type { Page } from '../content/schemas.ts';
import { widthOf, widthClass } from '../content/width.ts';

// The home's is the site's address
const path = (id: string) => (id === 'index' ? '/' : `/page/${id}`);

// Whether the page's title is the name the menu gives it, which a theme
// may show over the page already (the alps band, SectionName)
const isSectionName = (page: Page) =>
  (menuLabel(page.id) ?? page.title) === page.title;

const previewImage = (id: string) => {
  const cover = pageCover(id);

  return cover ? photoUrl(cover.photo) : undefined;
};

/**
 * A standalone page (About me…): title, photo, text.
 */
<template>
  {{#if @model}}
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
          data-section-name={{if (isSectionName page) ""}}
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
  {{else}}
    <NotFound />
  {{/if}}
</template> satisfies TOC<{
  Args: { model: { page: Page; body?: ComponentLike } | null };
}>;
