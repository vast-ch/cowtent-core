import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';

import { Feed } from 'feed';

import { entryOf, homeOf, isListed, isPublished, readAll } from './content.mjs';
import { coloursCss } from './colours.mjs';
import { coverOf, isCoverPhoto } from './cover.mjs';
import {
  coverFile,
  galleryFiles,
  listTitle,
  mapFiles,
  menuOf,
  readSections,
  scalesOf,
  postViewOf,
  sectionOfPost,
  viewDataOf,
  valuesOf,
  viewsOf,
} from './views.mjs';
import { factLimits } from './fact-limits.mjs';
import { factsOf } from './facts.mjs';
import { readWidth } from './width.mjs';
import { exifOf, galleryOrder, photoName, photosTimes } from './gallery.mjs';
import { tagName } from './language.mjs';
import { readMeta, renderTemplate } from './markdown.mjs';
import { searchIndexOf } from './search.mjs';
import {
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

// What the search looks through (lib/search.mjs), loaded when it opens
const SEARCH_MODULE = 'virtual:blog-search';
const RESOLVED_SEARCH_MODULE = '\0' + SEARCH_MODULE;
// A list's posts, for its page (app/routes/section.ts):
// virtual:blog-list/<folder>/<list>, loaded when it's opened; and
// virtual:blog-lists, the loader of each by its folder and name
const LIST_MODULE = 'virtual:blog-list/';
const LISTS_MODULE = 'virtual:blog-lists';
const RESOLVED_LISTS_MODULE = '\0' + LISTS_MODULE;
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
  // A page of the site from its path in the app: /blog/<id>
  const pageLink = (path) => `${base}${path}`;

  // The folders of posts/, each with its view (lib/views.mjs); read again
  // by the dev server when a view or a folder changes
  let sections = readSections(content);
  let home = homeOf(site, sections);
  const isView = (file) =>
    file.startsWith(join(content, 'site') + sep) ||
    (basename(file) === 'view.yaml' &&
      file.startsWith(join(content, 'posts') + sep));
  // A folder of posts/ added or taken away, or its own index.md (a page)
  const isFolder = (event, file) =>
    (['addDir', 'unlinkDir'].includes(event) &&
      dirname(file) === join(content, 'posts')) ||
    (['add', 'unlink'].includes(event) &&
      basename(file) === 'index.md' &&
      dirname(dirname(file)) === join(content, 'posts'));

  let root;
  let command;
  // content/posts/a/gallery/cover - x.jpg → the reference of its 960px
  // AVIF, the cover in the feed
  const feedPhotos = new Map();

  function inContent(path) {
    return (
      path.startsWith(content + sep) &&
      !path.slice(content.length).includes(`${sep}node_modules${sep}`)
    );
  }

  function isContent(path) {
    return path.endsWith('.md') && inContent(path);
  }

  // The drafts too in the dev server
  const posts = () =>
    readAll(content, 'posts', { drafts: command !== 'build' });
  // Where a post's facts are on their colour scales, as its folder's first
  // list has them (scalesOf): once a folder in a build; in the dev server
  // anew, again when one of the folder's posts changes
  const builtScales = new Map();
  const factScales = (folder, context) => {
    if (builtScales.has(folder.id)) return builtScales.get(folder.id);

    const theirs = posts().filter((post) => post.section === folder.id);
    const scales = scalesOf(folder.lists[0], theirs);

    if (command === 'build') builtScales.set(folder.id, scales);
    else for (const post of theirs) context.addWatchFile(post.path);

    return scales;
  };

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
        // A view, or what a field is (site/facts.yaml), says how every
        // post's facts and every view block look, and the folders are the
        // menu and the addresses: all of them anew, or the mistake on the
        // page
        if ((/\.yaml$/.test(file) && isView(file)) || isFolder(event, file)) {
          try {
            sections = readSections(content);
            home = homeOf(site, sections);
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
      if (id === SEARCH_MODULE) return RESOLVED_SEARCH_MODULE;
      if (id === LISTS_MODULE) return RESOLVED_LISTS_MODULE;
      if (id.startsWith(LIST_MODULE)) return `\0${id}`;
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
        const listed = posts().filter((post) => isListed(post, post.path));

        for (const post of listed) this.addWatchFile(post.path);

        return {
          code: `export default ${JSON.stringify(factLimits(listed.map((post) => post.facts)))};`,
          moduleType: 'js',
        };
      }

      // Every listed post's texts, again when one changes
      if (id === RESOLVED_SEARCH_MODULE) {
        const all = posts();

        for (const post of all) this.addWatchFile(post.path);

        return {
          code: `export default ${JSON.stringify(searchIndexOf(all, language))};`,
          moduleType: 'js',
        };
      }

      if (id === RESOLVED_LISTS_MODULE) {
        return {
          code: `export default {${sections
            .flatMap((section) =>
              (section.lists ?? []).map((list) => {
                const key = `${section.id}/${list.name}`;

                return `${JSON.stringify(key)}: () => import(${JSON.stringify(LIST_MODULE + key)})`;
              }),
            )
            .join(', ')}};`,
          moduleType: 'js',
        };
      }

      // A list's posts, drawn from its folder's, again when one changes
      if (id.startsWith(`\0${LIST_MODULE}`)) {
        const [folder, name] = id.slice(LIST_MODULE.length + 1).split('/');
        const section = sections.find((s) => s.id === folder);
        const list = section?.lists?.find((l) => l.name === name);
        const all = posts().filter((post) => post.section === folder);

        for (const post of all) this.addWatchFile(post.path);

        return {
          code: `export default ${JSON.stringify(list && viewDataOf(list, { posts: all, language }))};`,
          moduleType: 'js',
        };
      }

      // The settings, the menu, the folders and each post's folder
      if (id === RESOLVED_SITE_MODULE) {
        const all = posts();

        for (const post of all) this.addWatchFile(post.path);

        return {
          code: [
            `export default ${JSON.stringify({
              ...site,
              home,
              navigation: menuOf(sections, home, language),
              sections: sections.map(({ id, label, page, lists }) => ({
                id,
                label,
                page,
                lists: (lists ?? []).map((list) => ({
                  name: list.name,
                  title: listTitle(list, language),
                  width: list.width,
                })),
              })),
              postSections: Object.fromEntries(
                all.map((post) => [post.id, post.section]),
              ),
            })};`,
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
        const { template, views } = await renderTemplate(
          await readFile(path, 'utf8'),
          {
            resolveAsset: (url) => `__ASSET_${assets.push(url) - 1}__`,
            resolveImage: (url) => `__PHOTO_${photos.push(url) - 1}__`,
            link: pageLink,
            language,
            sourceLines: site.showSource,
            from: path,
          },
        );

        return {
          code: [
            `import { array, hash } from '@ember/helper';`,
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
        const { id, section, label, isPage } = entryOf(path);
        const meta = { id, section, ...readMeta(source) };

        // A page without a title has its folder's name
        if (isPage) meta.title ??= label;

        isListed(meta, path);
        readWidth(meta, path);

        // A post's folder, and its facts on its page by its view
        const folder = isPage ? undefined : sectionOfPost(sections, meta, path);
        const view = folder && postViewOf(sections, meta, path);

        if (view) {
          // Its values in every list it's a row of, checked on every build,
          // not only where a list shows them
          for (const list of viewsOf(folder, meta)) {
            valuesOf(list, meta, path);
          }
          // A word its folder's first list filters by links to it, a
          // number with a scale: has its colour there
          meta.facts = factsOf(
            view,
            view.settings,
            meta,
            path,
            language,
            folder.lists[0],
            factScales(folder, this),
          );
          if (meta.facts === undefined) delete meta.facts;
        }

        if (meta.image !== undefined) {
          throw new Error(
            `${path}: \`image:\` is gone, name the photo "cover <alt text>.jpg" instead, next to index.md`,
          );
        }

        // A page's cover, next to its index.md (lib/cover.mjs); a post's
        // by its view's cover: (site/files.yaml, lib/views.mjs)
        const file = view && coverFile(view, dirname(path));

        if (file) photoName(path, file.file);

        const cover = isPage
          ? coverOf(dirname(path))
          : file && { src: `./${file.file}`, alt: file.description };
        const coverCode = cover
          ? `{ photo: ${photo(cover.src)}, alt: ${JSON.stringify(cover.alt)} }`
          : 'undefined';

        return {
          code: [
            ...imports(),
            `export default ${JSON.stringify(meta)};`,
            `export const cover = ${coverCode};`,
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
          span: timeSpanOf(file),
          file,
        };
      };
      // On its page, the GPX files of its folder's view's map: (site/files.yaml,
      // lib/route.mjs); a page has none
      const entry = entryOf(path);
      const view = entry.isPage ? undefined : postViewOf(sections, entry, path);
      const routes = mapFiles(view, dirname(path)).map(
        ({ file, description }) => ({ ...routeOf(file), description }),
      );
      // On its page, the photos of its view's gallery: in their order, each
      // with where and when it was taken: its pin on the map, and the route
      // it belongs to, by its time, or else the closest
      const gallery = (await galleryOf(view, dirname(path))).map(
        ({ src, caption, exif, time }) => {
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
        },
      );

      for (const route of routes) {
        delete route.span;
        delete route.file;
      }

      return {
        code: [
          // Its story, the component of its template
          `export { default } from './index.md.gjs';`,
          ...imports(),
          `const assets = [${assets.map((_, index) => `asset${index}`).join(', ')}];`,
          `export const gallery = [${gallery.join(', ')}];`,
          `export const routes = ${JSON.stringify(routes)};`,
          `for (const route of routes) route.gpx = route.gpx.replace(/__ASSET_(\\d+)__/g, (_, index) => assets[index]);`,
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
        source: renderRss(root, content, site, language, emitted, sections),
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
 * The feed: each listed post its title, date, tags, excerpt, cover and the
 * link to it; reading it is on the blog.
 */
function renderRss(root, content, site, language, emitted, sections) {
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
    const cover = coverFile(postViewOf(sections, post), dirname(post.path));

    feed.addItem({
      title: post.title,
      link: `${site.host}/${post.section}/${post.id}`,
      date: new Date(post.date),
      description: post.excerpt,
      category: (post.tags ?? []).map((tag) => ({
        name: tagName(language, tag),
      })),
      image: cover && absolute(post, `./${cover.file}`),
    });
  }

  return feed.rss2();
}

/**
 * A post's photos in its view's gallery: (site/files.yaml, lib/views.mjs),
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

// The folder with the index.md a file is in or under, if there is one
function postFolderOf(file) {
  for (let dir = dirname(file); dir !== dirname(dir); dir = dirname(dir)) {
    if (existsSync(join(dir, 'index.md'))) return dir;
  }

  return undefined;
}
