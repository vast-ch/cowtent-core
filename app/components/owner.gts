import site from 'virtual:blog-site';

import type { TOC } from '@ember/component/template-only';

/**
 * The owner's name, as text: the menu (menu: in site/index.yaml) has the
 * links
 */
export const Owner: TOC<{ Element: HTMLElement }> = <template>
  <span class="font-semibold text-stone-900" data-test-owner ...attributes>
    {{site.owner}}
  </span>
</template>;
