import { LinkTo } from '@ember/routing';

import { DraftRibbon } from '../../components/draft-ribbon.gts';
import { FormattedDate } from '../../components/formatted-date.gts';
import { PostCover } from '../../components/post-cover.gts';
import { PostTags } from '../../components/post-tags.gts';

import type { TOC } from '@ember/component/template-only';
import type { Post } from '../../content/schemas.ts';
import { postOn } from '../../content/links.ts';

const SIZES = '(min-width: 1024px) 24rem, (min-width: 640px) 40vw, 100vw';

/**
 * One post a row: its cover on the left, always as wide, at least 4:3 (room
 * for three lines of excerpt and the tags) and as high as the card, filled
 * (cropped to fit), then the date, the title, the excerpt and at the bottom
 * its tags and filters. On a phone the cover is on top.
 */
export const PostList: TOC<{
  Args: { posts: Post[]; link?: string; view?: string };
}> = <template>
  <div class="flex flex-col gap-8">
    {{#each @posts as |post|}}
      <article
        class="relative flex flex-col overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200 transition hover:shadow-md sm:flex-row"
        data-test-post={{post.id}}
      >
        <DraftRibbon @post={{post}} />
        <PostCover
          @post={{post}}
          @link={{@link}}
          @view={{@view}}
          @sizes={{SIZES}}
          @imageClass="aspect-video sm:absolute sm:inset-0 sm:aspect-auto sm:h-full!"
          class="relative sm:aspect-[4/3] sm:w-2/5 sm:shrink-0"
        >
          <:else>
            <div class="h-2 w-full bg-colour-1-600 sm:h-auto sm:w-2"></div>
          </:else>
        </PostCover>
        <div class="flex flex-1 flex-col p-6">
          <FormattedDate
            @date={{post.date}}
            class="text-xs font-medium tracking-wide text-stone-500 uppercase"
          />
          <h2 class="mt-2 font-display text-2xl font-semibold text-stone-900">
            <LinkTo
              @route="detail"
              @models={{postOn @link post.id}}
              class="hover:text-colour-1-700"
            >{{post.title}}</LinkTo>
          </h2>
          <div class="flex-1">
            <p class="mt-3 line-clamp-3 text-stone-600">{{post.excerpt}}</p>
          </div>
          <PostTags @post={{post}} class="mt-5" />
        </div>
      </article>
    {{/each}}
  </div>
</template>;
