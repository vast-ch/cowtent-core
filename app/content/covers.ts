import { byFolder, byPage } from './by-folder.ts';

import type { ImageData } from '@responsive-image/core';

export interface Cover {
  photo: ImageData;
  /** From the file's name: `cover - <alt>.jpg` */
  alt: string;
}

/**
 * The cover photos, resized by @responsive-image/vite-plugin: a post's by
 * its folder's view's cover: (lib/views.mjs), a page's next to its index.md
 * (lib/cover.mjs). They stay out of the store: an image is a set of URLs
 * plus functions, not data to cache.
 */
const COVERS = {
  posts: byFolder(
    import.meta.glob<Cover | undefined>('@content/posts/*/*/index.md', {
      query: '?meta',
      import: 'cover',
      eager: true,
    }),
  ),
  pages: byPage(
    import.meta.glob<Cover | undefined>('@content/posts/*/index.md', {
      query: '?meta',
      import: 'cover',
      eager: true,
    }),
  ),
};

export const postCover = (id: string) => COVERS.posts.get(id);

export const pageCover = (id: string) => COVERS.pages.get(id);
