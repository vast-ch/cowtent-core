import { dirname, relative, resolve, sep } from 'node:path';

import { sectionOf } from './section-name.mjs';

/**
 * A link to a post's or a page's Markdown file, as Obsidian has it, its
 * address on the site, a place on it (#) after: from a post,
 * ../<post id>/index.md (its own folder's) or
 * ../../02 - Races/<post id>/index.md is /races/<post id>,
 * ../../03 - About me/index.md /about-me. `from` is the file it's in.
 * Undefined for any other link.
 */
export function fileLinkOf(href, from) {
  const match = String(href).match(/^([^:?#]*\/index\.md)(#.*)?$/);

  if (!match || href.startsWith('/') || !from) return undefined;

  const posts = from.slice(0, from.lastIndexOf(`${sep}posts${sep}`) + 6);
  const parts = relative(
    posts,
    resolve(dirname(from), decodeURIComponent(match[1])),
  ).split(sep);
  const hash = match[2] ?? '';

  if (parts.length === 3) {
    return `${sectionOf(parts[0]).id}/${parts[1]}${hash}`;
  }
  if (parts.length === 2) return `${sectionOf(parts[0]).id}${hash}`;

  return undefined;
}

/**
 * A link inside the blog as the app's router has it (app/router.ts):
 * `/` with its query, `/<folder>` (a folder's first list, or a page),
 * `/<folder>/<post id or list>`; nothing for another site, a file, or a
 * place on a page (#), which LinkTo has no way to say. What the app makes
 * a LinkTo of, in a story (lib/template.mjs) and in a value
 * (app/components/inline.gts).
 */
export function routeOf(href) {
  if (!href.startsWith('/') || href.startsWith('//')) return undefined;

  const url = new URL(href, 'http://blog');
  const path = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

  if (url.hash || path.some((part) => part.includes('.'))) return undefined;

  const query = Object.fromEntries(url.searchParams);
  const withQuery = Object.keys(query).length ? { query } : {};

  if (path.length === 0) return { route: 'index', models: [], ...withQuery };
  if (path.length === 1) {
    return { route: 'section', models: path, ...withQuery };
  }
  if (path.length === 2) return { route: 'item', models: path, ...withQuery };

  return undefined;
}

/*
 * A value of a table or a fact is its parts, as the app draws them
 * (app/components/inline.gts): text, emphasis and links, each link inside
 * the blog with its route.
 */

/** A link: its address, its words, its route inside the blog */
export function linkPart(href, text) {
  const link = routeOf(href);

  return { tag: 'a', href, ...(link && { link }), children: [String(text)] };
}

/** Values' parts one after the other, `separator` between them */
export const joined = (values, separator) =>
  values.flatMap((parts, index) => (index ? [separator, ...parts] : parts));

/** The parts' words alone, to filter by */
export const textOf = (parts) =>
  parts
    .map((part) => (typeof part === 'string' ? part : textOf(part.children)))
    .join('');

// What a value keeps of its Markdown; any other element only its content
const KEPT = new Set(['a', 'em', 'strong', 'code', 'del', 'br', 'sub', 'sup']);

/** HTML elements (hast, from Markdown) as parts */
export function partsOf(nodes) {
  return nodes.flatMap((node) => {
    if (node.type === 'text') return [node.value];
    if (node.type !== 'element') return [];
    if (!KEPT.has(node.tagName)) return partsOf(node.children);
    if (node.tagName !== 'a')
      return [{ tag: node.tagName, children: partsOf(node.children) }];

    const href = String(node.properties.href ?? '');
    const link = routeOf(href);

    return [
      {
        tag: 'a',
        href,
        ...(link && { link }),
        children: partsOf(node.children),
      },
    ];
  });
}
