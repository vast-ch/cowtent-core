import { toHtml } from 'hast-util-to-html';
import { remove } from 'unist-util-remove';

/**
 * A page's Markdown, made into a tree by lib/markdown.mjs, as the template
 * of a component (lib/vite-plugin-blog.mjs writes it into the page's
 * index.md.gjs). HTML stays HTML; what the app draws is a component in its
 * place, one line here each:
 *
 *   a ```view block (<cowtent-view>)   <ViewBlock @view={{view0}} />
 *   a link inside the blog             <LinkTo>, no reload of the page
 *
 * A photo next to the Markdown is its import's every width (img0, from
 * app/content/photo.ts), any other file its import's URL (asset0).
 */
export function templateOf(tree) {
  // Not shown, and the template would keep them: a draft's TODOs too
  remove(tree, 'comment');

  return serialize(tree);
}

function serialize(node) {
  if (node.type === 'root') return node.children.map(serialize).join('');
  if (node.type === 'doctype') return '';
  if (node.type !== 'element' || !drawsComponent(node)) {
    return glimmerSafe(toHtml(node));
  }

  if (node.tagName === 'cowtent-view') {
    return `<ViewBlock @view={{view${node.properties.dataView}}} />`;
  }

  const children = node.children.map(serialize).join('');

  if (isRouteLink(node)) {
    const properties = { ...node.properties };

    delete properties.href;

    return `<LinkTo ${routeOf(node.data.link)}${attributesOf(properties)}>${children}</LinkTo>`;
  }

  return `<${node.tagName}${attributesOf(node.properties)}>${children}</${node.tagName}>`;
}

// A link inside the blog (routeOf, lib/links.mjs)
const isRouteLink = (node) => node.tagName === 'a' && node.data?.link;

const drawsComponent = (node) =>
  node.type === 'element' &&
  (node.tagName === 'cowtent-view' ||
    isRouteLink(node) ||
    node.children.some(drawsComponent));

// Its route, models and query as LinkTo's arguments
function routeOf({ route, models, query }) {
  const quoted = (values) => values.map((value) => JSON.stringify(value));

  return [
    `@route=${JSON.stringify(route)}`,
    models.length ? `@models={{array ${quoted(models).join(' ')}}}` : '',
    query
      ? `@query={{hash ${Object.entries(query)
          .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
          .join(' ')}}}`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

// An element's attributes as HTML writes them, from a span of them alone
function attributesOf(properties) {
  const html = toHtml({
    type: 'element',
    tagName: 'span',
    properties,
    children: [],
  });

  return glimmerSafe(html.slice('<span'.length, -'></span>'.length));
}

/**
 * HTML as a template shows it: {{ written in the text stays text, a photo
 * its widths, a file its URL
 */
function glimmerSafe(html) {
  return html
    .replace(/\{\{/g, '\\{{')
    .replace(
      /src="__PHOTO_(\d+)__"/g,
      (_, n) =>
        `src={{img${n}.src}} srcset={{img${n}.srcset}} sizes={{img${n}.sizes}} width={{img${n}.width}} height={{img${n}.height}}`,
    )
    .replace(/__ASSET_(\d+)__/g, (_, n) => `{{asset${n}}}`);
}
