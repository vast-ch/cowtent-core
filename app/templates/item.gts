import { ListArticle } from '../components/list-article.gts';
import { NotFound } from '../components/not-found.gts';
import { PostArticle } from '../components/post-article.gts';

import type { TOC } from '@ember/component/template-only';
import type { PostModel } from '../components/post-article.gts';
import type { ListModel } from '../content/section-model.ts';

const listOf = (model: ListModel | PostModel) =>
  model.kind === 'list' ? model : undefined;
const postOf = (model: ListModel | PostModel) =>
  model.kind === 'post' ? model : undefined;

/** Another list of a folder, or a post's page (app/routes/item.ts) */
<template>
  {{#if @model}}
    {{#let (listOf @model) (postOf @model) as |list post|}}
      {{#if list}}
        <ListArticle @model={{list}} />
      {{else if post}}
        <PostArticle @model={{post}} />
      {{/if}}
    {{/let}}
  {{else}}
    <NotFound />
  {{/if}}
</template> satisfies TOC<{ Args: { model: ListModel | PostModel | null } }>;
