import { hash } from '@ember/helper';
import { LinkTo } from '@ember/routing';

import { t } from 'ember-intl';
import { Chip } from 'frontile';

import { tagChip, tagKey, tagValue } from '../content/tag-cloud.ts';
import { sectionModels, sectionRoute } from '../content/sections.ts';
import { pickOne } from '../content/table-filter.ts';

import type { TOC } from '@ember/component/template-only';
import type { Post } from '../content/schemas.ts';

/**
 * A post's tags, as chips in their colours: each a link to its folder's
 * first list filtered by it (every list's Filter has the tags)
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
              @class="relative px-2 {{tagChip
                tag
              }} has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-primary"
            >{{#let (t (tagKey tag) value=(tagValue tag)) as |name|}}<LinkTo
                  @route={{sectionRoute @post.section}}
                  @models={{sectionModels @post.section}}
                  @query={{hash filter=(pickOne "tags" name)}}
                  class="after:absolute after:inset-0 focus-visible:outline-none"
                  data-test-post-tag={{tag}}
                >{{name}}</LinkTo>{{/let}}</Chip>
          </li>
        {{/each}}
      </ul>
    {{/if}}
  {{/let}}
</template>;
