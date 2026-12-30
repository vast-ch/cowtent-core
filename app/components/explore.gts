import { array } from '@ember/helper';
import { on } from '@ember/modifier';
import { LinkTo } from '@ember/routing';

import { t } from 'ember-intl';

import site from 'virtual:blog-site';

import type { TOC } from '@ember/component/template-only';
import type { MenuItem } from 'virtual:blog-site';

// From the site's base: /rss.xml, or /blog/rss.xml
const RSS = `${import.meta.env.BASE_URL}rss.xml`;

const noop = () => {};
// A page's link has its id; the home's (page: index) none
const isPage = (item: MenuItem) => item.route === 'page';

/**
 * Entries of the menu: a link, or a heading (no link) over its own
 * entries, indented under it. The link of the page shown is underlined
 * (Ember gives it the class active), and its heading coloured.
 */
const MenuItems: TOC<{
  Args: { items: MenuItem[]; onNavigate?: () => void };
}> = <template>
  {{#each @items as |item|}}
    {{#if item.items}}
      <li class="flex flex-col gap-3" data-menu-group>
        <span class="flex items-center gap-2 text-stone-500">
          <span class="text-colour-1-600" aria-hidden="true">↓</span>
          <span
            data-menu-heading
            class="in-[[data-menu-group]:has(.active)]:text-colour-1-700"
          >{{item.label}}</span>
        </span>
        <ul role="list" class="flex flex-col gap-3 pl-6">
          <MenuItems @items={{item.items}} @onNavigate={{@onNavigate}} />
        </ul>
      </li>
    {{else}}
      <li class="flex items-center gap-2">
        <span class="text-colour-1-600" aria-hidden="true">→</span>
        <LinkTo
          @route={{item.route}}
          @models={{if (isPage item) (array item.id) (array)}}
          class="hover:text-colour-1-700 [&.active]:text-colour-1-700 [&.active]:underline [&.active]:decoration-2 [&.active]:underline-offset-4"
          {{on "click" (if @onNavigate @onNavigate noop)}}
        >{{item.label}}</LinkTo>
      </li>
    {{/if}}
  {{/each}}
</template>;

/**
 * The links of the sidebar, also in the mobile menu, which closes itself
 * with @onNavigate when one is followed.
 */
export const Explore: TOC<{
  Element: HTMLElement;
  Args: { onNavigate?: () => void };
}> = <template>
  <section data-test-explore ...attributes>
    <h2 class="font-display text-xl font-semibold text-stone-900">{{t
        "sidebar.explore"
      }}</h2>
    <ul
      role="list"
      class="mt-4 flex flex-col gap-3 text-base/7 font-semibold text-slate-900"
    >
      <MenuItems @items={{site.navigation}} @onNavigate={{@onNavigate}} />
      <li class="flex items-center gap-2">
        <span class="text-colour-1-600" aria-hidden="true">→</span>
        <a href={{RSS}} class="hover:text-colour-1-700">{{t
            "sidebar.rss-feed"
          }}</a>
      </li>
    </ul>
  </section>
</template>;
