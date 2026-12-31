# CLAUDE.md

The platform of an outdoor blog (proof of concept), extracted from
adventuring-misa. A blog is a separate repo (`../cowtent-starter`) with
`site/`, `languages/` and `posts/` that depends on this package and
runs `cowtent build` (`bin/cowtent.mjs`).

**No compatibility layers, ever.** When a shape changes (a file, a key, an
address, a view), change it everywhere and that's it: no code that still
reads the old shape, no conversion, no fallback, no "moved to" error, no
redirect, no shim in the tests either. A blog in an old shape may fail.
Assume the data is in the current shape and keep the code simple.

**Simple, or not at all.** The least code that does the job. No code
for a case that brings little or nothing: a fallback for a browser
without WebGL, a link standing in until a map loads, a second way to
write the same thing. When a feature needs a lot of code for little,
say so and propose dropping it, rather than building it.

**Ember's own way, no rendering and swapping.** What a page shows is
templates and components, their data passed in as arguments; the build
makes components (`lib/template.mjs`), not HTML for the app to patch. Not
wanted, anywhere:

- HTML strings rendered with `htmlSafe` and then searched
  (`querySelector`) for things to latch onto;
- data read back from the page: `data-*` attributes or JSON written into
  the HTML to be parsed again;
- prerendered markup hidden or replaced, a component mounted beside it,
  `{{in-element}}` into HTML Ember didn't render;
- code that replaces, moves or removes the children of an element Glimmer
  rendered (`replaceChildren`, `innerHTML` on it);
- DOM built by hand: `document.createElement`, `innerHTML`. Markup is a
  template, SVG too (a component draws SVG as well as HTML), icons
  components.

Fine: a modifier on a component's own element that hands it to a library
that isn't Ember (MapLibre, Chart.js), its data as the modifier's
arguments, and measuring the layout. Where there's no reasonable, easy
way to do something Ember's way, don't add it quietly: tell the user it
is unwanted code pollution, what it is and why, and let the user decide.

Every link inside the blog is a `LinkTo`, in a story (`lib/template.mjs`)
and in a value of a table or a fact (`Inline`, its parts from
`lib/links.mjs`); only links to other sites and to files are `<a>`.

Known, to take out, in this order:

1. The map's own buttons, built by hand (`control`, `button` and the layer
   switches in `app/content/route-map.ts`): the enlarge button and the
   checkboxes, as buttons and checkboxes of `app/components/route.gts`'s
   template over the map, their state tracked.
2. The pins on the map (`photoPin`, `walkerPin` in `route-map.ts`):
   MapLibre places a marker's element, so the pin could be a component
   rendered into its marker's element. To decide.

Fine as they are: `route-colours.ts`'s canvas that's never on the page
(it only turns a theme colour into RGB for MapLibre).

Maybe later: `routeMap`'s `moveTo` moves the map's element between the
page and the lightbox, from one element Glimmer rendered into another,
to keep one MapLibre map and its state; two maps sharing the state
would do without it.

- `bin/cowtent.mjs` runs Vite in this package's folder (Babel, Embroider and Vite
  read their config from the working folder) and passes the blog's folder as
  `BLOG_CONTENT`, the output as `BLOG_OUT`.
- `vite.config.mjs`: `@content` is the blog's folder (the fixtures in
  `EMBER_ENV=test`), `lib/site.mjs` reads its `site/` (`lib/yaml.mjs`).
- `lib/vite-plugin-blog.mjs`: Markdown modules, `virtual:blog-site` (settings
  and translations with the blog's tag names), `virtual:blog-cover`,
  `virtual:blog-limits` (the sidebar's filter ranges, the sidebar's
  filters commented out for now), rss.xml, robots.txt,
  favicon.svg. What doesn't change while a reader uses the page (the
  filters' ranges, a table's too) is worked out at build time, not in the
  browser.
- `virtual:blog-search` (`lib/search.mjs`): every listed post's title,
  excerpt, tag names, facts and story as plain text, imported by the
  search (`app/components/search.gts`, Frontile's CommandDialog) the
  first time it opens, indexed by MiniSearch then (typos, word starts,
  ranking; `app/content/search.ts` marks the words it matched); a result
  opens `/<folder>/<id>`.
- A post's or page's story is a component: the plugin writes its
  `index.md.gjs` (`renderTemplate` in `lib/markdown.mjs`, `lib/template.mjs`),
  a template Embroider compiles like any other. HTML stays HTML; a
  Markdown table marked `sort`/`filter` is `<ViewBlock>` with its data
  from the build; a link to a post or page is `<LinkTo>`. The prerender renders those components and
  the browser takes them over (rehydration): nothing is found in the page
  and swapped. Another component in the text is one more line in
  `lib/template.mjs`.
- `lib/host.mjs`: after prerendering, the CSP as a `<meta>` in every page
  (hashes of its inline scripts) and `dist/_headers`, so a blog's host
  config is only `pnpm build` and `dist`.
- Every theme has seven colours, `colour-1` … `colour-7`, each in
  Tailwind's shades 50 … 950 (`bg-colour-3-200`), in
  `app/themes/<theme>/colours.css`: alps's an `@theme` (the classes),
  the others' plain variables under their layout's `data-theme`. No blog
  colour: colour-1 is links, buttons and highlights. Use them, never a
  fixed colour, for the theme's colours; all seven tell things apart (a
  route per day). Night's run the other way (50 the darkest).
  A blog can put its own over them, `colours:` in site/index.yaml (a list of
  up to seven, the first colour-1): `lib/colours.mjs` makes their shades,
  served as `virtual:blog-colours.css`, bundled
  after `app.css` (`app/app.ts`).
- The folders of `posts/` are the site (`foldersOf` in `lib/content.mjs`,
  `readSections` in `lib/views.mjs`): a menu entry each, by the number
  their name starts with, `01 - Adventures` at `/adventures`
  (`lib/section-name.mjs`, shared with the app); a folder with its own
  `index.md` a page. The home is the first, or `home:` of site/index.yaml.
  Routes: `section` (`/<folder>`, its first list or its page) and `item`
  (`/<folder>/<name>`, another list or a post); `app/content/sections.ts`
  makes a post's or a list's route and models. A folder's view is its
  `view.yaml` over its parent folder's, up to `posts/`, over core's
  `posts/view.yaml` (`viewOf`), a post's own folder's too (`postViewOf`):
  `post:` (a post's page) and
  `lists:` (each a menu link, its data the module
  `virtual:blog-list/<folder>/<name>`, `viewDataOf`). The menu is
  `menuOf`.
- A post's cover, gallery and routes are its view's `post:` `cover:`,
  `gallery:` and `map:`, each a set of `site/files.yaml` by name
  (`readFileSets`, `lib/route.mjs`): core's view takes its `gallery/` folder (the cover
  the photo named `cover - <alt>` in it, unnumbered photos placed by
  their capture time, `galleryOrder` in `lib/gallery.mjs`) and its
  `routes/` folder,
  `routes/01 - Up the ridge.gpx` numbered and named like the gallery's
  photos: one map, one profile end to end, route N in `colour-(N+1)`
  (`app/content/route-colours.ts`, the classes of all seven in
  `app/content/theme-colours.ts`), colour-1 the accent. A photo belongs
  to a route by its time (GPS time, or the camera's set right by the
  gallery's others) against the GPX's, else by place; at that time it
  stands on the profile.
- A post's map and its lightboxes (`app/components/lightbox.gts`, on
  Frontile's Overlay) show what the post's query params say
  (`app/services/post-view.ts`); the maps only show state and report
  what's done to them by hand (`app/content/route-map.ts`, MapLibre, loaded
  when the map is about to be seen). Tilted is 3D, on the AWS terrain tiles. Map and terrain are
  winds.mobi's: tile.osm.ch, worldwide
  (`app/content/route-map-3d.ts`). The altitude profile along the map's
  bottom is `app/components/route-profile.gts`, an SVG template; its
  numbers and the walk's state are `app/content/route-profile.ts`.
  Tilted is MapLibre's own terrain button. Write maps the MapLibre way: layers of
  the style for the track and points, markers only for HTML like photos.
- Style with Tailwind classes on the elements, in templates and in the
  TS that builds the map and the profile (`el(tag, classes)`), states
  through `group-[.is-at]/name:` and the like. `app/styles/app.css` is only
  the theme, prose (Markdown we don't write markup for), keyframes and
  `@utility`s, and other libraries' elements (MapLibre's). No `@apply`
  blocks for our own elements; a class name like `route-play` stays as a
  hook for the tests.
- Every word is in `languages/<code>.yaml`, core's and the blog's over
  them; tag names under `tags:`.
- `pnpm test` (QUnit, fixtures), `pnpm build && pnpm test:output`, `pnpm lint`.
- Test locally, not in prod: every push runs CI here, and a blog's push
  builds it on GitHub Pages or Netlify. Check a change in a blog with a
  production build against this folder (in the blog,
  `node <this folder>/bin/cowtent.mjs build`), its `dist` served locally
  (`python3 -m http.server`) and looked at in a browser (Playwright). Push
  only to release, everything pending at once: core, then the blogs.

- The design ("Basecamp": header band, ridge, card grid, right column) is our own, written from a spec. Never copy markup or classes from Tailwind Plus, Tailwind UI or any other paid template: the whole repo is MIT.
- Fonts: Fraunces (`font-display`, headings) and Inter (`font-sans`), self-hosted via @fontsource-variable (OFL).

Never use an em dash or en dash: write a plain minus `-` instead.
