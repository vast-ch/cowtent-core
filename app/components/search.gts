import Component from '@glimmer/component';
import { array, concat } from '@ember/helper';
import { on } from '@ember/modifier';
import { service } from '@ember/service';

import { CommandDialog } from 'frontile/collections';
import { t } from 'ember-intl';

import { FormattedDate } from './formatted-date.gts';
import { search } from '../content/search.ts';

import type { TOC } from '@ember/component/template-only';
import type RouterService from '@ember/routing/router-service';
import type { Part, Result } from '../content/search.ts';
import type SearchService from '../services/search.ts';
import { postModels } from '../content/sections.ts';

// The magnifying glass
const Icon: TOC<{ Element: SVGElement }> = <template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    aria-hidden="true"
    ...attributes
  ><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
</template>;

// A bit of text, its matches marked
const Marked: TOC<{ Args: { parts: Part[] } }> = <template>
  {{#each @parts as |part|}}{{#if part.mark}}<mark
        class="rounded-sm bg-colour-1-100 text-colour-1-900"
      >{{part.text}}</mark>{{else}}{{part.text}}{{/if}}{{/each}}
</template>;

/**
 * A button that opens the search, wherever a theme puts it. With @compact
 * only the magnifying glass (the bar on a phone); else the glass, Search
 * and the key that opens it too.
 */
export class SearchButton extends Component<{
  Element: HTMLButtonElement;
  Args: { compact?: boolean };
}> {
  @service declare search: SearchService;

  <template>
    <button
      type="button"
      class="flex cursor-pointer items-center gap-2"
      aria-label={{if @compact (t "search.button")}}
      data-test-search-button
      {{on "click" this.search.open}}
      ...attributes
    >
      <Icon class="size-5 shrink-0" />
      {{#unless @compact}}
        <span class="flex-1 text-left">{{t "search.button"}}</span>
        <kbd
          class="rounded border border-current/20 px-1.5 font-sans text-xs opacity-70"
        >/</kbd>
      {{/unless}}
    </button>
  </template>
}

/**
 * The search, once on every page: a box over the page (Frontile's
 * CommandDialog), opened by a SearchButton, Cmd+K (Ctrl+K) or /. It looks
 * through every listed post (lib/search.mjs), loaded the first time it
 * opens; a result opens the post's page, /<folder>/<id>.
 */
export class SearchDialog extends Component {
  @service declare search: SearchService;
  @service declare router: RouterService;

  find = async (query: string): Promise<Result[]> => {
    const { default: posts } = await import('virtual:blog-search');

    return search(posts, query);
  };

  open = (id: string) => {
    this.search.close();
    void this.router.transitionTo('item', ...postModels(id));
  };

  <template>
    <CommandDialog
      @isOpen={{this.search.isOpen}}
      @onOpen={{this.search.open}}
      @onClose={{this.search.close}}
      @shortcut={{array "mod+k" "/"}}
      @onSearch={{this.find}}
      @searchDebounce={{100}}
      @onSelect={{this.open}}
      @label={{t "search.label"}}
      @placeholder={{t "search.placeholder"}}
      data-test-search
      as |c|
    >
      <c.Input />
      <c.List>
        <:item as |i|>
          {{! A result is as high as its lines: the list, a scrolling flex
          column, would squeeze many of them into each other }}
          <i.Item
            @key={{i.key}}
            @textValue={{i.label}}
            class="shrink-0"
            data-test-search-result
          >
            <div class="min-w-0 py-1 whitespace-normal">
              <div class="flex items-baseline justify-between gap-3">
                <span class="font-semibold"><Marked
                    @parts={{i.item.titleParts}}
                  /></span>
                {{#if i.item.date}}
                  <FormattedDate
                    @date={{i.item.date}}
                    class="shrink-0 text-xs opacity-60"
                  />
                {{/if}}
              </div>
              {{#each i.item.hits as |hit|}}
                <p class="mt-1 line-clamp-2 text-sm opacity-80">
                  <span class="text-xs font-semibold uppercase opacity-60">{{t
                      (concat "search." hit.field)
                    }}</span>
                  <Marked @parts={{hit.parts}} />
                </p>
              {{/each}}
            </div>
          </i.Item>
        </:item>
        <:prompt>{{t "search.prompt"}}</:prompt>
        <:empty>{{t "search.empty"}}</:empty>
      </c.List>
    </CommandDialog>
  </template>
}
