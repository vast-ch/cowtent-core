# cowtent-core

**cowtent** = cow + tent = content, the platform of an outdoor blog. Markdown posts with photos, a gallery,
flat front matter shown as facts (distance, ascent, time), checklists, tables that sort and filter, views of posts (lists, tables, graphs and pages, each with its filter), a post's Markdown next to it, a post's routes on OpenStreetMap, in 3D too, with their points and photos, tags and filters, themes, an RSS feed (each post its title, excerpt, photo and link),
prerendered to a static site. Ember 7 (compatless) on Vite, WarpDrive,
Tailwind CSS 4.

A blog is a separate repository with only the writing in it (see
`cowtent-starter`): it depends on this package and builds with it.

All of it, code and design, is MIT (LICENSE). The fonts, Inter, Fraunces,
Outfit, Figtree, Rokkitt and Bitter, are under the SIL Open Font License
and installed from npm. The photos of the dummy blog of the tests are from
Lorem Picsum, under the Unsplash License (tests/fixtures/PHOTOS.md).

What's new: [CHANGELOG.md](CHANGELOG.md).

## Screenshots

The home page (Adventures) of the dummy blog of the tests
(`tests/fixtures/content/`) in each theme.

### alps

![The home page in alps](docs/screenshots/theme-alps.png)

### basecamp

![The home page in basecamp](docs/screenshots/theme-basecamp.png)

### night

![The home page in night](docs/screenshots/theme-night.png)

## A blog's folder

```
site/index.yaml         title, owner, language, theme, colours:
                        the ones it changes of core's site/index.yaml
site/menu.yaml          the links under Explore (see below)
site/data.yaml          optional, the fields of the front matter it adds or
                        changes of core's (see below)
site/cover - <alt>.jpg  optional, the sidebar photo, the rest the alt text
site/favicon.svg        optional, the icon of the site and the app
languages/<code>.yaml   tag names, and any of the core's words reworded
posts/<slug>/index.md   a post, at /post/<slug>, its photos next to it
posts/<slug>/gallery/   its gallery: "01 - The view.jpg", the name the caption;
                        its cover in it: "cover - The ridge at dawn.jpg"
posts/<slug>/routes/    its routes on the map above the gallery: "01 - Up the ridge.gpx"
pages/<slug>/index.md   a page at /page/<slug>; pages/index/index.md the
                        home (/); optional for core's (see below)
views/lists/<name>.yaml optional, a list of posts of its own, or in place
                        of core's (views/lists/races-all.yaml, see below)
views/posts/<name>.yaml optional, a post's page of its own, or in place of
                        core's (views/posts/index.yaml, see below)
public/                 optional, copied as is
```

**Core's views and pages are every blog's:** the list views `index`,
`races-all` and `races-statistics`, the post view `index`, and the pages
`index` (the home), `races-all` and `races-statistics` (see below). A blog's own file of the same name takes the place of
core's; without it, core's is there. The starter has a copy of each, to
look at and change.

### YAML files

Every YAML file is read the same way (`lib/yaml.mjs`): the thing called
`<name>` is `<name>.yaml` or `<name>/index.yaml`, and each
`<name>/<key>.yaml` next to it is its key `<key>:`, by the same rule.
So `site/menu.yaml` is `menu:` of `site/index.yaml`, `site/data.yaml`
its `data:`; a view can be `views/hikes/index.yaml` with
`views/hikes/columns.yaml`, a language `languages/en/index.yaml` with
`languages/en/tags.yaml`. A long list or map gets a file of its own.

Core's `site/` has every setting; a blog's own `site/` changes the ones
it names, and its `data:` adds fields or takes the place of core's of
the same name.

**The menu** under Explore is `site/menu.yaml`: each entry a `label:`
and the `page:` it opens (`index` the home), or a `label:` over
`items:`, entries of its own, which is a heading and no link:

```yaml
- label: Adventures
  page: index
- label: Races
  items:
    - label: Year by year
      page: races-all
    - label: Stats
      page: races-statistics
```

A blog's `package.json`:

```json
{
  "scripts": {
    "build": "pnpm update cowtent-core && cowtent build",
    "start": "cowtent start"
  },
  "dependencies": {
    "cowtent-core": "github:vast-ch/cowtent-core"
  },
  "packageManager": "pnpm@10.34.9"
}
```

- `cowtent start` - dev server on http://localhost:4200
- `cowtent build` - the site in `dist/`, every page prerendered, plus
  `404.html`; then it checks every post and page made it in, with its
  photos, links and feed (`tests/output/site.test.mjs`), and fails if not

## Photos

Every photo (a post's cover, its gallery, the ones in its text, the
blog's sidebar photo) is made in three widths, 480, 960 and 1440 px, as
AVIF only, at quality 50 (`vite.config.mjs`, `app/content/photo.ts`).
The browser picks the width it needs. AVIF is what every browser of the
last years shows; one that doesn't simply shows no photo. Link previews
and the feed use the 960 px one.

- A blog's own photos can be any size and JPG, PNG, WebP or AVIF: the
  build makes the widths from them. Adventuring Míša's 275 photos are
  47 MB built (WebP made them 92 MB, a JPEG of every width too 231 MB).
- Storing the photos as AVIF too keeps a blog's repo small:
  Adventuring Míša's went from 170 MB to 84 MB, each photo still
  covering 1600×1200 and keeping its GPS and capture time (for the pins
  on the route map and the gallery's order).
- AVIF is slow to make, so it's made at effort 2 (sharp's default is 4):
  5 times faster, the files only 4% bigger. The photos made are kept
  between builds in the blog's `node_modules/.cache/cowtent`, which
  Netlify keeps too: Adventuring Míša's 570 photos build in 96 s from
  nothing and 33 s after that, on a laptop. At effort 4 they didn't make
  Netlify's 18 minutes.
- `cowtent optimise` (`pnpm optimise` in a blog) makes a blog's photos
  that: AVIF, covering 1600×1200, only GPS and capture time kept, the
  Markdown linking them following (`lib/optimise.mjs`). The originals
  go to the Trash (a Mac's, a Linux desktop's), so they can be put back;
  without one they're deleted. Its GPX files
  too: each track at most 1500 points, the ones that keep its shape, with
  their elevation and time (the time puts photos without GPS on the
  route), heart rate and the other extras gone. A watch's GPX goes from
  a few MB to about 100 KB. What wouldn't get smaller stays as it is, so
  it can run again and again. Give it files or folders to do only those;
  `--staged` does what git is about to commit and stages the result in
  its place (the starter's pre-commit hook). An iPhone's HEIC it reads on
  a Mac, with the Mac's own `sips`; elsewhere it says to export it as
  JPEG.
- JPEG XL is explored and left for later: the image library under
  @responsive-image/vite-plugin (sharp) can't read or write it yet.

## A post's front matter

Flat: every key at the top, the post's own and its data side by side.

```yaml
title: E51 # the post's own: title, excerpt, date,
excerpt: My first ultra in the Alps. # tags, published, listed, width
date: 2023-07-15
tags: [race, trail-running]
location: Grindelwald # its data: any key, any value
country: Switzerland
rating: 5
distance: 53
ascent: 2783
duration: "9:09:32"
references:
  Strava: https://www.strava.com/activities/9456266356
type: Trail
position: 289
```

- The post's own seven keys are what core runs on: the title, the
  `excerpt` (a sentence or two of plain text: the first paragraph of
  its page, a lead, larger than the story; its card's, its description
  when shared and the feed's), the date (the order of posts, the feed), the tags,
  `published: false` a draft, `listed: false` off the home, the feed and
  the filters, `width`, `view` the post view of its page (below).
- Everything else is data. `site/data.yaml` (below) says how a key
  looks; nothing says which keys there may be. A key it doesn't know is
  shown like its value, so a misspelt one is a row of its own, not a
  mistake.
- **The fact box** before the story is its post view's (`lib/facts.mjs`):
  core's `views/posts/index.yaml` has no `facts:`, so it shows the date
  first, then every key but the post's own and `points:`, in the order
  written, then each field worked out
  from them (`compute:`, like gradient, pace and percentile; not `year`,
  from the date, or `count()`) that the post has what for, then its
  links. A key looks like
  its field says (its words, type, unit, decimals; a text or stars field
  the home's view has in its `filter:` links to the home filtered by
  it), or like its value without one: text, Markdown links too; a number
  with its decimals; `h:mm` or `h:mm:ss` a duration; a date; a URL a
  link; a list; a map of links (`label: URL`). `points:`, the places on
  the way (`name`, `altitude`, `link`, `latitude`, `longitude`), is no
  row: a pin each on the route's map. Its label is the field's words, else the
  key: `category-position` reads Cat. position, `Parking` as it is. A
  post view's `facts: [location, distance, …]` are its rows in that
  order, computed fields too.
- The home's Filter is its view's `filter:` (core's `index`: tags,
  country, region, grade, fun, rating, distance, ascent, gradient,
  time). The ranges of `rating`, `distance`, `ascent` and `duration` for
  the sidebar's filters are worked out at build time
  (`lib/fact-limits.mjs`); the sidebar's filters are switched off for
  now.

## Pages and views of posts

Every post has one page, `/post/<post id>`, wherever it's opened from: a
list's card or title, a Markdown link (`../2021-06-07-an-teallach/index.md`),
a search result, the feed. Pages show many posts with views. A view is a
file in one of two folders:

1. **A list view**, `views/lists/<name>.yaml`: one way of showing many
   posts. Which posts are its rows (`where:`), which of their fields it
   shows (`columns:`) and filters by (`filter:`), and how it draws them:
   a table (`as: table`), bar charts (`as: graph`) or the theme's list
   of posts (`as: list`). A title opens its post. Core's:

   | view               | as    | what                              |
   | ------------------ | ----- | --------------------------------- |
   | `index`            | list  | every listed post, newest first   |
   | `races-all`        | table | the races, a tab a year           |
   | `races-statistics` | graph | races, distance and ascent a year |

2. **A post view**, `views/posts/<name>.yaml`: a post's page. Its map
   (`map:`), gallery (`gallery:`), cover (`cover:`, on its card and in
   the feed too) and facts (`facts:`). Every post's page is core's
   `views/posts/index.yaml`, every key its facts; a post with
   `view: <name>` in its front matter is drawn by
   `views/posts/<name>.yaml` instead.

**A page**, `pages/<id>/index.md`, shows list views with `view` blocks.
A block without `view:` shows `views/lists/index.yaml`:

````md
```view
view: races-all
```
````

Core's pages:

| page               | address                  | its view blocks    |
| ------------------ | ------------------------ | ------------------ |
| `index`            | `/`                      | `index`            |
| `races-all`        | `/page/races-all`        | `races-all`        |
| `races-statistics` | `/page/races-statistics` | `races-statistics` |

**The home is the page `pages/index/index.md`**, as Ember calls its
home route, titled by `pages.index.title` in the language files. A view
has no width: it fills the room its page gives it.

A race is a post tagged `race`, its keys explained in
`views/lists/races-all.yaml`:

```yaml
title: Matterhorn Ultraks
date: 2025-08-22
tags: [race]
location: Zermatt
distance: 27.1
ascent: 3011
duration: "6:45:49"
type: Sky race
price: CHF 149
winner: "3:25:06"
position: 128
starters: 230
```

A block can change how its view shows on its page: `where`, `sort`,
`columns`, `filter`, `group`, `tabs`, `tab`, `per-page`.

### Fields: site/data.yaml

What each key of the front matter is, the same in every view: core's
`site/data.yaml`, a blog's own `data:` (in `site/data.yaml`, see
[YAML files](#yaml-files)) adding fields or taking the place of
core's of the same name, a whole field at a time.

```yaml
distance:
  unit: km
  decimals: 1
  total: sum
  scale: up
time:
  key: duration
  type: duration
gradient:
  compute: ascent / (distance * 10)
  unit: "%"
  decimals: 1
```

- A field is read from the front matter key of its name (`distance`),
  or from where its `key:` says (a list for the first that's there:
  `key: [price, fee]`). Or it's worked out from the others:
  `compute: ascent / (distance * 10)`, with numbers, the other fields,
  `+ - * /`, parentheses and the functions `year()`, `today()`,
  `count()`, `min()`, `max()`, `round()` (`lib/expression.mjs`).
  `count()` is one a row: with `total: sum` it counts the rows, a
  group's in a grouped view (`races`, races a year) and the footer's.
- A field is a number unless its `type:` says otherwise: text, title,
  date, stars, money, duration, pace, url, tags, points or links. One
  with nothing under it (`position:`) is a number. A number shows
  `decimals:` after the point and groups its thousands from 10,000 up,
  then its `unit:`. `total:` (sum, avg, min, max, count) is a table's
  footer and a graph's bars, `scale:` a table's colours. A `type: tags`
  field is a post's tags, and a text field can hold a list
  (`region: [Bern, Fribourg]`).
- A text field takes any value its posts have; a typo is one more value
  in the filter. Its values can be worded in the language files (below).

### Views

- A list view (`views/lists/<name>.yaml`, its name a word) picks its
  posts with `where:` (`where: { tags: race }`, by their fields), any
  post, on the home or not. Without `where:`, every listed post is a row.
- `columns:` is the fields a table shows, in order, or a graph's charts;
  `filter:` the fields of its Filter (below). A list has no columns:
  only its `filter:`.
- A post view (`views/posts/<name>.yaml`) has `facts:`, the rows of the
  fact box (above), and the files of the post's page:
- `map:` is the GPX files on its map, worked out for each post by
  `files()`: a JavaScript regular expression (and
  its flags, like `i`) on the paths of the post's files, its named
  groups each file's: `(?<order>…)` a number that puts them in order,
  `(?<description>…)` its label under the map. Core's
  `views/posts/index.yaml`:

  ```yaml
  map: 'files("^routes/(?:(?<order>\d+) - )?(?<description>.+)\.gpx$")'
  ```

  so a post's map is its `routes/` folder: `routes/route.gpx`, or
  `routes/01 - Up the ridge.gpx`, `routes/02 - The gully.gpx`. Under the
  map, a link to download each: one reads Download the GPX, several each
  by its description.

- `gallery:` is the photos under the map, `files()` the same way,
  `(?<description>…)` the caption. The numbered ones in their order,
  each other one where it was taken among them (by its capture time),
  else last. `cover:` is the post's cover: above the facts on its page,
  its card's photo in a list, the feed's and link previews' photo, the
  first photo `files()` finds, `(?<description>…)` its alt text. Core's
  `views/posts/index.yaml`:

  ```yaml
  gallery: 'files("^gallery/(?:(?<order>\d+) - |cover - )?(?<description>.+)\.(?:avif|jpe?g|png|webp)$", "i")'
  cover: 'files("^gallery/cover(?: - (?<description>.+))?\.(?:avif|jpe?g|png|webp)$", "i")'
  ```

  so a post's gallery is its `gallery/` folder, `gallery/01 - The view.jpg`,
  and its cover the photo in it named `cover`,
  `gallery/cover - The ridge at dawn.jpg`, in the gallery where it was
  taken. A page's cover is next to its index.md,
  `pages/about/cover - Me on a summit.jpg`.

### Filters

- Each field in a view's `filter:` is a row of the Filter: its values,
  each one of a list or of a post's tags. A number filters by up to five
  ranges, `< 20 km` … `> 50 km`, worked out at build time from the
  view's values (`lib/limits.mjs`) and written on its header and cells.
- A choice that would leave no row, with what's picked in the other
  columns, is struck through. Two picks in one column are either; picks
  in different columns are both.
- What's picked is in the page's address, one `filter` query parameter
  by the fields' names (`?filter=country:Scotland;tags:Munro`,
  `app/content/table-filter.ts`), its tab too (`year:2019`, `year:all`),
  to bookmark or send. A post's tags and the words of its facts link to
  the home page with theirs picked.

### Rows, groups, graphs, lists and pages

- A view picks rows (`where: { type: [Trail, Ultra] }`), sorts them
  (`sort: -date`; without it by the date, the oldest first, else by the
  title), or makes a row a value of a field with the others' totals
  (`group: year`; a count only if its columns have one, like `races`).
- `as: graph` draws a grouped view as a bar chart a column instead of a
  table: full width, the groups along the bottom (the years), each bar
  the group's total by the field's `total:` (`sum` adds up, `avg` the
  mean, `min`, `max`, `count`), its unit in brackets in the title
  (`Distance [km]`). The build writes no table, only the charts' data
  (titles, what each says to a screen reader, the bars' numbers).
  `ViewBlock`'s template draws a figure a chart, its title and its
  canvas, prerendered too; in the browser Chart.js draws the bars on the
  canvas (`app/content/table-graph.ts`, loaded only on a page with a
  graph), each chart in the next of the theme's colours (colour-1,
  colour-2...), its grid a faint line of the text's colour.
- `as: list` draws the rows as the theme lists posts (its
  `post-list.gts`), with the view's tabs and filter over them: core's
  `index`, the home, newest first, filtered by tags, rating and ranges
  of distance, altitude gain, gradient and time. The build gives it each
  row's post; the theme's list draws the cards from them, each opening
  its post, in the prerender and in the browser alike.
- `per-page:` shows a list's posts a page at a time, that many a page,
  with Frontile's `Pagination` under them (core's `index`: 12). The
  page is in the address, `?page=2` (none on the first), to bookmark or
  send; a step back in the browser goes to the page before. A pick in
  the Filter or a tab starts from the first page again, and a page past
  the last shows the last. The prerender has the first page. Without
  `per-page:` a list shows every post, and a table always does.
- `tabs:` puts a tab per value of a field above the table, like the
  sheets of a spreadsheet (`tabs: year`, the oldest first; `-year` the
  newest). Its column leaves the table, and the filter and the totals
  are the tab's. `tab:` is the one it opens on: its name (`2025`), `all`
  for every row, or an expression, worked out in the reader's browser,
  so a site built in December opens on the new year in January:
  `year(today())` is this year's. `tabs: null` in a block takes a
  view's away.

### A blog's own view

A blog's own view, its hikes say, is the same:

```yaml
# site/data.yaml: the field hikes have that core's don't
hut:
  type: text
```

```yaml
# views/lists/hikes.yaml, for posts tagged hike
where:
  tags: hike

as: table
sort: -date
tabs: -year
tab: year(today())

columns: [title, date, hut, distance, ascent, gradient]
filter: [hut, distance]
```

- A blog's own `views/lists/<name>.yaml` adds a view, or takes the
  place of core's of the same name.
- Its hikes' own page: `views/posts/hike.yaml`, a copy of core's
  `views/posts/index.yaml` with `facts: [hut, distance, ascent]`, and
  `view: hike` in each hike's front matter.

### Words, colours and checks

- A field's words are in the language files, not in a view:
  `data.<field>` its heading, a filter's and a fact's label,
  `values.<field>.<value>` a text field's value (`type: Ultra` as
  Ultralauf), and one view's own under `views.lists.<view>.data` and
  `views.lists.<view>.values` (a post view's `views.posts.<view>`), over
  every view's. Core's are in
  `languages/en.yaml` and `de.yaml`; a blog's own
  `languages/<language>.yaml` rewords them (`data.ascent: Höhenmeter`)
  and has its own fields'. A field without words is headed by its name.
- A filter's values are in the column's order, by the cells' values:
  ★☆☆☆☆ to ★★★★★, numbers by number, dates by date, text by text.
- Numbers and dates align right, text left; `scale: up` colours a number
  column from green at its lowest value of every post to red at its
  highest (`down` the other way round). `scale-colours:` in site/index.yaml
  puts two or more colours in their place, the lowest's first, spread
  evenly.
- Every value is checked at build time against its field, in every view
  its post is a row of, and a mistake says which post and key:
  `position must be a plain number, got "third"`.
- The table's data is made at build time (`lib/views.mjs`): the
  prerender draws it, and in the browser it's the table that sorts and
  filters (`app/components/smart-table.gts`), its footer the totals of the
  rows the filter leaves.
- A post with `listed: false` has its page and is in the views that pick
  it, but not in the lists (`as: list`), the feed or the filters: a race
  not run yet, say.

## Search

Every theme has a Search button (on a phone, a magnifying glass in the
bar at the top), and Cmd+K (Ctrl+K) or `/` opens it on any page. It
looks through every listed post: its title, excerpt, tags by their
names, facts (a point's name too) and story, as plain text. A post has
every word typed, or one starting with it, or one with a typo (a letter
wrong for every five, from four letters up): `lomnd` finds Lomond, `lom`
too, and `grutschalp` Grütschalp. Each result is a post's title and
date, with a bit of where its words were found, marked; a word in the
title counts the most. A result opens the post's page, `/post/<id>`.

The build writes what it looks through (`lib/search.mjs`,
`virtual:blog-search`), loaded the first time the search opens, and
[MiniSearch](https://lucaong.github.io/minisearch/) indexes it in the
browser then, ranks the posts and says which of their words matched
(`app/content/search.ts`), the words marked; the box is Frontile's
`CommandDialog` (`app/components/search.gts`).

## Page width

A post or page is `md` wide, a line easy to read. `width:` in its front
matter changes that, on Frontile's scale of sizes, narrow to wide: `xs`,
`sm`, `md`, `lg`, `xl`, then `full` for all the room the theme leaves
beside its sidebar (`lib/width.mjs`). Core's races-all and races-statistics pages are `full`.

## Where it runs

A blog can live at the root of its host or under a path, like
`https://vast-ch.github.io/cowtent-starter`. The build takes the path from
the blog's address (`url:` in site/index.yaml, or the one its host gives the
build: `SITE_URL` from the GitHub Pages workflow, Netlify's `URL`, Vercel's
production domain, Render's address; Cloudflare Pages has none, a blog
there writes `url:`) and uses it for the assets, the app's routes, the
links, the feed and the installed app (`site.base`, lib/site.mjs). The
production build of the test blog runs under `/trips/`, and
`tests/output/site.test.mjs` checks every link stays under it.

Whatever the host needs beyond the files comes with the build, so a
blog's own host settings are only its build command (`pnpm build`) and
folder (`dist`), and a change reaches every blog with its next build
(lib/host.mjs):

- The Content-Security-Policy is a `<meta>` in every page, with the
  hashes of the page's own inline scripts: every host applies it, GitHub
  Pages too.
- `dist/_headers` caches the fingerprinted assets forever and lets other
  sites load a GPX; Netlify and Cloudflare read it.

A blog's `package.json` builds with `pnpm update cowtent-core && cowtent
build`, so that a host that keeps `node_modules` between builds still
gets the newest cowtent-core.

## Languages

Every word around the posts is in `languages/<code>.yaml` here (`en`,
`de`), grouped by where it shows up: `sidebar`, `post`, `data`,
`post.gallery`, `filters`... A blog picks one with `language:` in its
site/index.yaml, and its own `languages/<code>.yaml` has the names of its tags
under `tags:` and can reword any of the core's words: its keys win, the rest
comes from here (lib/language.mjs). A new language is a new file here with
every key of en.yaml (`tests/lib/language.test.mjs` checks).

## Themes

`theme:` in site/index.yaml picks the look, `alps` when it has none:

- `alps` - the sidebar on the left with the big photo, the name and the
  tagline; the outline of the Alps over the page with where on the blog it
  is, and under it the title of the post or page, smaller, as the page
  scrolls; one post a row with its photo on the left
- `basecamp` - an old camping poster: slab fonts on cream paper, the
  name across the top over the stripes of a 70s sunset, the posts as a
  showcase of stickers with hard shadows in three columns, the sidebar on
  the right in stickers too
- `night` - dark, with a menu bar under the stars: a small photo, the name
  and the links; one post a row with its photo on the right, the tags and
  filters in a column beside them

A theme is a folder in `app/themes/`, listed in `app/themes/index.ts` and
`lib/themes.mjs`. It draws the parts of the page its own way as templates:
`layout.gts`, the frame of every page (header, sidebar, footer), and
`post-list.gts`, a list of posts (a view `as: list`, the home). They're built from the shared
components (`app/components/`: the post cover, its tags, the sidebar's
sections), and the posts and pages themselves are the same in every theme.
A theme has no CSS: everything is Tailwind classes in its templates, its
fonts and colours too, which its layout sets on `<html>` while it's on the
page (`[:root:has(&)]:[--font-display:…]`).

A page is prerendered in the blog's theme. With `theme-switcher: true`
visitors can pick another one at the end of the sidebar: the page changes on
the spot, their browser remembers it for that blog, and on their next page
it replaces the blog's theme as soon as the app has started.

## Releasing

Blogs aren't pinned to a version: every build of every blog installs the
core from `main`, and the starter has no lockfile. A commit on `main` reaches
all of them on their next publish (after their next commit, or on Monday).
The people writing the blogs only edit Markdown and YAML; they never update
anything themselves. A version (package.json, CHANGELOG.md) is a tag
`v<version>` and a GitHub release with its CHANGELOG entry.

## Working on it

`pnpm test` runs the acceptance tests against the dummy blog in
`tests/fixtures/content/`. `pnpm build` builds that one too (or any other
with `BLOG_CONTENT=../cowtent-starter pnpm build`).

To see a change on a real blog as you make it, serve the blog from this
folder: the core's own code, no install in the blog and nothing to publish.

```sh
BLOG_CONTENT=../cowtent-starter node bin/cowtent.mjs start
```

`pnpm screenshots` makes the screenshots above anew from the dummy blog, in
the Chrome that's installed, and overwrites `docs/screenshots/`
(`scripts/screenshots.mjs`). A new theme gets its screenshot by itself; its
heading and image in this README are added by hand.
