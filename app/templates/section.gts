import { ListArticle } from '../components/list-article.gts';
import { NotFound } from '../components/not-found.gts';
import { PageArticle } from '../components/page-article.gts';

import type { TOC } from '@ember/component/template-only';
import type { ListModel, PageModel } from '../content/section-model.ts';

const listOf = (model: ListModel | PageModel) =>
  model.kind === 'list' ? model : undefined;
const pageOf = (model: ListModel | PageModel) =>
  model.kind === 'page' ? model : undefined;

/** A folder of posts/: its first list, or its page (app/routes/section.ts) */
<template>
  {{#if @model}}
    {{#let (listOf @model) (pageOf @model) as |list page|}}
      {{#if list}}
        <ListArticle @model={{list}} />
      {{else if page}}
        <PageArticle @model={{page}} />
      {{/if}}
    {{/let}}
  {{else}}
    <NotFound />
  {{/if}}
</template> satisfies TOC<{ Args: { model: ListModel | PageModel | null } }>;
