import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';

/**
 * A link to a post's or a page's Markdown file, as Obsidian has it:
 * ../<post id>/index.md from a post, ../../pages/<id>/index.md, a place
 * on it (#) after
 */
export const FILE_LINK =
  /^\.\.\/(?:\.\.\/(posts|pages)\/)?([^/]+)\/index\.md(#.*)?$/;

/**
 * A link inside the blog as the app's router has it (app/router.ts):
 * `/` with its query, `/page/<id>`, `/<view>/<post id>`; nothing for
 * another site, a file, or a place on a page (#), which LinkTo has no way
 * to say. What the app makes a LinkTo of, in a story (lib/template.mjs)
 * and in a value (`partsOf`).
 */
export function routeOf(href) {
  if (!href.startsWith('/') || href.startsWith('//')) return undefined;

  const url = new URL(href, 'http://blog');
  const path = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

  if (url.hash || path.some((part) => part.includes('.'))) return undefined;

  const query = Object.fromEntries(url.searchParams);
  const withQuery = Object.keys(query).length ? { query } : {};

  if (path.length === 0) return { route: 'index', models: [], ...withQuery };
  if (path.length !== 2) return undefined;

  // The page index is the home
  if (path[0] === 'page' && path[1] === 'index')
    return { route: 'index', models: [], ...withQuery };

  return path[0] === 'page'
    ? { route: 'page', models: [path[1]], ...withQuery }
    : { route: 'detail', models: path, ...withQuery };
}

// What a value keeps of its HTML; any other element only its content
const KEPT = new Set(['a', 'em', 'strong', 'code', 'del', 'br', 'sub', 'sup']);

/**
 * A value's HTML (a table's cell, a fact) as the app draws it
 * (app/components/inline.gts): text, and its emphasis and links, each
 * link inside the blog with its route
 */
export function partsOf(html) {
  return convert(fromHtml(html, { fragment: true }).children);
}

function convert(nodes) {
  return nodes.flatMap((node) => {
    if (node.type === 'text') return [node.value];
    if (node.type !== 'element') return [];
    if (!KEPT.has(node.tagName)) return convert(node.children);

    const children = convert(node.children);

    if (node.tagName !== 'a') return [{ tag: node.tagName, children }];

    const href = String(node.properties.href ?? '');
    const link = routeOf(href);

    return [{ tag: 'a', href, ...(link && { link }), children }];
  });
}

/** The parts as HTML again, for the feed */
export function htmlOf(parts) {
  const hast = (part) =>
    typeof part === 'string'
      ? { type: 'text', value: part }
      : {
          type: 'element',
          tagName: part.tag,
          properties: part.tag === 'a' ? { href: part.href } : {},
          children: part.children.map(hast),
        };

  return toHtml({ type: 'root', children: parts.map(hast) });
}
