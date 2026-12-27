import { stars } from '../../lib/rating.mjs';

import type { TOC } from '@ember/component/template-only';

/**
 * A rating, 1 to 5, as stars in the theme's colour-1: ★★★★☆. The same in
 * the fact box (app/components/facts.gts) and in a table of posts
 * (app/components/smart-table.gts); the build writes them as plain text,
 * for the feed and a reader without scripts (lib/rating.mjs).
 */
export const Stars: TOC<{ Args: { rating: number } }> = <template>
  <span
    class="whitespace-nowrap text-colour-1-700"
    data-test-stars={{@rating}}
  >{{stars @rating}}</span>
</template>;
