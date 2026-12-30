import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';

import { Feed } from 'feed';

import {
  CORE_PAGES,
  detailPagesOf,
  homeViewOf,
  idOf,
  isListed,
  isPublished,
  readAll,
  viewNamesOf,
} from './content.mjs';
import { coloursCss } from './colours.mjs';
import { coverOf, isCoverPhoto } from './cover.mjs';
import {
  ADVENTURE,
  coverFile,
  galleryFiles,
  isDetail,
  mapFiles,
  readSpec,
  viewDataOf,
  readViews,
  renderTable,
  valuesOf,
  viewsOf,
} from './views.mjs';
import { factLimits } from './fact-limits.mjs';
import { factsOf as detailOf, factsTable } from './facts.mjs';
import { readWidth } from './width.mjs';
import { exifOf, galleryOrder, photoName, photosTimes } from './gallery.mjs';
import { tagName } from './language.mjs';
import { readMeta, renderFeed, renderTemplate } from './markdown.mjs';
import {
  mapUrl,
  nearestRoute,
  pointAtTime,
  routeAtTime,
  timeSpanOf,
  trackOf,
} from './route.mjs';

/**
 * Lets the app import the Markdown under content/:
 *
 *   content/posts/a/index.md?meta → the front matter and the excerpt
 *   content/posts/a/index.md      → the rendered HTML
 *
 * The two are separate so that the front page does not download every post.
 *
 * Files the Markdown points to with a relative path become imports, so Vite
 * fingerprints and copies them. Photos (`![](./01.jpg)`, the cover) are
 * imported with `?responsive`: @responsive-image/vite-plugin resizes them,
 * `<img>`s in the HTML get a srcset (app/content/photo.ts), and the cover
 * (lib/cover.mjs) is the `cover` export of the meta module, `{ photo, alt }`
 * for <ResponsiveImage>. The photos in a post's
 * gallery folder (lib/gallery.mjs) are the `gallery` export of its HTML
 * module, so they load with it.
 *
 * Drafts (`published: false`) are empty modules in a build, so neither their
 * text nor their photos end up in dist/.
 *
 * Also writes /rss.xml.
 */
export const SITE_MODULE = 'virtual:blog-site';
const RESOLVED_SITE_MODULE = '\0' + SITE_MODULE;
// The limits of the sidebar's filters of the facts (lib/fact-limits.mjs)
const LIMITS_MODULE = 'virtual:blog-limits';
const RESOLVED_LIMITS_MODULE = '\0' + LIMITS_MODULE;
// The sidebar photo, site/cover - <alt text>.jpg, resized like any other;
// none without one
export const COVER_MODULE = 'virtual:blog-cover';
const RESOLVED_COVER_MODULE = '\0' + COVER_MODULE;
// The blog's own colours (colours: in site/index.yaml), a stylesheet after the
// app's (app/app.ts)
export const COLOURS_MODULE = 'virtual:blog-colours.css';
const RESOLVED_COLOURS_MODULE = '\0' + COLOURS_MODULE;

/**
 * `content` is the folder of the blog (absolute), `site` its settings
 * (lib/site.mjs), `language` its words (lib/language.mjs), `base` where it
 * starts on its host (/ or /blog/). The app imports the settings and the
 * words from `virtual:blog-site`.
 */
export function blog({ site, content, language, base }) {
  // A page of the site from its path in the app: /blog/<id> on the site,
  // the whole URL in the feed
  const pageLink = (path) => `${base}${path}`;
  const feedLink = (path) => `${site.host}/${path}`;

  // The views of posts, core's and the blog's (lib/views.mjs), read
  // again by the dev server when one changes
  let templates = readViews(content);
  const views = join(content, 'views');

  let root;
  let command;
  // content/posts/a/cover.jpg → the reference of its 960px AVIF, for the feed
  const feedPhotos = new Map();

  function inContent(path) {
    return (
      path.startsWith(content + sep) &&
      !path.slice(content.length).includes(`${sep}node_modules${sep}`)
    );
  }

  function isContent(path) {
    return (
      path.endsWith('.md') &&
      (inContent(path) || path.startsWith(CORE_PAGES + sep))
    );
  }

  return {
    name: 'blog',
    enforce: 'pre',

    configResolved(config) {
      root = config.root;
      command = config.command;
    },

    // A photo or a route added to or taken out of a post, or a cover,
    // changes the post or page
    configureServer(server) {
      server.watcher.add(content);
      server.watcher.on('all', (event, file) => {
        // A view, or what a field is (site/data.yaml), says how every
        // post's facts and every view block look: all of them anew, or the
        // mistake on the page
        if (
          /\.yaml$/.test(file) &&
          [views, join(content, 'site')].some((dir) =>
            file.startsWith(dir + sep),
          )
        ) {
          try {
            templates = readViews(content);
          } catch (error) {
            server.ws.send({
              type: 'error',
              err: { message: error.message, stack: '' },
            });
            return;
          }
          server.moduleGraph.invalidateAll();
          server.ws.send({ type: 'full-reload' });
          return;
        }
        if (!['add', 'unlink'].includes(event)) return;

        // The post the file is of, in any of its folders (gallery/,
        // routes/); a page's or the sidebar's cover
        const folder =
          (/\.(gpx|jpe?g|png|webp|avif)$/i.test(file) && postFolderOf(file)) ||
          (isCoverPhoto(file) && dirname(file));

        if (!folder || !inContent(folder)) return;

        const post = join(folder, 'index.md');

        for (const module of server.moduleGraph.getModulesByFile(post) ?? [])
          server.moduleGraph.invalidateModule(module);

        server.ws.send({ type: 'full-reload' });
      });
    },

    resolveId(id, importer) {
      // A page's template, next to its index.md (load, below)
      if (id === './index.md.gjs' && importer && isContent(importer)) {
        return `${importer}.gjs`;
      }
      if (id === SITE_MODULE) return RESOLVED_SITE_MODULE;
      if (id === LIMITS_MODULE) return RESOLVED_LIMITS_MODULE;
      if (id === COLOURS_MODULE) return RESOLVED_COLOURS_MODULE;
      // The sidebar photo, resized like any other
      // The photo itself, resolved here: an import of it from a virtual
      // module isn't resolved by the dev server
      if (id === COVER_MODULE) {
        const dir = join(content, 'site');
        const cover = existsSync(dir) ? coverOf(dir) : undefined;

        return cover
          ? `${join(dir, cover.src)}?responsive`
          : RESOLVED_COVER_MODULE;
      }
    },

    // The blog's name and base in every page, before the app boots
    transformIndexHtml(html) {
      return html
        .replace('__BLOG_TITLE__', escapeHtml(site.title))
        .replace('__BLOG_BASE__', base);
    },

    async load(id) {
      if (id === RESOLVED_COLOURS_MODULE) return coloursCss(site.colours);

      // No sidebar photo
      if (id === RESOLVED_COVER_MODULE) {
        return { code: 'export default undefined;', moduleType: 'js' };
      }

      // From the facts of the posts on the front page, again when one
      // changes
      if (id === RESOLVED_LIMITS_MODULE) {
        const posts = readAll(content, 'posts', {
          drafts: command !== 'build',
        }).filter((post) => isListed(post, post.path));

        for (const post of posts) this.addWatchFile(post.path);

        return {
          code: `export default ${JSON.stringify(factLimits(posts.map((post) => post.facts)))};`,
          moduleType: 'js',
        };
      }

      if (id === RESOLVED_SITE_MODULE) {
        return {
          code: [
            `export default ${JSON.stringify(site)};`,
            `export const language = ${JSON.stringify({ locale: language.locale, messages: language.messages })};`,
          ].join('\n'),
          moduleType: 'js',
        };
      }

      // A post's or page's story as the template of a component
      // (lib/template.mjs): its view blocks ViewBlocks, its links to posts
      // and pages LinkTos, its photos and files imported
      if (id.endsWith('.md.gjs') && isContent(id.slice(0, -'.gjs'.length))) {
        const path = id.slice(0, -'.gjs'.length);

        this.addWatchFile(path);

        const assets = [];
        const photos = [];
        const view = viewOf(content, templates, language, {
          path,
          drafts: command !== 'build',
          watch: (file) => this.addWatchFile(file),
        });
        const { template, views } = await renderTemplate(
          await readFile(path, 'utf8'),
          {
            resolveAsset: (url) => `__ASSET_${assets.push(url) - 1}__`,
            resolveImage: (url) => `__PHOTO_${photos.push(url) - 1}__`,
            link: pageLink,
            language,
            readAsset: (url) => readFileSync(join(dirname(path), url), 'utf8'),
            sourceLines: site.showSource,
            view,
          },
        );

        return {
          code: [
            `import { array } from '@ember/helper';`,
            `import { LinkTo } from '@ember/routing';`,
            `import { ViewBlock } from '/app/components/view-block.gts';`,
            `import { photoImage } from '/app/content/photo.ts';`,
            ...assets.map(
              (url, n) => `import asset${n} from ${JSON.stringify(url)};`,
            ),
            ...photos.map(
              (url, n) =>
                `import photo${n} from ${JSON.stringify(`${url}?responsive`)};`,
            ),
            ...photos.map((_, n) => `const img${n} = photoImage(photo${n});`),
            ...views.map(
              (data, n) => `const view${n} = ${JSON.stringify(data)};`,
            ),
            `<template>${template}</template>`,
          ].join('\n'),
          moduleType: 'js',
        };
      }

      const [path, query] = id.split('?');

      if (!isContent(path)) return;

      this.addWatchFile(path);

      const source = await readFile(path, 'utf8');

      if (command === 'build' && !isPublished(readMeta(source), path)) {
        return {
          code:
            query === 'meta'
              ? 'export default null;\nexport const cover = undefined;\nexport const covers = {};'
              : 'export default undefined;\nexport const galleries = {};\nexport const maps = {};',
          moduleType: 'js',
        };
      }

      const assets = [];
      const photos = [];
      // Each photo imported once
      const photoIndex = new Map();
      const photo = (url) => {
        if (!photoIndex.has(url)) photoIndex.set(url, photos.push(url) - 1);

        return `photo${photoIndex.get(url)}`;
      };
      const imports = () => [
        ...assets.map(
          (url, index) => `import asset${index} from ${JSON.stringify(url)};`,
        ),
        ...photos.map(
          (url, index) =>
            `import photo${index} from ${JSON.stringify(`${url}?responsive`)};`,
        ),
      ];

      // The Markdown itself, for "Show the source" next to the post
      // (app/components/post-source.gts), only with show-source: true
      if (query === 'source') {
        return {
          code: `export default ${JSON.stringify(site.showSource ? source : '')};`,
          moduleType: 'js',
        };
      }

      if (query === 'meta') {
        const meta = { id: idOf(path), ...readMeta(source) };

        if (basename(dirname(dirname(path))) === 'pages') {
          // The home's title is a word of the language files, like core's
          if (meta.id === 'index') {
            meta.title ??= language.messages['pages.index.title'] ?? 'index';
          }
          // A page of a post each: the detail view it shows
          const detail = viewNamesOf(source)
            .map((name) => templates.get(name))
            .find(isDetail);

          if (detail) meta.detail = detail.name;
        }

        isListed(meta, path);
        readWidth(meta, path);

        // Its facts on each of its pages, /race/<id>: by each detail
        // view it's a post of, null where it has none there
        meta.views = viewFactsOf(meta, path, language, content, templates);
        // The adventure's: its numbers for the sidebar's filters, its rating
        meta.facts = meta.views[ADVENTURE] ?? undefined;
        if (meta.facts === undefined) delete meta.facts;

        if (meta.image !== undefined) {
          throw new Error(
            `${path}: \`image:\` is gone, name the photo "cover <alt text>.jpg" instead, next to index.md`,
          );
        }

        // A page's cover, next to its index.md (lib/cover.mjs); a post's
        // in each view of it with a cover: (files(), lib/views.mjs)
        const isPage = basename(dirname(dirname(path))) === 'pages';
        const cover = isPage ? coverOf(dirname(path)) : undefined;
        const covers = isPage
          ? []
          : viewsOf(templates, meta).flatMap((view) => {
              const file = coverFile(view, dirname(path));

              if (!file) return [];
              photoName(path, file.file);

              return [
                `${JSON.stringify(view.name)}: { photo: ${photo(`./${file.file}`)}, alt: ${JSON.stringify(file.description)} }`,
              ];
            });

        const coverCode = cover
          ? `{ photo: ${photo(cover.src)}, alt: ${JSON.stringify(cover.alt)} }`
          : 'undefined';

        return {
          code: [
            ...imports(),
            `export default ${JSON.stringify(meta)};`,
            `export const cover = ${coverCode};`,
            `export const covers = { ${covers.join(', ')} };`,
          ].join('\n'),
          moduleType: 'js',
        };
      }

      // URLs are only known once Vite has bundled the files,
      // so the module swaps placeholders for the imports at runtime.
      const resolveAsset = (url) => `__ASSET_${assets.push(url) - 1}__`;
      // The post's routes: the map above the gallery (app/components/route.gts)
      const routeOf = (name) => {
        const file = readFileSync(join(dirname(path), name), 'utf8');
        const url = resolveAsset(`./${name}`);

        return {
          track: trackOf(file),
          gpx: url,
          map: mapUrl(file),
          span: timeSpanOf(file),
          file,
        };
      };
      // On its page in each detail view, the GPX files of the view's
      // map: (files(), lib/route.mjs), each read once
      const meta = { id: idOf(path), ...readMeta(source) };
      const read = new Map();
      const maps = Object.fromEntries(
        viewsOf(templates, meta)
          .filter((view) => isDetail(view) && view.map !== undefined)
          .map((view) => [
            view.name,
            mapFiles(view, dirname(path)).map(({ file, description }) => {
              if (!read.has(file)) {
                read.set(file, { ...routeOf(file), description });
              }

              return read.get(file);
            }),
          ]),
      );
      // On its page in each detail view, the photos of the view's
      // gallery: in their order, each with where and when it was taken:
      // its pin on the view's map, and the route it belongs to, by its
      // time, or else the closest
      const galleries = {};

      for (const view of viewsOf(templates, meta)) {
        if (!isDetail(view) || view.gallery === undefined) continue;

        const routes = maps[view.name] ?? [];
        const gallery = await galleryOf(view, dirname(path));

        galleries[view.name] = gallery.map(({ src, caption, exif, time }) => {
          const { position } = exif;
          const route =
            (time === undefined
              ? null
              : routeAtTime(
                  routes.map(({ span }) => span),
                  time,
                )) ??
            (position
              ? nearestRoute(
                  routes.map(({ track }) => track),
                  position,
                )
              : null);
          // Where on its route it was at that time, for its place on the
          // profile
          const along =
            route !== null && time !== undefined
              ? pointAtTime(routes[route].file, time)
              : undefined;

          return `{ photo: ${photo(src)}, caption: ${JSON.stringify(caption)}, position: ${JSON.stringify(position ?? null)}, route: ${route ?? null}, along: ${JSON.stringify(along ?? null)} }`;
        });
      }

      for (const route of read.values()) {
        delete route.span;
        delete route.file;
      }

      return {
        code: [
          // Its story, the component of its template
          `export { default } from './index.md.gjs';`,
          ...imports(),
          `const assets = [${assets.map((_, index) => `asset${index}`).join(', ')}];`,
          `export const galleries = { ${Object.entries(galleries)
            .map(
              ([name, code]) => `${JSON.stringify(name)}: [${code.join(', ')}]`,
            )
            .join(', ')} };`,
          `export const maps = ${JSON.stringify(maps)};`,
          `for (const route of Object.values(maps).flat()) for (const key of ['gpx', 'map']) route[key] = route[key].replace(/__ASSET_(\\d+)__/g, (_, index) => assets[index]);`,
        ].join('\n'),
        moduleType: 'js',
      };
    },

    // @responsive-image/vite-plugin emits the resized files; remember which
    // one the feed should use. Its URLs are only known in generateBundle.
    transform: {
      order: 'post',
      handler(code, id) {
        const [path, query] = id.split('?');

        if (query !== 'responsive' || !inContent(path)) return;

        const match = code.match(
          /"?url"?:\s*"__VITE_ASSET__([\w$-]+)__"\s*,\s*"?width"?:\s*960\s*,\s*"?format"?:\s*["']avif["']/,
        );

        if (match)
          feedPhotos.set(relative(root, path).split(sep).join('/'), match[1]);
      },
    },

    async generateBundle(_options, bundle) {
      if (this.environment.name !== 'client') return;

      // content/posts/a/routes/route.gpx → assets/route-Bx3k.gpx
      // content/posts/a/01.jpg → assets/01-960w-Bx3k.avif
      const emitted = new Map();

      for (const output of Object.values(bundle)) {
        for (const original of output.originalFileNames ?? []) {
          emitted.set(original, output.fileName);
        }
      }

      for (const [original, reference] of feedPhotos) {
        emitted.set(original, this.getFileName(reference));
      }

      this.emitFile({
        type: 'asset',
        fileName: 'rss.xml',
        source: await renderRss(
          root,
          content,
          site,
          language,
          emitted,
          feedLink,
          templates,
        ),
      });

      this.emitFile({
        type: 'asset',
        fileName: 'robots.txt',
        source: 'User-agent: *\nDisallow:\n',
      });
      this.emitFile({
        type: 'asset',
        fileName: 'favicon.svg',
        source: readFileSync(faviconOf(content)),
      });
    },
  };
}

/**
 * The blog's own site/favicon.svg, or core's.
 */
export function faviconOf(content) {
  const own = join(content, 'site', 'favicon.svg');

  return existsSync(own)
    ? own
    : join(import.meta.dirname, '../site/favicon.svg');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * A post's fact boxes on its pages (lib/facts.mjs), by each detail view
 * it's a post of (adventure, race); null where it has no facts there.
 * Its values in every view it's a row of are checked here, on every
 * build, not only where a view shows it.
 */
function viewFactsOf(meta, path, language, content, views) {
  for (const view of viewsOf(views, meta)) valuesOf(view, meta, path);

  const home = homeViewOf(content, views);

  return Object.fromEntries(
    viewsOf(views, meta)
      .filter(isDetail)
      .map((view) => [
        view.name,
        detailOf(view, view.settings, meta, path, language, home) ?? null,
      ]),
  );
}

/**
 * The HTML of a ```view block in the file at `path` for the feed
 * (lib/views.mjs), from the front matter of every post.
 */
function tableOf(content, templates, language, link, options) {
  return blockOf(content, templates, options, '', (spec, posts) =>
    renderTable(spec, { posts, language, link }),
  );
}

/**
 * The data of a ```view block in the file at `path` for the page's
 * template (lib/template.mjs), undefined for a detail view's, which the
 * route draws
 */
function viewOf(content, templates, language, options) {
  return blockOf(content, templates, options, undefined, (spec, posts) =>
    viewDataOf(spec, { posts, language }),
  );
}

// A view block, read and checked, drawn by `draw` from every post
function blockOf(content, templates, { path, drafts, watch }, none, draw) {
  let posts;
  let details;

  return (source) => {
    const fail = (message) => {
      throw new Error(`${path}: ${message}`);
    };
    const spec = readSpec(source, templates, fail);

    // A page of a post each: the route draws the post (app/routes/detail.ts)
    if (isDetail(spec.template)) return none;

    details ??= detailPagesOf(content, templates);
    for (const [field, page] of Object.entries(spec.settings.links ?? {})) {
      if (!details.has(page)) {
        fail(
          `links: ${field}: ../${page}/index.md is no page of a post: one is a page with a view block of a view as: detail, like ../race/index.md`,
        );
      }
    }

    posts ??= readAll(content, 'posts', { drafts });
    for (const post of posts) watch?.(post.path);

    return draw(spec, posts);
  };
}

async function renderRss(
  root,
  content,
  site,
  language,
  emitted,
  link,
  templates,
) {
  // A post that's only a row of a table (listed: false) isn't news
  const posts = readAll(content, 'posts')
    .filter((post) => isListed(post, post.path))
    .sort((a, b) => new Date(b.date) - new Date(a.date));

  const absolute = (post, url) => {
    const original = relative(root, join(dirname(post.path), url));
    const fileName = emitted.get(original.split(sep).join('/'));

    return fileName ? `${site.host}/${fileName}` : undefined;
  };

  const feed = new Feed({
    title: site.title,
    description: site.description,
    id: site.host,
    link: site.host,
    copyright: site.title,
    updated: new Date(posts.at(0).date),
    feedLinks: { rss: `${site.host}/rss.xml` },
  });

  for (const post of posts) {
    const adventure = templates.get(ADVENTURE);
    const cover = coverFile(adventure, dirname(post.path));

    feed.addItem({
      title: post.title,
      link: `${site.host}/${ADVENTURE}/${post.id}`,
      date: new Date(post.date),
      description: post.excerpt,
      content:
        factsTable(
          viewFactsOf(post, post.path, language, content, templates)[
            ADVENTURE
          ] ?? undefined,
        ) +
        (await renderFeed(post.source, {
          resolveAsset: (url) => absolute(post, url),
          link,
          language,
          readAsset: (url) =>
            readFileSync(join(dirname(post.path), url), 'utf8'),
          table: tableOf(content, templates, language, link, {
            path: post.path,
          }),
        })) +
        feedRoute(
          post,
          templates.get(ADVENTURE),
          (url) => absolute(post, url),
          language,
        ) +
        feedGallery(
          adventure?.gallery === undefined
            ? []
            : await galleryOf(adventure, dirname(post.path)),
          (url) => absolute(post, url),
          language,
        ),
      category: (post.tags ?? []).map((tag) => ({
        name: tagName(language, tag),
      })),
      image: cover && absolute(post, `./${cover.file}`),
    });
  }

  return feed.rss2();
}

/**
 * A post's photos in a detail view's gallery: (files(), lib/views.mjs),
 * each `{ src, caption, exif, time }`, the numbered ones by their number
 * and each other one where it was taken among them (galleryOrder)
 */
async function galleryOf(view, postDir) {
  const files = galleryFiles(view, postDir);

  files.forEach(({ file }) => photoName(postDir, file));

  const exif = await Promise.all(
    files.map(({ file }) => exifOf(join(postDir, file))),
  );
  const times = photosTimes(exif);

  return galleryOrder(files, times).map((index) => ({
    src: `./${files[index].file}`,
    caption: files[index].description,
    exif: exif[index],
    time: times[index],
  }));
}

function feedGallery(gallery, absolute, language) {
  const escape = (text) =>
    text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const photos = gallery.flatMap(({ src, caption }) => {
    const url = absolute(src);

    return url ? [`<p><img src="${url}" alt="${escape(caption)}"></p>`] : [];
  });

  return photos.length
    ? `<h2>${language.t('post.gallery.heading')}</h2>${photos.join('')}`
    : '';
}

// The post's routes, its own page's map: where each is on
// openstreetmap.org, and the file
function feedRoute(post, view, absolute, language) {
  const links = mapFiles(view, dirname(post.path)).flatMap(
    ({ file, description }, index, all) => {
      const url = absolute(`./${file}`);

      if (!url) return [];

      const map = mapUrl(readFileSync(join(dirname(post.path), file), 'utf8'));

      return [
        `<p>${all.length > 1 ? `${escapeHtml(description)}: ` : ''}` +
          `<a href="${escapeHtml(map)}">openstreetmap.org</a> · ` +
          `<a href="${escapeHtml(encodeURI(url))}" download>${language.t('post.route.download')}</a></p>`,
      ];
    },
  );

  return links.length
    ? `<h2>${language.t('post.route.map')}</h2>${links.join('')}`
    : '';
}

// The folder with the index.md a file is in or under, if there is one
function postFolderOf(file) {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    if (existsSync(join(dir, 'index.md'))) return dir;
  }

  return undefined;
}
