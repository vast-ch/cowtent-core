import { t } from 'ember-intl';
import { Chip } from 'frontile';

import { tagChip, tagKey, tagValue } from '../content/tag-cloud.ts';

import type { TOC } from '@ember/component/template-only';
import type { Post } from '../content/schemas.ts';

/**
 * A post's tags, as chips in their colours: the adventures page filters
 * by them (tables/adventures.yaml)
 */
export const PostTags: TOC<{
  Element: HTMLUListElement;
  Args: { post: Post };
}> = <template>
  {{#let @post.tags as |tags|}}
    {{#if tags.length}}
      <ul class="flex flex-wrap gap-2" ...attributes>
        {{#each tags as |tag|}}
          <li>
            <Chip
              @variant="soft"
              @color="primary"
              @size="sm"
              @class="px-2 {{tagChip tag}}"
              data-test-post-tag={{tag}}
            >{{t (tagKey tag) value=(tagValue tag)}}</Chip>
          </li>
        {{/each}}
      </ul>
    {{/if}}
  {{/let}}
</template>;
