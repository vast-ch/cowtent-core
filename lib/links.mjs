/**
 * A link to a post's or a page's Markdown file, as Obsidian has it:
 * ../<post id>/index.md from a post, ../../pages/<id>/index.md, a place
 * on it (#) after
 */
export const FILE_LINK =
  /^\.\.\/(?:\.\.\/(posts|pages)\/)?([^/]+)\/index\.md(#.*)?$/;

/**
 * A post's page, its address wherever it's named: /post/<post id>
 */
export const POST = 'post';

/**
 * A link inside the blog as the app's router has it (app/router.ts):
 * `/` with its query, `/page/<id>`, `/post/<post id>`; nothing for
 * another site, a file, or a place on a page (#), which LinkTo has no way
 * to say. What the app makes a LinkTo of, in a story (lib/template.mjs)
 * and in a value (app/components/inline.gts).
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

  if (path[0] === 'page') {
    return { route: 'page', models: [path[1]], ...withQuery };
  }

  return path[0] === POST
    ? { route: 'post', models: [path[1]], ...withQuery }
    : undefined;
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
