import { globSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { parse as parseYaml } from 'yaml';

import { readMeta } from './markdown.mjs';
import { isDetail, isIn, readSpec, readViews } from './views.mjs';

/**
 * Everything the site shows is Markdown under content/ (tests/fixtures/content/
 * in the test build, vite.config.mjs):
 *
 *   content/posts/<id>/index.md    a post, with its photos next to it
 *   content/pages/<id>/index.md    a standalone page (about me…)
 *
 * The id is the folder name (or the file name), and is the URL slug.
 *
 * A file with `published: false` is a draft: the dev server shows it while
 * I write it, the build leaves it out (lib/vite-plugin-blog.mjs).
 */
/**
 * Core's pages (pages/<id>/index.md): a blog has each of them, its own
 * pages/<id>/index.md in its place. pages/index is the site's home (/).
 */
export const CORE = join(import.meta.dirname, '..');
export const CORE_PAGES = join(CORE, 'pages');

/** The blog's pages and core's it has none of the same id of, by id */
export function pagesOf(content, options) {
  const pages = new Map();

  for (const dir of [CORE, content]) {
    for (const page of readAll(dir, 'pages', options)) pages.set(page.id, page);
  }

  return [...pages.values()];
}

export const COLLECTIONS = {
  posts: 'posts/*/index.md',
  pages: 'pages/*/index.md',
};

export function idOf(path) {
  const name = basename(path, '.md');

  return name === 'index' ? basename(dirname(path)) : name;
}

export function isPublished(meta, path) {
  if (meta.published === undefined) return true;
  if (typeof meta.published !== 'boolean') {
    throw new Error(`${path}: published must be true or false`);
  }

  return meta.published;
}

/**
 * A post with `listed: false` has its page and is a row of the tables of
 * posts (lib/views.mjs), but isn't on the front page, in the feed or
 * in the tags: a race not run yet, say.
 */
export function isListed(meta, path) {
  if (meta.listed === undefined) return true;
  if (typeof meta.listed !== 'boolean') {
    throw new Error(`${path}: listed must be true or false`);
  }

  return meta.listed;
}

/**
 * The published files of a collection, or all of them with `drafts`.
 */
export function readAll(dir, collection, { drafts = false } = {}) {
  return globSync(COLLECTIONS[collection], { cwd: dir })
    .map((path) => {
      const source = readFileSync(join(dir, path), 'utf8');

      return {
        id: idOf(path),
        path: join(dir, path),
        source,
        ...readMeta(source),
      };
    })
    .filter((entry) => drafts || isPublished(entry, entry.path));
}

/**
 * The views a page's ```view blocks show, by name, in order
 */
export function viewNamesOf(source) {
  return [...source.matchAll(/^```view[ \t]*\n([\s\S]*?)^```/gm)]
    .map(([, block]) => {
      try {
        return parseYaml(block)?.view;
      } catch {
        return undefined;
      }
    })
    .filter((name) => typeof name === 'string');
}

/**
 * The pages of a post each (a view block of a detail view, lib/views.mjs):
 * page id to that view, like race to the view race: /race/<post id>
 */
export function detailPagesOf(content, views = readViews(content)) {
  return new Map(
    pagesOf(content, { drafts: true }).flatMap((page) => {
      const view = viewNamesOf(page.source)
        .map((name) => views.get(name))
        .find(isDetail);

      return view ? [[page.id, view]] : [];
    }),
  );
}

/**
 * The pages of a post each that a page's view blocks open (their links:),
 * by page id: index to [adventure], races-all to [race]
 */
export function opensOf(content, views = readViews(content)) {
  return new Map(
    pagesOf(content, { drafts: true }).map((page) => [
      page.id,
      [
        ...new Set(
          [...page.source.matchAll(/^```view[ \t]*\n([\s\S]*?)^```/gm)].flatMap(
            ([, block]) =>
              Object.values(
                readSpec(block, views, (message) => {
                  throw new Error(`${page.path}: ${message}`);
                }).settings.links ?? {},
              ),
          ),
        ),
      ],
    ]),
  );
}

/** The view the home shows (pages/index/index.md's first view block) */
export function homeViewOf(content, views = readViews(content)) {
  const home = pagesOf(content, { drafts: true }).find(
    (page) => page.id === 'index',
  );

  return views.get(viewNamesOf(home?.source ?? '')[0]);
}

/**
 * Every URL that gets a prerendered HTML file, without the leading slash
 * (the format vite-ember-ssr expects).
 */
export function listRoutes(content) {
  const posts = readAll(content, 'posts');
  const details = detailPagesOf(content);

  return [
    'index',
    // A post's page in each page of a detail view, /adventure/<id>
    ...[...details].flatMap(([page, view]) =>
      posts
        .filter((post) => isIn(view, post))
        .map((post) => `${page}/${post.id}`),
    ),
    // The home is /, not /page/index; a page of a post has no page alone
    ...pagesOf(content)
      .filter((page) => page.id !== 'index' && !details.has(page.id))
      .map((page) => `page/${page.id}`),
    // Any other URL (app/router.ts), dist/404.html for GitHub Pages
    '404',
  ];
}
