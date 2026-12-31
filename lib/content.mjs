import { existsSync, globSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { readMeta } from './markdown.mjs';
import { sectionOf } from './section-name.mjs';

/**
 * Everything the site shows is Markdown under posts/ (tests/fixtures/content/
 * in the test build, vite.config.mjs), a folder each of the menu's entries:
 *
 *   posts/01 - Adventures/<id>/index.md    a post, its photos next to it
 *   posts/01 - Adventures/view.yaml        how its posts look, listed and
 *                                          each on its page (lib/views.mjs)
 *   posts/03 - About me/index.md           a page of its own (about me…)
 *
 * A folder of posts is at /<folder> (/adventures), a post at
 * /<folder>/<id>; a post's id is its folder's name, the same in no other
 * folder. A page is at /<folder> (/about-me).
 *
 * A file with `published: false` is a draft: the dev server shows it while
 * I write it, the build leaves it out (lib/vite-plugin-blog.mjs).
 */
export const COLLECTIONS = {
  posts: 'posts/*/*/index.md',
  pages: 'posts/*/index.md',
};

export function isPublished(meta, path) {
  if (meta.published === undefined) return true;
  if (typeof meta.published !== 'boolean') {
    throw new Error(`${path}: published must be true or false`);
  }

  return meta.published;
}

/**
 * A post with `listed: false` has its page and is a row of its folder's
 * lists (lib/views.mjs), but isn't in the feed, the search or the tags,
 * nor among the newer and older posts: a race not run yet, say.
 */
export function isListed(meta, path) {
  if (meta.listed === undefined) return true;
  if (typeof meta.listed !== 'boolean') {
    throw new Error(`${path}: listed must be true or false`);
  }

  return meta.listed;
}

/**
 * The id of a post's or a page's Markdown file, and the section it's in
 * (the folder of posts/, its id, and its name, label): a post's id is
 * its folder's name, a page's its section's
 */
export function entryOf(path) {
  const folder = dirname(path);
  const isPage = basename(dirname(folder)) === 'posts';
  const { id: section, label } = sectionOf(
    basename(isPage ? folder : dirname(folder)),
  );

  return { id: isPage ? section : basename(folder), section, label, isPage };
}

/**
 * The published files of a collection, or all of them with `drafts`. Two
 * posts of one id, in two folders, are a mistake: a post is found by it.
 */
export function readAll(dir, collection, { drafts = false } = {}) {
  const entries = globSync(COLLECTIONS[collection], { cwd: dir })
    .sort()
    .map((path) => {
      const source = readFileSync(join(dir, path), 'utf8');
      const { id, section } = entryOf(join(dir, path));

      return {
        id,
        section,
        path: join(dir, path),
        source,
        ...readMeta(source),
      };
    });
  const seen = new Map();

  for (const entry of entries) {
    if (seen.has(entry.id)) {
      throw new Error(
        `${entry.path}: ${seen.get(entry.id)} has the id ${entry.id} too, every post needs its own`,
      );
    }
    seen.set(entry.id, entry.path);
  }

  return entries.filter((entry) => drafts || isPublished(entry, entry.path));
}

/**
 * The folders of posts/, the menu's entries in order: the numbered ones
 * by their number, then the others by name. A folder with its own
 * index.md is a page, any other a folder of posts.
 */
export function foldersOf(content) {
  const dir = join(content, 'posts');

  if (!existsSync(dir)) return [];

  const folders = readdirSync(dir, { withFileTypes: true })
    // Not a hidden one (.playwright-cli)
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => ({
      ...sectionOf(entry.name),
      dir: join(dir, entry.name),
      page: existsSync(join(dir, entry.name, 'index.md')),
    }))
    .sort(
      (a, b) =>
        (a.order ?? Infinity) - (b.order ?? Infinity) ||
        a.folder.localeCompare(b.folder),
    );
  const seen = new Map();

  for (const folder of folders) {
    if (!folder.id) {
      throw new Error(
        `${folder.dir}: a folder's name needs a letter or a number`,
      );
    }
    if (seen.has(folder.id)) {
      throw new Error(
        `${folder.dir}: ${seen.get(folder.id)} is at /${folder.id} too, name one of them differently`,
      );
    }
    seen.set(folder.id, folder.dir);
  }

  return folders;
}

/**
 * The section the home (/) shows: home: in site/index.yaml, else the
 * first in the menu
 */
export function homeOf(site, sections) {
  if (site.home !== undefined && !sections.some((s) => s.id === site.home)) {
    throw new Error(
      `site/index.yaml: home: ${site.home} is no folder of posts/, only ${sections.map((s) => s.id).join(', ')}`,
    );
  }

  return site.home ?? sections[0]?.id;
}

/**
 * Every URL that gets a prerendered HTML file, without the leading slash
 * (the format vite-ember-ssr expects): the home, each folder's lists and
 * posts, each page. `sections` are lib/views.mjs's readSections.
 */
export function listRoutes(content, site, sections) {
  const home = homeOf(site, sections);

  return [
    'index',
    ...sections.flatMap((section) => [
      // The home's first list, or page, is the home
      ...(section.id === home ? [] : [section.id]),
      ...(section.lists ?? [])
        .slice(1)
        .map((list) => `${section.id}/${list.name}`),
    ]),
    // Every post's page, listed: false too
    ...readAll(content, 'posts').map((post) => `${post.section}/${post.id}`),
    // Any other URL (app/router.ts), dist/404.html for GitHub Pages
    '404',
  ];
}
