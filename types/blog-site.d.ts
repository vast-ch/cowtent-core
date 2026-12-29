// The blog's site.yaml, read at build time (lib/site.mjs, lib/vite-plugin-blog.mjs)
declare module 'virtual:blog-site' {
  const site: {
    title: string;
    shortTitle: string;
    description: string;
    owner: string;
    host: string;
    base: string;
    email: string;
    colour: string;
    about?: string;
    navigation: { label: string; route: string; id?: string }[];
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

// The site's home, a page: the blog's pages/index/index.md, else core's
// (lib/content.mjs, lib/vite-plugin-blog.mjs): its HTML, and ?meta its
// title and width like any page's
declare module 'virtual:blog-home' {
  const html: string;
  export default html;
}
declare module 'virtual:blog-home?meta' {
  const page: { id: string; title: string; width?: string };
  export default page;
}

// The limits of the sidebar's filters of the facts, a group's each
// (lib/fact-limits.mjs): { distance: [10, 20, 50, 100], ... }
declare module 'virtual:blog-limits' {
  const limits: Record<string, number[]>;
  export default limits;
}

// The blog's cover.jpg, the sidebar photo
declare module 'virtual:blog-cover' {
  import type { ImageData } from '@responsive-image/core';

  const image: ImageData;
  export default image;
}
