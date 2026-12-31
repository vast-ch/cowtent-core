import { LinkTo } from '@ember/routing';

import { ResponsiveImage } from '@responsive-image/ember';
import { t } from 'ember-intl';
import { pageTitle } from 'ember-page-title';
import site from 'virtual:blog-site';

import { DraftRibbon } from './draft-ribbon.gts';
import { Facts } from './facts.gts';
import { Feedback } from './feedback.gts';
import { Gallery } from './gallery.gts';
import { Head } from './head.gts';
import { PostSource } from './post-source.gts';
import { PostTags } from './post-tags.gts';
import { Prose } from './prose.gts';
import { Route } from './route.gts';
import { postCover } from '../content/covers.ts';
import { PROSE_SIZES, photoUrl } from '../content/photo.ts';
import { postModels, postPath } from '../content/sections.ts';
import { widthOf, widthClass } from '../content/width.ts';

import type { Section } from 'virtual:blog-site';
import type { TOC } from '@ember/component/template-only';
import type { ComponentLike } from '@glint/template';
import type { GalleryPhoto } from '../content/gallery.ts';
import type { PostRoute } from '../content/route.ts';
import type { Facts as FactRows, Post } from '../content/schemas.ts';

const previewImage = (id: string) => {
  const cover = postCover(id);

  return cover ? photoUrl(cover.photo) : undefined;
};

// Newer or older: a card linking to the post next to this one
const Neighbour: TOC<{
  Element: HTMLAnchorElement;
  Args: { post: Post; label: string };
}> = <template>
  <LinkTo
    @route="item"
    @models={{postModels @post.id}}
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

/** A post's page's model (app/routes/item.ts) */
export type PostModel = {
  kind: 'post';
  section: Section;
  post: Post;
  body?: ComponentLike;
  newer?: Post;
  older?: Post;
  gallery: GalleryPhoto[];
  routes: PostRoute[];
  facts?: FactRows;
};

/**
 * A post's page (app/templates/item.gts): date, title and tags, the
 * cover, the facts, the excerpt and the story, the route's map, the
 * gallery, then the way to the next one of its folder.
 */
export const PostArticle: TOC<{ Args: { model: PostModel } }> = <template>
  {{#let @model.post as |post|}}
    {{pageTitle post.title}}
    <Head
      @title={{post.title}}
      @description={{post.excerpt}}
      @image={{previewImage post.id}}
      @path={{postPath post.id}}
      @type="article"
    />

    <article
      class="relative mx-auto {{widthClass post.width}}"
      data-page-width={{widthOf post.width}}
    >
      <DraftRibbon @post={{post}} />

      <h1
        class="font-display text-4xl font-semibold text-stone-900 sm:text-5xl"
      >
        {{post.title}}
      </h1>
      {{! Each a link to its folder's first list, filtered by it }}
      <PostTags @post={{post}} class="mt-5" />

      {{#let (postCover post.id) as |cover|}}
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
          <Facts @facts={{@model.facts}} @section={{post.section}} />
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

      {{! After the article: the Markdown it's written in, beside it }}
      {{#if site.showSource}}
        <PostSource
          @post={{post}}
          @body={{@model.body}}
          @facts={{@model.facts}}
        />
      {{/if}}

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
</template>;

function gt(a: number, b: number) {
  return a > b;
}

function or(...values: unknown[]) {
  return values.some(Boolean);
}
