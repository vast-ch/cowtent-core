# Changelog

## v0.36.0 - 2026-12-31

- **A list's name is in the language files only:** `lists.<name>.title`,
  else its name in words (`pace-vs-gradient` is "Pace vs gradient"). A
  list has no `title:` in its view.

## v0.35.0 - 2026-12-31

- **A post's facts have their table's colours:** a number with a
  `scale:` (distance, ascent, gradient, duration, top...) is coloured
  where it is among the posts of its folder's first list, as that table
  colours it, worked out at build time.
- **`as: scatter-graph`:** a dot a post, across at its `x:`, up at its
  `y:` (`y: -pace` the other way round, the fastest at the top), as big
  as its `size:`; `colour:` a field with a `scale:` (its
  table's colours) or any other (a theme colour a value, with a legend:
  `colour: year`). The tabs and Filter of a table, a click on a dot
  opening its post.
- **`as: graph` is `as: bar-graph`**, next to `as: scatter-graph`.

## v0.34.0 - 2026-12-31

- **The folders of `posts/` are the site:** each is an entry of the
  menu, ordered by the number its name starts with, named by the rest:
  `posts/01 - Adventures/` is Adventures at `/adventures`, its posts at
  `/adventures/<post id>`. A folder with its own `index.md` is a page
  (`posts/03 - About me/`, `/about-me`). The home (`/`) is the first
  folder, or the one `home:` in `site/index.yaml` names. There are no
  `pages/`, no `site/menu.yaml` and no `view` blocks in the Markdown.
- **Views are `view.yaml` files in `posts/`:** any folder of `posts/`
  can have one, over its parent folder's, up to `posts/view.yaml`, over
  core's `posts/view.yaml` (core's `posts/` is under the blog's). Each is
  over the one under it: its `post:` key by key, its `lists:` whole. A
  post's page uses the nearest one, its own folder's too. There is no
  `views/` and no `extends:`: a folder of races writes its lists out.
- **A view:** `post:`, how a post's page looks (map, gallery, cover,
  facts), and `lists:`, the ways of showing the folder's posts, each by
  a name: one list is the folder's link in the menu, more a heading over
  a link each. A list shows every post of its folder, `listed: false`
  too; its words are `lists.<name>` in the language files. A post's tags
  and facts link to its folder's first list, and its newer and older
  posts are its folder's.
- **A map of the posts, `as: map`:** pins the places of each post
  (`pins: [points]`, or one of each, `points[0]`, `points[-1]`), each
  opening its post, its name in the tooltip. `colour: distance` (any
  field with a `scale:`) colours them as a table does. The Filter and
  tabs as a table's or a list's, the map kept as they change; its pan
  and zoom in the address (`?lat=…&lng=…&zoom=…`), so it's where it was
  when you come back.
- **The fields are `site/facts.yaml`,** their words under `facts:` in
  the language files.
- **A field's `format:`** in place of `unit:` and `decimals:`: a
  format's name in the language files (`formats:`), in ICU MessageFormat
  as ember-intl's (`km` is "{a, number, ::.0} km"). It can read more
  fields: `top(top, position, finishers)` is "18 % (34 of 190)", the
  fields it reads no facts of their own. A text field can have one too:
  `where(country, region, location)` as "{a} - {b} - {c}". When it reads
  a field without a value, or a field can't be worked out, there's no
  value: no fact, an empty cell. Graph titles have no unit, their axis
  reads by the format.
- **One field a thing:** `time` is `duration` (Duration everywhere),
  `races` is `count`, and there's no `type`: a
  race's kind is a tag. Ascent and Location read the same in every list.
- **Top, not percentile:** the percent of the finishers you were in
  (position / finishers), as results lists count; `category-top` the
  same in the category (`category-finishers`, new); `dnf-rate` the
  percent of the starters that didn't finish. Category position and
  Category starters say Category in full.
- **`site/files.yaml`:** a view's `map:`, `gallery:` and `cover:` name
  a set of a post's files (`map-files`, `gallery-files`, `cover-files`:
  a regular expression `match:` and its `flags:`); a blog's own sets add
  to core's or take their place. `files()` is gone from the expressions.
- A graph's charts are its `graphs:`, not `columns:`.
- Every list's Filter has the tags, so a post's tags always link to a
  filter that works, and a table filters by fields it doesn't show:
  `filter:` and `columns:` are independent.
- A list with `tabs:` opens on All, every row, its first tab; there's
  no `tab:`.
- Links between posts are files, resolved from the file they're in:
  `../../02%20-%20Races/<post id>/index.md` for another folder's.

## v0.33.0 - 2026-12-30

- **Search:** a Search button in every theme, Cmd+K (Ctrl+K) or `/`
  open a box that finds posts by their title, excerpt, tags, facts and
  story, the words found marked in a bit of each; a result opens the
  post's page (#22).
- **A list a page at a time:** `per-page:` in a view (core's
  `views/lists/index.yaml`, the home: 12) shows its posts that many a
  page, a pager under them, the page in the address (`?page=2`) to
  bookmark or send (#23).
- **Every post has one page, `/post/<post id>`,** wherever it's opened
  from: a list's card or title, a link in a story, a search result, the
  feed. The views are in two folders:
  - `views/lists/<name>.yaml` show many posts, as a table, graphs or the
    theme's cards. A `view` block without `view:` shows
    `views/lists/index.yaml`, the home's adventures.
  - `views/posts/<name>.yaml` draw a post's page: its `map:`, `gallery:`
    and `cover:` (its cover on its card and in the feed too), and its
    `facts:`. Every post is drawn by `views/posts/index.yaml`, a post with
    `view: <name>` in its front matter by that file instead.
  - Without `facts:`, a post's facts are every key of its front matter in
    the order written, then what's worked out from them (gradient, pace,
    percentile), its links last.
  - A view's own words are `views: lists: <name>:` and
    `views: posts: <name>:` in the language files.
- **A post's date is its first fact,** not a line above its title, in
  every theme. Its `points:` are its map's pins, not a row of its facts.
- **Show the source is after the article,** below the story, the map and
  the photos.
- **Search forgives typos and finds the start of a word:** `lomnd` and
  `lom` find Lomond, the word in the post marked
  ([MiniSearch](https://lucaong.github.io/minisearch/)). A result is as
  high as its lines, however many there are.

## v0.32.0 - 2026-12-30

- **A post's excerpt is plain text,** no Markdown: the same words as the
  first paragraph of its page, on its card, when shared and in the feed.
- **alps: a card's photo fills a frame at least 4:3,** as wide as ever,
  cropped to fit: room for three lines of excerpt and the tags beside it.

## v0.31.0 - 2026-12-30

- **A post's excerpt is the first paragraph of its page,** a lead,
  larger than the story after it, in every theme. It can have Markdown
  links and emphasis; its card, its description when shared and the
  feed take its text.

## v0.30.0 - 2026-12-30

- **A post's excerpt is its `excerpt:`,** a sentence or two in its front
  matter: on its card, its description when shared, and in the feed. No
  excerpt is made from the story.
- **The RSS feed is each post's title, excerpt, cover and link,** the
  story on the blog. Tables, facts, routes and the gallery have no copy
  of their own for the feed.
- **No maps in a post's text:** a post's maps are its `routes/` folder,
  drawn by its view's `map:`. A GPX linked in the text is a link to the
  file.
- **3D is MapLibre's own terrain button:** on the terrain the map tilts,
  off it lies flat again.
- **Every link inside the blog opens in the app,** without loading the
  site anew: one written as an address in a story (`[in Scotland](/?filter=country:Scotland)`),
  and a link to a post in a fact or a table's value, written as its file
  like in a story.
- **A graph's charts are in the page from the start,** their titles too;
  the browser draws their bars.

## v0.29.0 - 2026-12-30

- **Links open their page without loading the site anew:** a post in a
  table of posts (the races, `links:`), and a link in the text to another
  post or page. A post's or page's story is a component the build makes
  of its Markdown: its view blocks and its tables marked `sort` or
  `filter` are drawn where they're written, also in the prerendered page,
  their lists' cards and tables' rows already there before the app has
  loaded.

## v0.28.0 - 2026-12-30

- **The menu shows where you are,** in every theme: the link of the page
  shown is underlined in the blog's colour, the heading over it coloured.

## v0.27.0 - 2026-12-29

- **References** heads a post's `references:` in its facts (Referenzen in
  German).
- **A detail view's `map:` says which files are on its map,** worked out
  for each post by the new `files()`: a JavaScript regular expression on
  the paths of the post's files, its named groups each file's,
  `(?<order>…)` the order and `(?<description>…)` its label. Core's
  views take the post's `routes/` folder:
  `files("^routes/(?:(?<order>\d+) - )?(?<description>.+)\.gpx$")`.
- **A post's routes are in its `routes/` folder,** `routes/route.gpx` or
  `routes/01 - Up the ridge.gpx`, `routes/02 - The gully.gpx`.
- **No moving time:** a post's time is its `duration`, in its facts,
  the sidebar's Time filter and the races' Time column.
- **The downloads are under the map,** each by its description when
  there are several; the facts are only the front matter's.
- **A view's `gallery:` and `cover:` say which photos,** by `files()`
  like `map:`: `gallery:` a detail view's gallery, `cover:` a post's
  cover in any view (its page, a list's cards, the feed and link
  previews). Core's views take the post's `gallery/` folder, its cover
  the photo in it named `cover - <alt text>`.
- **A post's cover is in its `gallery/` folder,** `gallery/cover - The
ridge at dawn.jpg`, and shows in the gallery where it was taken, like
  any photo without a number; a page's cover stays next to its index.md.
- **A gallery photo's number is followed by `-`,** `01 - The view.jpg`.

## v0.26.0 - 2026-12-29

- **A view block wires its fields to pages:** `links:`, each a field it
  shows and the file of the page it opens, as many as it likes:

  ```view
  view: races-all
  links:
    title: ../race/index.md
    location: ../adventure/index.md
  ```

  A field not in `links:` is no link. A list's cards open the page of
  its `title:`; a graph opens nothing. The build says which link isn't
  a page of a post.

- **A post's links to read more are `references:`**, like
  `Results: https://…`, worded `data.references` in the language files.

## v0.25.0 - 2026-12-29

- **Every YAML file is read the same way** (`lib/yaml.mjs`): the thing
  called `<name>` is `<name>.yaml` or `<name>/index.yaml`, and each
  `<name>/<key>.yaml` next to it is its key `<key>:`, in `site/`,
  `views/` and `languages/`.
- **The site's own files are in `site/`:** `site/index.yaml` (the
  settings), `site/menu.yaml` (the links under Explore),
  `site/data.yaml` (the fields, below), `site/cover - <alt text>.jpg`
  (the sidebar photo, named like a post's cover) and `site/favicon.svg`.
  Core's `site/` has every setting, explained; a blog's changes the ones
  it names. Without a photo, the sidebar has none.
- **What each field of the front matter is, in one place:**
  `site/data.yaml` (`type`, `unit`, `decimals`, `key`, `compute`,
  `total`, `scale`), the same in every view. A blog's own `data:` adds
  fields or takes the place of core's of the same name. A field's words
  are `data.<field>` in the language files, a view's own under
  `views.<view>.data`.
- **A view is one way of showing posts:** `as:` (table, graph, list or
  detail), `where:`, `sort:`, `group:`, `tabs:`, `tab:`, and which
  fields it uses: `columns:` (a table's columns, a graph's charts),
  `filter:` (its Filter), `facts:` (a detail view's rows). Core's views:
  `adventures` (the home's list), `adventure` (a post's page),
  `races-all` (the races table, the newest year and race first),
  `races-statistics` (the graphs) and `race` (a race's page). A view has
  no width and no words of its own.
- **Pages show views, and posts at `/<page>/<post id>`:** a page with a
  block of a view `as: detail` is a page of each of its view's posts:
  `/adventure/<post id>` every post's (its canonical address),
  `/race/<post id>` every race's. A view block's `link:` is the page its
  titles and cards open. Core's pages, every blog's unless it has its
  own of the same id: `index` (the home, titled by `pages.index.title`),
  `adventure`, `races-all`, `races-statistics` and `race`.
- **The menu nests:** an entry with `items:` instead of `page:` is a
  heading over its own entries, and no link. The owner's name is plain
  text.
- **Widths on Frontile's scale:** a page's or post's `width:` is `xs`,
  `sm`, `md`, `lg`, `xl` (narrow to wide) or `full`; without one, `md`.
  Core's races-all and races-statistics pages are `full`.
- **`cowtent optimise`** reads HEIC photos on a Mac and moves the
  originals to the Trash.

## v0.24.0 - 2026-12-29

- **The home is the index view,** `views/index.yaml`, as Ember calls its
  home route: the site's address shows its first layout (every post as
  a list) under its label and width, and its layout `as: detail` is
  every post's own page. A blog changes its home with its own
  `views/index.yaml`; `page: index` in the menu links there. No `home:`
  in site.yaml and no `pages/adventures`.
- **A post's page in a view,** `/<view>/<post id>`: for each post of a
  view with a layout `as: detail`, the whole post with that layout's
  facts. The races view has one, `race`, so a race's title in the races
  tables opens `/races/<post id>` with its race facts (type, position,
  top %, winner…). The post's own page stays the canonical one.
- **`routes:`** in a view picks the GPX files of its posts' pages in it
  by name, a post without one showing its own route. The races view's
  is `race*.gpx`: a `race.gpx` next to a race's post, the official
  course, is on its race page.
- A view's `width:`, and its name must be a word that isn't `page`.

## v0.23.0 - 2026-12-29

- **Flat front matter.** A post's data sits at the top beside its title,
  date and tags: no `facts:`, `race:` or `facts.more:`. A key is any
  word, its value any value; nothing says which keys there may be
  (README, "A post's front matter").
- **Tables of posts are views:** `views/<name>.yaml`, its named parts
  `layouts:`, the block on a page ` ```view ` with `view:` and
  `layout:`, their words under `views.` in the language files. A view
  picks its posts with `where:` (the races view: `tags: race`), not a
  block of their own.
- **The fact box is a layout,** `as: detail`: the adventures view's
  `post`. Without `facts:` it shows every key but the post's own, in
  the order written, each looking like the view's column of its name
  says, else like its value (a number, a duration, a date, a link, a
  list, points, links). Its labels are the columns' words, so the fact
  box and the tables say the same: Altitude gain, 5:36:00, 2650 m. A
  grade links to the front page filtered by it, like a country.
- Two more column types: `points` and `links`.
- A layout's `where:` on a list (tags) matches each of its values.
- `cowtent start` reads a view again when its file changes and reloads
  the page, or shows the view's mistake on it.

## v0.22.1 - 2026-12-29

- **Photos are made 5 times faster**: AVIF at effort 2 instead of 4,
  the files only 4% bigger. Adventuring Míša's 570 photos didn't make
  Netlify's 18 minutes; on a laptop they now take 96 s.
- The photos made are kept between builds in the blog's own
  `node_modules/.cache/cowtent`, so a new version of the core doesn't
  make them all again.

## v0.22.0 - 2026-12-28

- **`cowtent optimise`: photos and routes small enough to keep in git.**
  Photos become AVIF, still covering 1600×1200, with only their GPS and
  capture time; the Markdown linking them follows. GPX tracks keep at
  most 1500 points (the ones that keep their shape) with elevation and
  time, without heart rate and the other extras: a watch's few MB become
  about 100 KB. What wouldn't get smaller stays as it is. `--staged` does
  only what git is about to commit, for the starter's pre-commit hook
  (README, "Photos").
- The gallery reads a photo's EXIF through sharp, which finds it in every
  AVIF, the ones `cowtent optimise` writes too.
- The build's check counts the feed's route links only for the listed
  posts: an unlisted post with a route no longer fails it.

## v0.21.0 - 2026-12-27

- **Photos are AVIF only, at quality 50.** Every width, link previews
  and the feed's picture too: a blog's built photos are about half the
  size of WebP (Adventuring Míša's 92 MB → 47 MB). AVIF is slower to
  make, so a big blog builds in minutes rather than seconds. A browser
  without AVIF shows no photo (README, "Photos").

## v0.20.0 - 2026-12-27

- **Photos are WebP only, at quality 75.** No JPEG of every width any
  more: a blog's built photos are less than half the size (Adventuring
  Míša's 231 MB → 92 MB), and the build makes half as many. Still three
  widths, 480, 960 and 1440 px. Link previews and the feed use the 960
  px WebP. A browser without WebP shows no photo. AVIF is left for
  later (README, "Photos").

## v0.19.3 - 2026-12-27

### Fixes

- A graph is drawn only in the browser, not in the prerender, so the
  built page keeps just its data. v0.19.2 cleared the prerender's empty
  figures instead; they aren't made any more.

## v0.19.2 - 2026-12-27

### Fixes

- A graph is drawn once in a built blog: the prerendered page had its
  figures without bars, and the bars were drawn in new ones below them.

## v0.19.1 - 2026-12-27

### Fixes

- The package has core's tables (`tables/races.yaml`, `adventures.yaml`):
  a blog installed from GitHub found none, and its table blocks failed
  the build.

## v0.19.0 - 2026-12-27

- **Tabs.** A table of posts can have a tab per value of a column, like
  the sheets of a spreadsheet: `tabs: year` (the oldest first, `-year` the newest) in a view
  or a ` ```table ` block. The column leaves the table; the filter, the
  count and the totals are the tab's. `tab:` is the one it opens on: its
  name (`2025`), `all` for every row, or an expression like a computed
  column's, worked out in the reader's browser: `year(today())` is this
  year's (`today()` is new in the expressions). Without it, the first;
  `tabs: null` in a block takes a view's away. The races template's
  `all` view has a tab a year, the oldest first like its graph's years,
  opening on this year's.
- **Graphs.** `as: graph` in a view or a block draws a grouped view as
  a bar chart a column instead of a table (`as: table`, the default):
  full width, the groups along the bottom, each bar the group's total by
  the column's `total:` (a sum, an average...), its unit in brackets in
  the title (`Distance [km]`).
  Chart.js draws them in the browser, loaded only on a page with a graph,
  each chart in the next of the theme's colours, from the charts' data
  written at build time: no table is drawn first and replaced. The races
  template's `years` view is one: races, distance and ascent a year, the
  oldest first.
- **Colour scales.** `scale: up` on a number column colours it like a
  spreadsheet's conditional formatting: green its lowest value over every
  post of the template, whatever the filter, red its highest, the rest
  in between (`down` the other way round). By default Frontile's green,
  yellow and red, so right in every theme; `scale-colours:` in site.yaml
  puts two or more of the blog's own in their place, spread evenly. The
  races template's distance, ascent, gradient, time, pace and top have
  one.
- **Simpler columns.** A template's `columns:` is a map, each column
  under its id, in the order of the table; without `key:` or `compute:`
  a column is read by its id from the template's block (`distance` is
  `race.distance`), else from the post's own front matter (`title`). A
  column is a number unless its `type:` says otherwise, and one with
  nothing under it (`position:`) is a number read by its id. The types
  `choice` and `year` and a column's `values:` are gone: a text column
  takes any value its posts have (a typo is one more in the filter), and
  a year is a number.
- **Numbers.** No decimals unless a column says `decimals:`; thousands
  grouped from 10,000 up, so a year reads 2025 and an ascent 4020 m.
  Every column of numbers or dates aligns right, its heading and total
  too, text left.
- **A table's words are in the language files.** Under
  `tables.<template>` in `languages/<language>.yaml`: a column's heading,
  a text column's values (`type: Ultra` as Ultralauf). A blog's own language file rewords them; without words, a
  column's `label:`, else its id.
- **A count is a column.** `count()` in a computed column is one a row,
  so with `total: sum` it counts the rows: a group's in a grouped view,
  the footer's in a table. A grouped view has no count of its own any
  more, nor a template its `count:` words: the races template's `races`
  column counts the races, and the `years` view lists it with distance
  and ascent.
- **A table sorts by its date by default.** Without `sort:`, a table's
  rows are in the order of its date column, the oldest first, else of
  its title column.
- **A filter's values sort by their values.** The values to click are in
  the column's order, by what's in the cells: rating ★☆☆☆☆ to ★★★★★,
  numbers by number, dates by date, text by text.
- **A race's data is in its race block.** The races template reads all of
  it from `race:`: its date, location, distance, ascent and time too. A
  post's `facts:` are its article's, and its fact box shows only them.
  The template's `name` column is `title`.
- The races template has no `status`, note, `url` or `registration`
  column: a race in the blog is one run or signed up for, and its notes
  and links belong in its post's text. Its views are `all` and `years`;
  `planned`, `done` and `declined` are gone. The `url` type stays,
  for a blog's own templates.
- The races template has only the columns its views show or work out
  from: effort, vertical, behind the winner, category, the category's
  top and finished are gone, and the year has no filter (its tabs do
  that).
- The sidebar's link to every post reads Adventures (Abenteuer), not
  All adventures.
- **Stars, one component.** A rating's stars are the `Stars` component
  (`app/components/stars.gts`) in the theme's colour-1: in the fact box,
  in a table of posts (the races' rating) and, its group in the
  sidebar, colour-1 too. The build still writes them as plain ★★★★☆ for
  the feed and a reader without scripts.

- **A page's title isn't said twice.** In the alps theme, a page titled
  as the band over it names it (Races, under Races) has its title only
  for screen readers; one with a title of its own (Michal Bryxí, under
  About me) shows it, and it rises into the band as before.

- **A number filters a table by ranges.** `filter: true` on a number
  column filters by up to five ranges of it (`< 20 km` … `> 50 km`, time
  in hours), worked out at build time from the table's values with the
  same code as the sidebar's filters (`lib/limits.mjs`): they don't
  change while a reader filters, so the page only reads them. Only the
  columns a view shows filter. The races template's distance, ascent,
  gradient and time have it.
- **The adventures are a page with a filter.** The list of every post
  is a table of posts drawn as the theme lists them, `as: list`, from
  core's new `adventures` template: a template without `from:` has every
  post on the front page, and a `type: tags` column filters by each tag.
  Its Filter picks tags, a rating and ranges of distance, altitude gain,
  gradient and time. A blog shows it with a `table` block in
  `pages/adventures/index.md`, and the site's address opens it: `home:`
  in `site.yaml`, `adventures` by default.
- **Country, region and fun are facts.** `facts:` takes `country`,
  `region` and `fun` (the fun scale) as words, one or a list
  (`region: [Bern, Fribourg]`), shown in the facts' table. Instead of
  tag groups (`country/norway`), each is a filter of its own on the
  adventures page, as is `grade`. A text column of a table takes a list
  too, filtered by each of its values. A blog names `region` its own
  way in its language file (`post.facts.region: Canton`).
- **A table's filter greys out what leads nowhere**, as the sidebar's
  did: a choice that would leave no row, with what's picked in the
  other columns, is struck through. Each filter has the next of the
  theme's colours, and the filter is more compact.
- **A filter is in the address**, to bookmark or send: one `filter`
  query parameter, each column by its id and its values after it
  (`?filter=country:Scotland;tags:Munro`), for every table of the page.
  A tab is a pick of its column too: `?filter=year:2019`, `year:all`
  for every row; without one, the tab it opens on.
  What's picked shows next to the Filter button as pills in their
  filter's colours: a click takes one away. The Filter button's chevron
  points down to open the filters, up to close them.
- **A post's tags and words link to the adventures, filtered.** A tag
  chip, and the country, region, fun scale and rating in the facts,
  open the home page with that value picked. The sidebar's filters are
  off while they move into the pages: the tag cloud, the facts' ranges
  and `/?tags=` with them. Explore has no built-in Adventures link; a
  blog lists its adventures page in `menu:` like any other. The post
  page's own tags are the same chips, linking the same way.
- `featured:` is gone from a post's front matter: nothing showed it.

### Fixes

- A value right on the limit of the sidebar's open range (a 50 km post,
  with > 50 km at the top) is in that range, not in one of its own up to
  the highest limit (< 300 km).
- The sidebar's tags and filter groups are in the theme's seven colours,
  not fixed sky, amber, rose and violet, so each theme and a blog's own
  `colours:` reach them too, and their chips on a post.

## v0.18.0 - 2026-12-27

- **Tables of posts.** A post can be a row of a table: races, with what's
  known before (status, type, interest, price) and after (time, the
  winner's time, position, starters, the category's, finishers) in a
  `race:` block of its front matter, next to its `facts:`. A page shows
  them with a ` ```table ` block: `template: races` and a `view`
  (`planned`, `done`, `declined`, `years`, `all`), or its own `where`,
  `sort`, `columns` and `group`. It's written at build time as a table
  that sorts and filters, with its footer the totals of the rows shown:
  km, metres, hours, fees, average pace. Columns are read from the front
  matter or worked out from the others: gradient, effort km, pace,
  vertical speed, behind the winner, top % overall and in the category,
  the share that finished (`lib/expression.mjs`). Core has the races
  template (`tables/races.yaml`); a blog's own `tables/<name>.yaml` adds
  one or replaces it. Every value is checked at build time, a mistake
  says which post and key (`lib/data-table.mjs`). The columns marked
  `fact: true` are in the post's fact box too. Issue #1 has the reasons.
- **Unlisted posts.** `listed: false` in a post's front matter: it has its
  page and is in the tables, but isn't on the front page, in the feed or
  in the tags, like a race only planned or declined (`lib/content.mjs`).
- **Wider pages.** `width:` in a post's or page's front matter: `4xl`,
  `5xl`, `6xl`, `7xl` or `full`, Tailwind's container sizes; without it,
  `3xl` as before (`lib/width.mjs`). Every theme makes room: its frame
  steps aside, the sidebar stays.
- Links in a table that sorts and filters look like links.

## v0.17.0 - 2026-12-06

- **Show the source.** With `show-source: true` in site.yaml (off by
  default), a post has a **Show the source** button under its tags: it
  opens the post's Markdown as written, front matter included, next to
  the post it makes (its facts and its story), full screen like a photo,
  one above the other on a phone (`app/components/post-source.gts`). The
  Markdown is coloured by Shiki, the highlighter of VS Code, with its
  GitHub dark colours (`app/content/source.ts`). Both sides scroll
  together: each block of the story knows the line of the Markdown it
  starts on (`data-source-line`, `lib/markdown.mjs`), and either side
  scrolled, the other follows to the same place. Shiki and a post's
  Markdown load only when a reader opens it; without the setting, neither
  the Markdown nor the line numbers are in the build.

## v0.16.0 - 2026-12-05

- **Tables that sort and filter.** A comment on the line above a table in
  a post turns it on, per table: `<!-- sort -->`, `<!-- filter -->` or
  `<!-- sort filter -->` (`lib/table.mjs`). Obsidian, GitHub and the feed
  don't show it, and a table without one stays as it is. The table is
  Frontile's Table (`app/components/smart-table.gts`). With `sort`, a click
  on a column's name sorts by it, the highest first, again the other way,
  a third time back as written: dates (2026-12-05, 5.12.2026, 5 December 2026) as dates, numbers (CHF 1,249, 2'548 m, 3.5, 2,5, 5:36) as numbers,
  anything else alphabetically, "Item 2" before "Item 10", empty cells
  and dashes last. With `filter`, a **Filter** button shows, one line per
  column, the values of the columns where they repeat (✅, ❌,
  "Everyone"), to click: several in a column show the rows with any of
  them, several columns the rows that match each, "3 of 7" and "Show all"
  while filtering. A footnote mark is not part of a value (❓¹ is ❓). A
  row stays on one line, a wide table scrolls sideways
  (`app/content/smart-table.ts`).

## v0.15.4 - 2026-12-05

- **A minus in a tag stays a minus.** A tag's name splits its id into
  words only at a dash between two words: one at the start or end of a
  word is kept, so `t-grade/t6-` reads "T6-", apart from `t-grade/t6`
  ("T6"), in the post, the sidebar's filters and the feed. Before, every
  dash became a space and "T6-" came out as "T6 ". `trail-running` is still
  "Trail Running" (`lib/tag-name.mjs`). A name in the blog's
  `languages/*.yaml` still wins for any tag.

## v0.15.3 - 2026-11-28

- **An app installed on a phone updates itself after a deploy.** The site
  looks for a new version each time it comes back to the screen (and every
  hour while it's open), and reloads once the new version has taken over.
  Before, an app on an iPhone's home screen, resumed rather than loaded,
  kept showing the old deploy (`app/service-worker.ts`, which replaces
  VitePWA's `registerSW.js`).

## v0.15.2 - 2026-11-26

- Tilted before the map has loaded, its terrain says it's loading (a test
  waited for it and failed on a slow network).

## v0.15.1 - 2026-11-26

- The build's checks of a blog: swisstopo only fails it where a route
  opens on it, not where a post names it, and a blog may have a single
  route (v0.15.0 failed Bella's build).

## v0.15.0 - 2026-11-26

- **Several routes in a post**: `route.gpx`, or numbered like the
  gallery's photos (`01 - route.gpx`, `02 - route.gpx`, …), one a day.
  All on one map, each in its theme colour (route 1 in `colour-2`, then
  up); `colour-1` stays the accent (play, the spot, the photo shown).
- **One altitude profile for all of them**, end to end, each stretch in
  its route's colour. A click on a stretch zooms the profile and the map
  in on that route; "All the routes" goes back. Its ticks space
  themselves out on long ones.
- **Photos matched to their route by time**: the GPS's time, or the
  camera's set right by the gallery's other photos, against the GPX's;
  by place when there are no times. Each stands on the profile where it
  was at that time, and with several routes has a ring of its route's
  colour in the gallery.
- **The map is OpenStreetMap, worldwide**, with the relief of the AWS
  Terrain Tiles in 3D: the map and terrain of winds.mobi, instead of
  swisstopo's (Switzerland only). The route's link goes to
  openstreetmap.org; the swisstopo terrain plugins are gone.
- The map fits a route above the profile, with room for the photos'
  pins; its photo bubbles are smaller; the button to enlarge it is under
  the switches.
- **The gallery is in rows**, read left to right in its order, each photo
  in its own shape, instead of columns (which read down).
- The facts have one "Route" row: each route's GPX to download, with a dot
  of its colour; no map.geo.admin.ch link.
- Built files have no spaces in their names (`01-route-….gpx`).

## v0.14.0 - 2026-11-26

- **Every theme has seven colours of its own**, `colour-1` … `colour-7`,
  each in Tailwind's shades 50 … 950 (`bg-colour-3-200`), in
  `app/themes/<theme>/colours.css`: alps glacier, pine, gentian,
  alpenrose, sunset, larch, lake; basecamp faded like old print; night
  bright on the dark, its shades the other way round. The first is the
  colour of links, buttons and highlights; the others tell things apart.
- **A blog's own colours**: `colours:` in site.yaml, up to seven, over
  the theme's in every theme, their shades made at build time into the
  stylesheet.
- **Breaking**: `colour:` in site.yaml is gone, the build stops on it. To
  keep a blog's colour, write it as the first of `colours:`
  (`colours: ["#ff1493"]`). The `accent-*` classes are now `colour-1-*`.

## v0.13.3 - 2026-11-26

- The altitude profile has a faint tick every 5 km, its distance at the
  foot.
- A photo's pin on the map no longer grows under the mouse.

## v0.13.2 - 2026-11-26

- **The profile's photos are pins like the map's**, the tip on the relief
  where each was taken, in room kept above the highest point; the spot's
  dot stays over them. Hovering a pin does nothing to it, and the spot's
  numbers are only the numbers.
- A click on the profile no longer moves where the walk goes on from.

## v0.13.1 - 2026-11-25

- **The gallery's arrows on a phone too**: in the full-screen photo they
  sit over the photo's edges, on a dark round so they show on any photo
  (from 640 px wide they stay beside it, as before). A swipe no longer
  changes the photo: the arrows (or ← →) do.

## v0.13.0 - 2026-11-25

- **The title goes into the mountains** (alps): scrolled past, a post's
  or page's title shrinks and rises into the band over the page, in the
  place of the section's name, which rises out. No strip of its own under
  the band any more, so more of the post shows.
- The altitude profile's highest and lowest altitude are in the relief's
  corners, not in a column beside it, so the relief is wider.

## v0.12.0 - 2026-11-25

- **The altitude profile under the map**, like the relief under a route
  on Strava, for a GPX with elevations: the highest and lowest point
  beside it, the photos taken within 150 m of the track standing on it
  (a click opens one). Hovered (or touched), it tells the altitude there,
  how far it is from the start and to the end, how much is climbed and
  still to climb, and a walker on the map stands on that spot.
- **Walk the route**: ▶ walks the walker along the route, the map
  following it, the part walked tinted in the blog's colour; a click on
  the profile is where the walk goes on from, a drag of the map pauses it.
- An "Altitude" switch hides the profile, kept in the address
  (`hide=profile`). The track for the map keeps each point's elevation
  (lib/route.mjs).

## v0.11.1 - 2026-11-25

- **A link to a photo or the map opens it again**: opened straight from
  the address, a lightbox stayed shut on the built site (its focus trap
  ran while the app attached to the prerendered page). It now opens just
  after.
- **One map, moved into its lightbox and back**: enlarging the map, or
  going from the map to a photo and back, no longer draws a second map
  and loads its tiles and terrain again. Tilted, the map shows the
  terrain from the first click.

## v0.11.0 - 2026-11-25

- **A photo on the map is a bubble on a pin**: the pin's tip is where it
  was taken, the photo above it, so it no longer hides the place. In 3D
  the pin stands upright on the terrain. Under the mouse the bubble
  grows up from the tip; the photo shown from the gallery has its ring
  and its pin in the blog's colour.

## v0.10.0 - 2026-11-25

- **3D maps**: the 3D button under the zoom tilts the map and stands it
  on swisstopo's terrain (its open quantized mesh at 3d.geo.admin.ch,
  through maplibre-gl-3dtiles-terrain); 2D lays it flat and north up
  again. Dragging tilts it too. The terrain only loads once a map is
  tilted; without it the map stays flat.
- **MapLibre instead of Leaflet** for every map: the post's, its
  lightbox's and a GPX in the text. The track and the points are layers
  of the map, a point's name and altitude a tooltip; the photos stay
  round photos on it.
- **The address keeps the angle**: `pitch` and `bearing` next to `lat`,
  `lng` and `zoom`, now in MapLibre's zoom levels (one less than
  Leaflet's). Only a move by hand changes it, so a post's address stays
  clean until then.
- **The map loads as it's about to be seen**: MapLibre is bigger than
  Leaflet (about 460 KB against 44 KB, gzipped), so a post shows and
  scrolls first.
- **On the page, the wheel and one finger scroll past the map**; Ctrl
  and the wheel, or two fingers, move it. In the lightbox, they move it.
- **The enlarge button stands on its own**, top right, above the
  switches.
- Without WebGL, the link to the route on map.geo.admin.ch stays.
- The tests draw the maps with WebGL in software (testem.cjs).

## v0.9.0 - 2026-11-25

- **The cover is in the gallery**: a post's cover is its gallery's first
  photo, its alt text the caption, then the `gallery` folder's. With GPS
  it's on the route's map too. A post with a cover and no gallery folder
  has a gallery of one. The RSS feed's gallery is the same.

## v0.8.1 - 2026-11-25

- **`pnpm test:output` checks the build where `cowtent build` writes
  it**: `dist` in the folder it runs from, so `pnpm build && pnpm
test:output` passes without setting `BLOG_OUT`.

## v0.8.0 - 2026-11-25

- **A photo on the map**: the full-screen photo has "Show on the map"
  next to its close button, for a photo with GPS. It opens the map in its
  lightbox, close to where the photo was taken, the photo ringed in the
  blog's colour. A photo on the map opens it full screen again.
- **The map in a lightbox**, like the photos: the button under the zoom
  opens it large over the page, where the scroll wheel zooms it. Esc,
  the close button or a click beside it closes it. One lightbox at a
  time: a photo's and the map's take each other's place.
- **Both lightboxes are Frontile's Overlay**: the focus stays in them and
  comes back, the page doesn't scroll behind them.
- **Switches on the map** for the route, the photos and the points, each
  only when the map has it.
- **The map and its lightbox are one**: moving, zooming, a photo ringed
  or a switch on one is the same on the other.
- **The address keeps it**: `lat`, `lng`, `zoom`, `photo`, `view` and
  `hide`, so a link or a reload shows the same map, photo and lightbox.
  Back closes a lightbox; moving the map isn't a step back.
- **The route's links are in the facts**: the GPX to download and
  map.geo.admin.ch are the last row, no longer under the map.
- **On a phone** the map is half as tall again, its photos smaller, and a
  tap doesn't leave one big.

## v0.7.0 - 2026-11-24

- **A post's `route.gpx` is its map**, by itself: the file named exactly
  that next to `index.md` is drawn above the gallery, with the post's
  points and the gallery's photos on it, the download and
  map.geo.admin.ch under it. The feed links to both.
- **A GPX in the text** (`![The way to the hut](./hut.gpx)`) is still a
  map where it stands, of only its track.

## v0.6.1 - 2026-11-23

- **The build doesn't stop on a photo's GPS** on Node 24: the photos are
  read before their GPS is, so no file is left open.

## v0.6.0 - 2026-11-23

- **A route is on the blog's own map** of swisstopo's tiles, no longer
  swisstopo's viewer in a frame: the track in red, the scroll wheel
  scrolling the page. Under it the download and a link to the route on
  map.geo.admin.ch, which is also what a reader without JavaScript and
  the feed get.
- **The points of the facts on the map**: a point with `latitude` and
  `longitude` is a dot with its name and altitude.
- **The gallery's photos on the map**: every photo with GPS in its EXIF is
  a small round photo where it was taken, and opens in the gallery. The
  photos the blog serves don't keep the GPS.

## v0.5.0 - 2026-11-23

- **alps: the title of a post or page stays at the top** under the band
  while the page scrolls, smaller once it's there, on the page's
  background across the whole width with a thin line under it. Where the
  browser can't tie an animation to the scroll, it stays full size.
- **alps: a page's band says what the menu calls it**, "About me" over a
  page titled with a name; a page that isn't in the menu has its title
  there, as before.

## v0.4.1 - 2026-11-23

- **On Vercel and Render too, the blog knows its address** without `url:`
  in site.yaml: Vercel's production domain (its own domain once it has
  one), Render's onrender.com address. Cloudflare Pages doesn't give a
  build its production address, so a blog there writes `url:`.

## v0.4.0 - 2026-11-23

- **The host settings come with the build**: every page has its
  Content-Security-Policy as a `<meta>`, with the hashes of its own inline
  scripts, which every host applies, GitHub Pages too; and `dist/_headers`
  caches the assets forever and lets the swisstopo map load a GPX, for
  Netlify and Cloudflare. A blog's `netlify.toml` is down to
  `command = "pnpm build"` and `publish = "dist"`.
- **On Netlify, the blog knows its address** without `url:` in
  site.yaml: Netlify's primary one, its own domain once it has one, for
  the feed and the links that get shared
- A blog builds with `pnpm update cowtent-core && cowtent build`, so a
  host that keeps `node_modules` between builds still gets the newest
  cowtent-core.

## v0.3.1 - 2026-11-23

- **`-` after a gallery photo's number and a cover's `cover`**, easier
  to read than a space: `gallery/01 - The view.jpg`,
  `cover - The ridge at dawn.jpg`. Only the first `-` counts, so a
  caption can have its own. A space alone still works, so older names
  keep their order and captions.

## v0.3.0 - 2026-11-23

- **The cover is a file name**: the photo named `cover` next to a post's or
  page's `index.md`, in any case and any photo format (`.jpg`, `.jpeg`,
  `.png`, `.webp`, `.avif`), is its cover. The rest of the name is its alt
  text, like a gallery photo's caption: `cover The ridge at dawn.jpg`.
  `image:` in the front matter is gone, and a build that still has it
  fails with a note to rename the photo.

## v0.2.0 - 2026-11-23

- **Themes are templates**: each theme is a folder in `app/themes/` with
  its own layout and front-page list as `.gts`, built from shared
  components, without any CSS: its fonts and colours are classes of its
  layout too. A visitor's own theme (`theme-switcher: true`) takes over
  the page as soon as the app has started.
- **basecamp** is an old camping poster: Rokkitt and Bitter on cream
  paper, 70s sunset stripes under the name, cards as stickers with a dark
  edge and a hard shadow set further off: the posts' in the blog's colour,
  the sidebar's in mustard
- **alps** lists the posts one a row, the photo on the left, the tags at
  the bottom
- **Filters on the front page**: after a post's tags, the filters its facts
  put it in (rating, altitude gain, distance, time, gradient) as chips in
  their sidebar colours, each a link to the front page filtered by it
- **Screenshots** in the README, of the dummy blog of the tests: the front
  page in each theme. `pnpm screenshots` makes them anew.

## v0.1.0 - 2026-11-23

The first version of cowtent-core: a blog's folder of Markdown and YAML
built into a prerendered static site.

- **Posts and pages** in Markdown, with a cover photo, inline photos and a
  gallery from the post's `gallery` folder (file names as captions, a
  leading number for the order) with a full-screen viewer; photos resized
  and encoded at build time; links to other posts and pages written as
  their files (`../<id>/index.md`), so they work in Obsidian too; drafts
  with `published: false`
- **Facts** of a trip (date, location, grade, points, distance, ascent,
  time, rating) as a table at the start of a post
- **Checklists** written like Obsidian's (`- [+]`, `- [-]`, `- [?]`...),
  shown with badges
- **GPX routes** embedded on the swisstopo map with a download link
- **Tags** in groups and **filters** made from the facts (rating, altitude
  gain, distance, time, gradient) narrowing the front page
- **Themes**: `alps`, `basecamp` and `night`, each with its own layout,
  and an optional theme switcher for visitors
- **Languages**: English and German, any word reworded by the blog
- An **RSS feed**, an installable app with offline pages, a menu for
  phones
- Runs at the root of a host or under a path; `cowtent start` and
  `cowtent build`
