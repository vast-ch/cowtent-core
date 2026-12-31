import { byFolder, byPage } from './by-folder.ts';

import type { ComponentLike } from '@glint/template';

/**
 * A post's or page's story: the component the build makes of its Markdown
 * (lib/template.mjs), a chunk of its own, loaded when it's opened.
 * Undefined for a draft in a build (lib/vite-plugin-blog.mjs).
 */
type Loader = () => Promise<ComponentLike | undefined>;

const BODIES = {
  posts: byFolder(
    import.meta.glob<ComponentLike | undefined>('@content/posts/*/*/index.md', {
      import: 'default',
    }),
  ),
  pages: byPage<Loader>(
    import.meta.glob<ComponentLike | undefined>('@content/posts/*/index.md', {
      import: 'default',
    }),
  ),
};

export function bodyOf(collection: keyof typeof BODIES, id: string) {
  return BODIES[collection].get(id)?.();
}
