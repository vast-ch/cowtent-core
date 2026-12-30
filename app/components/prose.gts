import type { TOC } from '@ember/component/template-only';
import type { ComponentLike } from '@glint/template';

/**
 * A post's or page's story, the component the build made of its Markdown
 * (lib/template.mjs): its view blocks ViewBlocks, its links to posts and
 * pages LinkTos. Styled by @tailwindcss/typography with the blog's fonts
 * and colour.
 */
export const Prose: TOC<{
  Element: HTMLDivElement;
  Args: { body: ComponentLike };
}> = <template>
  <div
    class="prose prose-lg max-w-none prose-stone prose-headings:scroll-mt-8 prose-headings:font-display prose-headings:font-semibold prose-a:text-colour-1-700 prose-a:decoration-colour-1-300 prose-a:underline-offset-4 hover:prose-a:decoration-colour-1-700 prose-table:text-base prose-img:rounded-2xl"
    ...attributes
  >
    <@body />
  </div>
</template>;
