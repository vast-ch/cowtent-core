import { byFolder } from './by-folder.ts';

import type { ImageData } from '@responsive-image/core';

export interface Cover {
  photo: ImageData;
  /** From the file's name: `cover - <alt>.jpg` */
  alt: string;
}

/**
 * The cover photos, resized by @responsive-image/vite-plugin: a post's in
 * each view with a cover: (lib/views.mjs), a page's next to its index.md
 * (lib/cover.mjs). They stay out of the store: an image is a set of URLs
 * plus functions, not data to cache.
 */
const COVERS = {
  posts: byFolder(
    import.meta.glob<Record<string, Cover>>('@content/posts/*/index.md', {
      query: '?meta',
      import: 'covers',
      eager: true,
    }),
  ),
  pages: byFolder(
    import.meta.glob<Cover | undefined>('@content/pages/*/index.md', {
      query: '?meta',
      import: 'cover',
      eager: true,
    }),
  ),
};

/** A post's cover in a view */
export const postCover = (id: string, view?: string) =>
  view === undefined ? undefined : COVERS.posts.get(id)?.[view];

export const pageCover = (id: string) => COVERS.pages.get(id);
