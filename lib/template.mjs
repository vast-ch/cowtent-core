import { toHtml } from 'hast-util-to-html';
import { remove } from 'unist-util-remove';

/**
 * A page's Markdown, made into a tree by lib/markdown.mjs, as the template
 * of a component (lib/vite-plugin-blog.mjs writes it into the page's
 * index.md.gjs). HTML stays HTML; what the app draws is a component in its
 * place, one line here each:
 *
 *   a ```view block (<cowtent-view>)   <ViewBlock @view={{view0}} />
 *   a link to a post or a page         <LinkTo>, no reload of the page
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

// A link to a post or a page, a place on it (#) aside, which LinkTo has no
// way to say
const isRouteLink = (node) =>
  node.tagName === 'a' && node.data?.link && !node.data.link.hash;

const drawsComponent = (node) =>
  node.type === 'element' &&
  (node.tagName === 'cowtent-view' ||
    isRouteLink(node) ||
    node.children.some(drawsComponent));

// A post on the page of its adventure, /adventure/<id>; a page
// /page/<id>, the home /
function routeOf({ collection, page, id }) {
  if (collection === 'pages') {
    return id === 'index'
      ? '@route="index"'
      : `@route="page" @model=${JSON.stringify(id)}`;
  }

  return `@route="detail" @models={{array ${JSON.stringify(page)} ${JSON.stringify(id)}}}`;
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
