# cowtent-core

**cowtent** = cow + tent = content, the platform of an outdoor blog. Markdown posts with photos, a gallery,
flat front matter shown as facts (distance, ascent, duration), checklists, tables that sort and filter, views of posts (lists, tables and graphs, each with its filter), a menu made of the folders of posts, a post's Markdown next to it, a post's routes on OpenStreetMap, in 3D too, with their points and photos, tags and filters, themes, an RSS feed (each post its title, excerpt, photo and link),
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
site/index.yaml         title, owner, language, theme, colours, home:
                        the ones it changes of core's site/index.yaml
site/facts.yaml          optional, the fields of the front matter it adds or
                        changes of core's (see below)
site/cover - <alt>.jpg  optional, the sidebar photo, the rest the alt text
site/favicon.svg        optional, the icon of the site and the app
languages/<code>.yaml   tag names, and any of the core's words reworded
posts/<folder>/         an entry of the menu: "01 - Adventures" is
                        Adventures, at /adventures (see below)
posts/<folder>/view.yaml
                        optional, how its posts look (see below)
posts/<folder>/<slug>/index.md
                        a post, at /<folder>/<slug>, its photos next to it
posts/<folder>/<slug>/gallery/
                        its gallery: "01 - The view.jpg", the name the
                        caption; its cover in it: "cover - The ridge.jpg"
posts/<folder>/<slug>/routes/
                        its routes on the map above the gallery:
                        "01 - Up the ridge.gpx"
posts/<folder>/index.md a page of its own instead of posts (About me)
public/                 optional, copied as is
```

### YAML files

Every YAML file is read the same way (`lib/yaml.mjs`): the thing called
`<name>` is `<name>.yaml` or `<name>/index.yaml`, and each
`<name>/<key>.yaml` next to it is its key `<key>:`, by the same rule.
So `site/facts.yaml` is `facts:` of `site/index.yaml`; a view can be
`view.yaml` with `view/lists.yaml` next to it, a language
`languages/en/index.yaml` with
`languages/en/tags.yaml`. A long list or map gets a file of its own.

Core's `site/` has every setting; a blog's own `site/` changes the ones
it names, and its `facts:` adds fields or takes the place of core's of
the same name.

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
location: Grindelwald # its facts: any key, any value
country: Switzerland
rating: 5
distance: 53
ascent: 2783
duration: "9:09:32"
references:
  Strava: https://www.strava.com/activities/9456266356
position: 289
```

- The post's own seven keys are what core runs on: the title, the
  `excerpt` (a sentence or two of plain text: the first paragraph of
  its page, a lead, larger than the story; its card's, its description
  when shared and the feed's), the date (the order of posts, the feed), the tags,
  `published: false` a draft, `listed: false` off the feed, the search
  and the tags, and `width`.
- Everything else is data. `site/facts.yaml` (below) says how a key
  looks; nothing says which keys there may be. A key it doesn't know is
  shown like its value, so a misspelt one is a row of its own, not a
  mistake.
- **The fact box** before the story is its folder's view's `post:`
  (`lib/facts.mjs`): core's `posts/view.yaml` has no `facts:`, so it
  shows the date
  first, then every key but the post's own and `points:`, in the order
  written, then each field worked out
  from them (`compute:`, like gradient, pace and top; not `year`,
  from the date, or `count()`) that the post has what for, then its
  links. A key looks like
  its field says (its words, type, format, decimals; a text or stars field
  its folder's first list has in its `filter:` links to that list
  filtered by it), or like its value without one: text, Markdown links too; a number
  with its decimals; `h:mm` or `h:mm:ss` a duration; a date; a URL a
  link; a list; a map of links (`label: URL`). `points:`, the places on
  the way (`name`, `altitude`, `link`, `latitude`, `longitude`), is no
  row: a pin each on the route's map. Its label is the field's words, else the
  key: `category-position` reads Cat. position, `Parking` as it is. A
  view's `post:` with `facts: [location, distance, …]` has its rows in that
  order, computed fields too.
- A list's Filter is the tags, then its `filter:` (core's `all`:
  country, region, grade, fun, rating, distance, ascent, gradient,
  time). The ranges of `rating`, `distance`, `ascent` and `duration` for
  the sidebar's filters are worked out at build time
  (`lib/fact-limits.mjs`); the sidebar's filters are switched off for
  now.

## Folders and views

**The folders of `posts/` are the site's menu.** Each is an entry of
it, in the order of the number its name starts with, then by name: `01 -
Adventures`, `02 - Races`, `03 - About me`. The rest of its name is its
name in the menu and, in small letters with dashes, its address:
`/adventures`, `/races`, `/about-me`.

- A folder of posts has one post a folder in it, at
  `/<folder>/<post id>`: `posts/02 - Races/2025-08-22-matterhorn-ultraks/index.md`
  is `/races/2025-08-22-matterhorn-ultraks`. A post's id is its folder's
  name, the same in no other folder.
- A folder with its own `index.md` is a page instead (About me), titled
  by its `title:`, else by the folder's name; its cover is next to it,
  `posts/03 - About me/cover - Me on a summit.jpg`.
- **The home (`/`)** is the first folder, or the one `home:` in
  `site/index.yaml` names by its address (`home: races`).

A post links to another as a file, so that the link works in Obsidian
too: `../2021-06-07-an-teallach/index.md` in its own folder,
`../../02%20-%20Races/2025-08-22-matterhorn-ultraks/index.md` in another,
`../../03%20-%20About%20me/index.md` to a page.

**A folder's posts look as its view says:** any folder of `posts/` can
have a `view.yaml`, over its parent folder's, up to `posts/view.yaml`,
over core's `posts/view.yaml` (core's `posts/` is under the blog's).
Each is over the one under it: its `post:` key by key, its `lists:`
whole. A folder of posts takes its lists from it, and a post's page
uses the nearest one, its own folder's too (a post's `view.yaml` has
only `post:`). A copy of core's with its settings commented out, the
starter's Adventures, is core's. A view has two parts:

1. **`post:`**, a post's page: its map (`map:`), gallery (`gallery:`),
   cover (`cover:`, on its card and in the feed too) and facts
   (`facts:`). Core's has every key a fact.
2. **`lists:`**, ways of showing the folder's posts, each by a name. Which
   are its rows (`where:`; without it every post of the folder), which
   of their fields it shows (`columns:`) and filters by (`filter:`), and
   how it draws them: a table (`as: table`), the theme's list of posts
   (`as: list`), a map (`as: map`), bar charts (`as: bar-graph`) or a
   scatter graph (`as: scatter-graph`). A title opens its post.

A folder with one list is a link in the menu, its list at `/<folder>`.
With more, it's a heading over a link each: the first at `/<folder>`,
the others at `/<folder>/<name>`. A list's `title:` is its name in the
menu and its page's title, else its words in the language files
(`lists.<name>.title`), else its name in words (`year-by-year` is "Year
by year"). `width:` is its page's (see [Page width](#page-width)).

Core's `index` has every key of `post:` and one list, `all`: every post
as the theme lists them, newest first, 12 a page. A folder of races
writes its lists out in its own `view.yaml`, a table a tab a year and
graphs, each race's keys flat in its front matter:

```yaml
title: Matterhorn Ultraks
date: 2025-08-22
location: Zermatt
distance: 27.1
ascent: 3011
duration: "6:45:49"
price: CHF 149
winner: "3:25:06"
position: 128
starters: 230
```

### Fields: site/facts.yaml

What each key of the front matter is, the same in every view: core's
`site/facts.yaml`, a blog's own `facts:` (in `site/facts.yaml`, see
[YAML files](#yaml-files)) adding fields or taking the place of
core's of the same name, a whole field at a time.

```yaml
distance:
  format: km
  decimals: 1
  total: sum
  scale: up
duration:
  type: duration
  total: sum
gradient:
  compute: ascent / (distance * 10)
  format: percent
  decimals: 1
top:
  compute: position / finishers * 100
  format: top(top, position, finishers)
```

```yaml
# languages/en.yaml
formats:
  km: "{a, number, ::.0} km"
  percent: "{a, number, ::.0} %"
  top: "{a, number, ::precision-integer} % ({b} of {c})"
```

- A field is read from the front matter key of its name (`distance`),
  or from where its `key:` says (a list for the first that's there:
  `key: [price, fee]`). Or it's worked out from the others:
  `compute: ascent / (distance * 10)`, with numbers, the other fields,
  `+ - * /`, parentheses and the functions `year()`, `today()`,
  `count()`, `min()`, `max()`, `round()` (`lib/expression.mjs`).
  `count()` is one a row: with `total: sum` it counts the rows, a
  group's in a grouped view (`count`, races a year) and the footer's.
- A field is a number unless its `type:` says otherwise: text, title,
  date, stars, money, duration, pace, url, tags, points or links. One
  with nothing under it (`position:`) is a number. A number shows
  `decimals:` after the point and groups its thousands from 10,000 up.
- `format:` is how it reads everywhere (its fact, its cells, the
  footer, the Filter's ranges, a graph's bars): a format's name in the
  language files (`formats:`), its words in ICU MessageFormat, as
  ember-intl's translations, `{a}` the field's value, a number as its
  skeleton says (`km`, "{a, number, ::.0} km": 27.1 km;
  `::precision-integer` a whole number). With more fields in brackets,
  each a letter in turn: `top(top, position, finishers)`
  and "{a, number, ::precision-integer} % ({b} of {c})" read 18 % (128 of
  230), and the fields it reads are no facts of their own. So "of" is
  worded in each language ("von"). When one of the fields it reads has
  no value (or a field worked out can't be), the field has none: no
  fact, an empty cell, no total. Without a format, a number reads whole.
  A text field can have one too: `place:` with `key: country` and
  `format: place(country, region, location)`, "{a} - {b} - {c}", is
  Switzerland - Valais - Zermatt.
- `total:` (sum, avg, min, max, count) is a table's
  footer and a graph's bars, `scale:` a table's colours. A `type: tags`
  field is a post's tags, and a text field can hold a list
  (`region: [Bern, Fribourg]`).
- A text field takes any value its posts have; a typo is one more value
  in the filter. Its values can be worded in the language files (below).

### Views

- A list (under `lists:`, its name a word) picks its folder's posts
  with `where:` (`where: { country: Norway }`, by their fields). Without
  `where:`, every post of its folder is a row, `listed: false` too.
- `columns:` is the fields a table shows, in order; `graphs:` a bar graph's,
  a chart each; `filter:` the fields of its Filter (below). A list has no
  columns: only its `filter:`.
- A view's `post:` has `facts:`, the rows of the fact box (above), and
  the files of the post's page.
- `map:`, `gallery:` and `cover:` name a set of the post's files in
  `site/files.yaml` (core's, a blog's own adding sets or taking the
  place of core's of the same name). A set's `match:` is a JavaScript
  regular expression on the paths of the post's files (`flags: i` for
  any case), its named groups each file's: `(?<order>…)` a number that
  puts them in order, `(?<description>…)` what it's called. Core's
  `posts/view.yaml` has `map: map-files`, `gallery: gallery-files`,
  `cover: cover-files`, so a post's map is its `routes/` folder:
  `routes/route.gpx`, or `routes/01 - Up the ridge.gpx`,
  `routes/02 - The gully.gpx`, each labelled by its description, with a
  link under the map to download each: one reads Download the GPX,
  several each by its description.

- `gallery:` is the photos under the map, `(?<description>…)` the
  caption. The numbered ones in their order, each other one where it was
  taken among them (by its capture time), else last. `cover:` is the
  post's cover: above the facts on its page, its card's photo in a list,
  the feed's and link previews' photo, the first photo of its set,
  `(?<description>…)` its alt text.
  so a post's gallery is its `gallery/` folder, `gallery/01 - The view.jpg`,
  and its cover the photo in it named `cover`,
  `gallery/cover - The ridge at dawn.jpg`, in the gallery where it was
  taken.

### Filters

- The tags, then each field in a list's `filter:`, are the rows of its
  Filter: their values, each one of a list or of a post's tags. A field
  needn't be a column to be in the Filter. A number filters by up to five
  ranges, `< 20 km` … `> 50 km`, worked out at build time from the
  view's values (`lib/limits.mjs`) and written on its header and cells.
- A choice that would leave no row, with what's picked in the other
  columns, is struck through. Two picks in one column are either; picks
  in different columns are both.
- What's picked is in the page's address, one `filter` query parameter
  by the fields' names (`?filter=country:Scotland;tags:Munro`,
  `app/content/table-filter.ts`), its tab too (`year:2019`, `year:all`),
  to bookmark or send. A post's tags and the words of its facts link to
  its folder's first list with theirs picked.

### Rows, groups, graphs, lists and pages

- A list picks rows (`where: { type: [Trail, Ultra] }`), sorts them
  (`sort: -date`; without it by the date, the oldest first, else by the
  title), or makes a row a value of a field with the others' totals
  (`group: year`; a count only if its columns have one, like `count`).
- `as: bar-graph` draws a grouped view as a bar chart a field of its
  `graphs:` instead of a
  table: full width, the groups along the bottom (the years), each bar
  the group's total by the field's `total:` (`sum` adds up, `avg` the
  mean, `min`, `max`, `count`), its axis read by its format (100 km), a
  time's in hours (`Time [h]`). The build writes no table, only the charts' data
  (titles, what each says to a screen reader, the bars' numbers).
  `ViewBlock`'s template draws a figure a chart, its title and its
  canvas, prerendered too; in the browser Chart.js draws the bars on the
  canvas (`app/content/table-graph.ts`, loaded only on a page with a
  graph), each chart in the next of the theme's colours (colour-1,
  colour-2...), its grid a faint line of the text's colour.
- `as: scatter-graph` draws a dot a post: across at its `x:`, up at its
  `y:` (two number fields, `x: gradient`, `y: pace`; with a `-` before
  one, its axis the other way round: `y: -pace`, the fastest at the
  top), as big as its
  `size:` (optional, `size: distance`). `colour:` (optional) names a
  field with a `scale:`, each dot in its table's colour, or any other
  field, each of its values the next of the theme's colours, named in a
  legend under it (`colour: year`; a click there hides a year). A dot's
  title and values show under the mouse, a click opens its post. Its
  `tabs:` and `filter:` are a table's, the dots of the rows shown on the
  same graph. The build writes its dots (`scatterOf` in lib/views.mjs);
  Chart.js draws them in the browser (`app/content/scatter-graph.ts`),
  only the posts with both an x and a y.
- `as: map` pins its posts' places on a map, the posts' own map's tiles:
  `pins:` is a list of `type: points` fields, `points` each of its places,
  `points[0]` only the first, `points[-1]` the last. A place with a
  `latitude` and `longitude` is a pin, its post's title under the mouse,
  a click opening the post (`app/content/pins-map.ts`). `colour:` names
  a field with a `scale:` (distance, ascent, duration, any): each pin in
  the colour its post's value has in a table's column. Its `tabs:` and
  `filter:` are a table's, the pins of the rows shown on the same map;
  its pan and zoom are in the address (`?lat=…&lng=…&zoom=…`), so going
  back to it, or its link in the menu, opens it where it was.
- `as: list` draws the rows as the theme lists posts (its
  `post-list.gts`), with the list's tabs and filter over them: core's
  `all`, newest first, filtered by tags, rating and ranges
  of distance, ascent, gradient and duration. The build gives it each
  row's post; the theme's list draws the cards from them, each opening
  its post, in the prerender and in the browser alike.
- `per-page:` shows a list's posts a page at a time, that many a page,
  with Frontile's `Pagination` under them (core's `all`: 12). The
  page is in the address, `?page=2` (none on the first), to bookmark or
  send; a step back in the browser goes to the page before. A pick in
  the Filter or a tab starts from the first page again, and a page past
  the last shows the last. The prerender has the first page. Without
  `per-page:` a list shows every post, and a table always does.
- `tabs:` puts a tab per value of a field above the table, like the
  sheets of a spreadsheet (`tabs: year`, the oldest first; `-year` the
  newest). Its column leaves the table, and the filter and the totals
  are the tab's. All, every row, is the first tab and the one it opens
  on.

### A blog's own view

A blog's own view, its hikes say, is the same:

```yaml
# site/facts.yaml: the field hikes have that core's don't
hut:
  type: text
```

```yaml
# posts/02 - Hikes/view.yaml: a hike's page like any post's, its own list
lists:
  all:
    as: table
    sort: -date
    tabs: -year
    columns: [title, date, hut, distance, ascent, gradient]
    filter: [hut, distance]
```

- Its own `post:` with `facts: [hut, distance, ascent]` gives its hikes'
  pages only those facts.

### Words, colours and checks

- A field's words are in the language files, not in a view:
  `facts.<field>` its heading, a filter's and a fact's label,
  `values.<field>.<value>` a text field's value (`country: Norway` as
  Norwegen), and one list's own under `lists.<name>.facts` and
  `lists.<name>.values`, over every view's. Core's are in
  `languages/en.yaml` and `de.yaml`; a blog's own
  `languages/<language>.yaml` rewords them (`facts.ascent: Höhenmeter`)
  and has its own fields'. A field without words is headed by its name.
- A filter's values are in the column's order, by the cells' values:
  ★☆☆☆☆ to ★★★★★, numbers by number, dates by date, text by text.
- Numbers and dates align right, text left; `scale: up` colours a number
  column from green at its lowest value of every post to red at its
  highest (`down` the other way round). `scale-colours:` in site/index.yaml
  puts two or more colours in their place, the lowest's first, spread
  evenly. A post's facts have the same colours, worked out at build time
  among the posts of its folder's first list.
- Every value is checked at build time against its field, in every list
  its post is a row of, and a mistake says which post and key:
  `position must be a plain number, got "third"`.
- The table's data is made at build time (`lib/views.mjs`): the
  prerender draws it, and in the browser it's the table that sorts and
  filters (`app/components/smart-table.gts`), its footer the totals of the
  rows the filter leaves.
- A post with `listed: false` has its page and is in its folder's
  lists, but not in the feed, the search, the tags or the newer and
  older posts: a race not run yet, say.

## Search

Every theme has a Search button (on a phone, a magnifying glass in the
bar at the top), and Cmd+K (Ctrl+K) or `/` opens it on any page. It
looks through every listed post: its title, excerpt, tags by their
names, facts (a point's name too) and story, as plain text. A post has
every word typed, or one starting with it, or one with a typo (a letter
wrong for every five, from four letters up): `lomnd` finds Lomond, `lom`
too, and `grutschalp` Grütschalp. Each result is a post's title and
date, with a bit of where its words were found, marked; a word in the
title counts the most. A result opens the post's page, `/<folder>/<id>`.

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
beside its sidebar (`lib/width.mjs`). A list's page is as wide as its
`width:` in its view (core's races lists are `full`).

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
`de`), grouped by where it shows up: `sidebar`, `post`, `facts`,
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
