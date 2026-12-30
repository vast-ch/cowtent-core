import { LinkTo } from '@ember/routing';

import { ResponsiveImage } from '@responsive-image/ember';
import { t } from 'ember-intl';
import { pageTitle } from 'ember-page-title';
import site from 'virtual:blog-site';

import { DraftRibbon } from '../components/draft-ribbon.gts';
import { Facts } from '../components/facts.gts';
import { Feedback } from '../components/feedback.gts';
import { FormattedDate } from '../components/formatted-date.gts';
import { Gallery } from '../components/gallery.gts';
import { Head } from '../components/head.gts';
import { NotFound } from '../components/not-found.gts';
import { PostSource } from '../components/post-source.gts';
import { PostTags } from '../components/post-tags.gts';
import { Prose } from '../components/prose.gts';
import { Route } from '../components/route.gts';
import { postCover } from '../content/covers.ts';
import { PROSE_SIZES, photoUrl } from '../content/photo.ts';
import { widthOf, widthClass } from '../content/width.ts';

import type { TOC } from '@ember/component/template-only';
import type { ComponentLike } from '@glint/template';
import type { GalleryPhoto } from '../content/gallery.ts';
import type { PostRoute } from '../content/route.ts';
import type { Facts as FactRows, Post } from '../content/schemas.ts';
import { ADVENTURE, postOn } from '../content/links.ts';

// Its address wherever it's named, on whichever page it's shown
const path = (id: string) => `/${ADVENTURE}/${id}`;

const previewImage = (id: string, view: string) => {
  const cover = postCover(id, view);

  return cover ? photoUrl(cover.photo) : undefined;
};

// Newer or older: a card linking to the post next to this one
const Neighbour: TOC<{
  Element: HTMLAnchorElement;
  Args: { post: Post; label: string };
}> = <template>
  <LinkTo
    @route="detail"
    @models={{postOn undefined @post.id}}
    ...attributes
    class="block rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200 hover:ring-colour-1-300"
  >
    <span class="text-xs font-medium tracking-wide text-stone-500 uppercase">
      {{@label}}
    </span>
    <span class="mt-1 block font-display text-lg font-semibold text-stone-900">
      {{@post.title}}
    </span>
  </LinkTo>
</template>;

/**
 * A post: date, title and tags, the cover, the facts, the excerpt and the
 * story, the route's map, the gallery, then the way to the next one.
 */
<template>
  {{#if @model}}
    {{#let @model.post as |post|}}
      {{pageTitle post.title}}
      <Head
        @title={{post.title}}
        @description={{post.excerpt}}
        @image={{previewImage post.id @model.view}}
        @path={{path post.id}}
        @type="article"
      />

      <article
        class="relative mx-auto {{widthClass post.width}}"
        data-page-width={{widthOf post.width}}
      >
        <DraftRibbon @post={{post}} />

        <FormattedDate
          @date={{post.date}}
          class="text-sm font-medium tracking-wide text-stone-500 uppercase"
        />
        <h1
          class="mt-3 font-display text-4xl font-semibold text-stone-900 sm:text-5xl"
        >
          {{post.title}}
        </h1>
        {{! Each a link to the home, filtered by it }}
        <PostTags @post={{post}} class="mt-5" />

        {{#if site.showSource}}
          <PostSource
            @post={{post}}
            @body={{@model.body}}
            @facts={{@model.facts}}
          />
        {{/if}}

        {{#let (postCover post.id @model.view) as |cover|}}
          {{#if cover}}
            <ResponsiveImage
              @src={{cover.photo}}
              @sizes={{PROSE_SIZES}}
              alt={{cover.alt}}
              loading="eager"
              data-test-cover
              class="mt-8 aspect-[3/2] w-full rounded-3xl object-cover"
            />
          {{/if}}
        {{/let}}

        <div class="mt-10 space-y-12">
          {{#if @model.facts}}
            <Facts @facts={{@model.facts}} />
          {{/if}}

          {{#if (or @model.body post.excerpt)}}
            <Prose @body={{@model.body}} @lead={{post.excerpt}} />
          {{/if}}

          {{#if @model.routes.length}}
            <Route
              @routes={{@model.routes}}
              @points={{@model.facts.points}}
              @photos={{@model.gallery}}
            />
          {{/if}}

          {{#if @model.gallery.length}}
            <Gallery
              @photos={{@model.gallery}}
              @onMap={{if @model.routes.length true false}}
              @byRoute={{gt @model.routes.length 1}}
            />
          {{/if}}

          {{#if site.email}}
            <Feedback @post={{post}} />
          {{/if}}
        </div>

        {{#if (or @model.newer @model.older)}}
          <nav
            class="mt-16 grid gap-4 border-t border-stone-200 pt-8 sm:grid-cols-2"
            aria-label={{t "post.more"}}
          >
            {{#if @model.newer}}
              <Neighbour @post={{@model.newer}} @label={{t "post.newer"}} />
            {{/if}}
            {{#if @model.older}}
              <Neighbour
                @post={{@model.older}}
                @label={{t "post.older"}}
                class="sm:col-start-2"
              />
            {{/if}}
          </nav>
        {{/if}}
      </article>
    {{/let}}
  {{else}}
    <NotFound />
  {{/if}}
</template> satisfies TOC<{
  Args: {
    model: {
      post: Post;
      body?: ComponentLike;
      newer?: Post;
      older?: Post;
      view: string;
      gallery: GalleryPhoto[];
      routes: PostRoute[];
      facts?: FactRows;
    } | null;
  };
}>;

function gt(a: number, b: number) {
  return a > b;
}

function or(...values: unknown[]) {
  return values.some(Boolean);
}
