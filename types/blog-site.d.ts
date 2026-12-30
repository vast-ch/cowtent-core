// The blog's site/index.yaml, read at build time (lib/site.mjs, lib/vite-plugin-blog.mjs)
declare module 'virtual:blog-site' {
  /** An entry of the menu: a link to a page, or a heading over items */
  export type MenuItem =
    | { label: string; route: string; id: string; items?: undefined }
    | { label: string; items: MenuItem[]; route?: undefined; id?: undefined };

  const site: {
    title: string;
    shortTitle: string;
    description: string;
    owner: string;
    host: string;
    base: string;
    email: string;
    colour: string;
    navigation: MenuItem[];
    language: string;
    theme: string;
    themes: string[];
    themeSwitcher: boolean;
    // show-source: true, "Show the source" on posts
    showSource: boolean;
    /** The colour scale of tables, two or more, lowest first; [] the default */
    scaleColours: string[];
  };
  export default site;

  // The core's languages/<language>.yaml, with the blog's own on top
  // (lib/language.mjs), flattened: post.facts.heading
  export const language: { locale: string; messages: Record<string, string> };
}

// The limits of the sidebar's filters of the facts, a group's each
// (lib/fact-limits.mjs): { distance: [10, 20, 50, 100], ... }
declare module 'virtual:blog-limits' {
  const limits: Record<string, number[]>;
  export default limits;
}

// The sidebar photo, site/cover - <alt text>.jpg; undefined without one
declare module 'virtual:blog-cover' {
  import type { ImageData } from '@responsive-image/core';

  const image: ImageData | undefined;
  export default image;
}

// What the search looks through, every listed post's, the newest first
// (lib/search.mjs): loaded when the search opens
declare module 'virtual:blog-search' {
  const posts: {
    id: string;
    title: string;
    date?: string;
    excerpt: string;
    /** Its tags' names */
    tags: string;
    /** Its facts' words: location, country, the points' names... */
    facts: string;
    /** Its story as plain text */
    story: string;
  }[];
  export default posts;
}
