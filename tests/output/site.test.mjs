// Checks the production build of a blog (cowtent build): every list,
// post and page was prerendered with its content, and the feed exists.
//
// Runs at the end of cowtent build, against the blog it built.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { homeOf, isListed, readAll } from '../../lib/content.mjs';
import { readSite } from '../../lib/site.mjs';
import {
  coverFile,
  galleryFiles,
  mapFiles,
  readSections,
  sectionOfPost,
} from '../../lib/views.mjs';

const root = resolve(process.env.BLOG_CONTENT ?? '.');
// Where `cowtent build` writes it (bin/cowtent.mjs): dist where it was run
const dist = resolve(process.env.BLOG_OUT ?? 'dist');
const site = readSite(root);
const sections = readSections(root);
const home = homeOf(site, sections);

const escape = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function page(url) {
  const file = join(dist, url, 'index.html');

  assert.ok(existsSync(file), `${url} was not prerendered`);

  return readFileSync(file, 'utf8');
}

function titleOf(html) {
  return html.match(/<title>([^<]*)<\/title>/)?.[1];
}

const posts = readAll(root, 'posts');
// listed: false has its page, but isn't in the feed
const listed = posts.filter((post) => isListed(post, post.path));
// Its page's address, and its folder's view
const path = (post) => `/${post.section}/${post.id}`;
const viewOf = (post) => sectionOfPost(sections, post).post;

test("the address opens the home, its folder's first list", () => {
  const html = page('/');
  const section = sections.find((one) => one.id === home);

  if (section.page) return;

  const list = section.lists[0];
  const own = posts.filter((post) => post.section === home);

  assert.match(
    html,
    new RegExp(`data-page-width="${list.width ?? 'md'}"`),
    'its width, md the default',
  );
  if (list.settings.as !== 'list') return;

  // The list's cards of its first page, prerendered (as: list,
  // app/components/view-block.gts): the newest, as many as its per-page:
  const perPage = list.settings['per-page'];
  const first = [...own]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, perPage ?? own.length);

  for (const post of posts) {
    assert.equal(
      new RegExp(`data-test-post="${post.id}"`).test(html),
      first.includes(post),
      post.id,
    );
  }
  assert.equal(
    /smart-table-pages/.test(html),
    first.length < own.length,
    'a pager when there are more',
  );
});

for (const post of posts) {
  test(`post ${post.id}`, () => {
    const html = page(path(post));

    assert.equal(titleOf(html), escape(`${post.title} - ${site.title}`));
    assert.match(
      html,
      new RegExp(`<link rel="canonical" href="[^"]*${path(post)}">`),
      'its address',
    );
    assert.match(html, /class="prose/);
    // Photos are resized (lib/vite-plugin-blog.mjs, app/content/photo.ts)
    assert.doesNotMatch(html, /<img[^>]*src="\.\//, 'unbundled photo');
    if (/<img[^>]*loading="lazy"/.test(html)) {
      assert.match(html, /srcset="[^"]*480w/, 'photos without srcset');
    }
    assert.match(html, /<meta property="og:title"/);
    // Link previews: the cover's 960 px AVIF, its view's cover:
    if (coverFile(viewOf(post), dirname(post.path))) {
      assert.match(
        html,
        /<meta property="og:image" content="[^"]+-960w-[^"]+\.avif"/,
      );
    }

    // The front matter's facts, as a table before the story: its date
    // first, then every key but the post's own (lib/facts.mjs)
    assert.match(html, /data-test-facts/, 'facts table');

    // Its view's gallery:, each photo a link to its largest AVIF
    // (1440 px, or less for a smaller original)
    const gallery = galleryFiles(viewOf(post), dirname(post.path));
    const links = html.match(/<a [^>]*data-test-gallery-photo[^>]*>/g) ?? [];

    assert.equal(links.length, gallery.length, 'gallery photos');
    for (const link of links) {
      assert.match(
        link,
        new RegExp(`href="${site.base}assets/[^"]+-\\d+w-[^"]+\\.avif"`),
      );
    }

    assert.doesNotMatch(html, /href="\/author\//, 'no author byline');
  });
}

test('drafts are left out', () => {
  const rss = readFileSync(join(dist, 'rss.xml'), 'utf8');

  for (const draft of readAll(root, 'posts', { drafts: true }).filter(
    (post) => post.published === false,
  )) {
    assert.ok(
      !existsSync(join(dist, draft.section, draft.id)),
      `${draft.id} prerendered`,
    );
    assert.ok(!rss.includes(`/${draft.id}<`), `${draft.id} in the feed`);
  }
});

// Each folder's lists and its page, its first at /<folder>, the home's
// at / (lib/content.mjs)
for (const section of sections) {
  const at = (name) =>
    name === undefined || name === section.lists?.[0]?.name
      ? section.id === home
        ? '/'
        : `/${section.id}`
      : `/${section.id}/${name}`;

  if (section.page) {
    const [{ title }] = readAll(root, 'pages').filter(
      (one) => one.id === section.id,
    );

    test(`page ${section.id}`, () => {
      assert.equal(titleOf(page(at())), escape(`${title} - ${site.title}`));
    });
    continue;
  }

  for (const list of section.lists) {
    test(`list ${section.id}/${list.name}`, () => {
      const html = page(at(list.name));

      // A SmartTable (a map's in one, for its Filter) or a graph's place
      // (app/components/view-block.gts)
      assert.equal(
        html.match(/class="smart-table |class="table-graph /g)?.length ?? 0,
        1,
        'its posts',
      );
      // A graph's charts are prerendered, their titles; their bars are
      // drawn in the browser
      if (html.includes('class="table-graph '))
        assert.match(
          html,
          /<figure[^>]*>\s*(?:<!--[^>]*-->\s*)*<figcaption[^>]*>(?:<!--[^>]*-->)*[^<]+[\s\S]*?<canvas/,
          'each chart its title and canvas',
        );
    });
  }
}

test('the RSS feed has every listed post: its title, excerpt, cover and link, no story', () => {
  const rss = readFileSync(join(dist, 'rss.xml'), 'utf8');

  for (const post of posts)
    assert.equal(
      rss.includes(`${path(post)}</link>`),
      listed.includes(post),
      post.id,
    );

  for (const post of listed)
    if (post.excerpt)
      assert.ok(
        rss.includes(`<description><![CDATA[${post.excerpt}]]></description>`),
        `${post.id}: its excerpt`,
      );

  assert.doesNotMatch(rss, /<content:encoded>/, 'no story in the feed');
  assert.doesNotMatch(rss, /__(ASSET|PHOTO)_\d+__/);
  assert.match(
    rss,
    /<enclosure url="https?:\/\/[^"]+-960w-[^"]+\.avif" [^>]*type="image\/avif"/,
  );
});

test('every link and file of the site is under its base path', () => {
  // On https://blog.example.com/trips the site is everything under /trips/
  for (const url of ['/', path(posts[0]), '/404']) {
    const html =
      url === '/404' ? readFileSync(join(dist, '404.html'), 'utf8') : page(url);
    const paths = [
      ...html.matchAll(/(?:href|src|srcset|content)="(\/[^"]*)"/g),
    ].map(([, path]) => path);

    assert.ok(paths.length > 5, `${url} has links`);
    for (const path of paths) {
      assert.ok(path.startsWith(site.base), `${url}: ${path}`);
    }
  }
});

test("the stylesheet has Frontile's classes, for the mobile menu", () => {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const href = html.match(/href="[^"]*?(assets\/main-[^"]+\.css)"/)?.[1];
  assert.ok(href, 'the index links the stylesheet');

  // Without them the drawer opens unstyled, off screen and below the page
  const css = readFileSync(join(dist, href), 'utf8');
  for (const name of ['.fixed{', '.inset-0{', '.drawer--horizontal-sm']) {
    assert.ok(css.includes(name), `${name} is in the stylesheet`);
  }
});

test('every map is OpenStreetMap, worldwide: no swisstopo left', () => {
  const pages = posts.map((post) => page(path(post))).join('');

  // A post's own text may name or link swisstopo; no route opens on it
  assert.doesNotMatch(pages, /geo\.admin\.ch\/[^"]*layers=/);
  assert.doesNotMatch(
    pages.match(/Content-Security-Policy" content="([^"]+)"/)?.[1] ?? '',
    /geo\.admin\.ch|swisstopo/,
  );
});

test("a post's routes are its map", () => {
  for (const post of posts) {
    const own = mapFiles(viewOf(post), dirname(post.path));

    assert.equal(
      page(path(post)).includes('data-test-route'),
      own.length > 0,
      `${post.id}: a map only with routes`,
    );
  }
});

test('the site installs as an app, with icons that exist', () => {
  const manifest = JSON.parse(
    readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'),
  );

  assert.equal(manifest.name, site.title);
  assert.equal(manifest.short_name, site.shortTitle);
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some((icon) => icon.purpose === 'maskable'));

  assert.equal(manifest.start_url, site.base);
  for (const icon of manifest.icons)
    assert.ok(existsSync(join(dist, icon.src)), icon.src);

  // Every page, not only the front page: a post can be the first one opened
  for (const html of [page('/'), page(path(posts[0]))]) {
    assert.ok(
      html.includes(
        `<link rel="manifest" href="${site.base}manifest.webmanifest">`,
      ),
    );
    assert.ok(
      html.includes(
        `<link rel="apple-touch-icon" href="${site.base}apple-touch-icon-180x180.png">`,
      ),
    );
    // The app registers the service worker itself (app/service-worker.ts)
    assert.doesNotMatch(html, /registerSW\.js/);
  }

  assert.ok(existsSync(join(dist, 'apple-touch-icon-180x180.png')));
});

test('the service worker precaches every prerendered page', () => {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8');

  for (const post of posts)
    assert.ok(sw.includes(`url:"${path(post).slice(1)}/index.html"`), post.id);

  assert.doesNotMatch(sw, /\.woff2"/, 'precaches fonts the site does not use');
  assert.doesNotMatch(sw, /url:"gpx\//);
  // A new deploy takes over the open pages (app/service-worker.ts reloads them)
  assert.match(sw, /skipWaiting\(\)/);
  assert.match(sw, /clientsClaim\(\)/);
});

test('GitHub Pages has a page for unknown URLs', () => {
  assert.ok(existsSync(join(dist, '404.html')));
  assert.ok(!existsSync(join(dist, '404')), 'a /404 page');
});

test('every page has its Content-Security-Policy, which allows its inline scripts', () => {
  const pages = readdirSync(dist, { recursive: true }).filter((file) =>
    file.endsWith('.html'),
  );

  assert.ok(pages.length > 1);

  for (const file of pages) {
    const html = readFileSync(join(dist, file), 'utf8');
    const policy = html.match(
      /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/,
    )?.[1];

    assert.ok(policy, `${file} has no policy`);
    assert.ok(
      html.indexOf(policy) < html.indexOf('<script'),
      `${file}: the policy comes after a script`,
    );

    for (const [, code] of html.matchAll(
      /<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g,
    )) {
      const hash = createHash('sha256').update(code).digest('base64');

      assert.ok(policy.includes(`'sha256-${hash}'`), `${file}: ${code}`);
    }
  }
});

test('Netlify and Cloudflare get the headers of the assets', () => {
  assert.match(
    readFileSync(join(dist, '_headers'), 'utf8'),
    /^\/assets\/\*\n(?: {2}.*\n)* {2}Access-Control-Allow-Origin: \*$/m,
  );
});
