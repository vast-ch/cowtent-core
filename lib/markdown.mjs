import { toHtml } from 'hast-util-to-html';
import { toString as textOf } from 'hast-util-to-string';
import { toString } from 'mdast-util-to-string';
import rehypeRaw from 'rehype-raw';
import rehypeSlug from 'rehype-slug';
import rehypeStringify from 'rehype-stringify';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';
import { VFile } from 'vfile';
import { matter } from 'vfile-matter';

import { remarkChecklist } from './checklist.mjs';
import { remarkDataTables } from './views.mjs';
import { remarkTableMarks } from './table.mjs';
import { templateOf } from './template.mjs';
import { FILE_LINK, partsOf, routeOf } from './links.mjs';
import { ADVENTURE } from './views.mjs';

const EXCERPT_WORDS = 33;

/**
 * Files that live next to the Markdown (`./01.jpg`, `./route.gpx`) and go
 * through the bundler. Relative links to other posts (`../2021-06-07-an-teallach`)
 * have no extension and stay as they are.
 */
const ASSET =
  /^\.{0,2}\/?[^:?#]+\.(jpe?g|png|webp|avif|gif|svg|gpx|kml|pdf|mp4)$/i;

export function isAsset(url) {
  return typeof url === 'string' && !url.startsWith('/') && ASSET.test(url);
}

const ASSET_ATTRIBUTES = { img: 'src', source: 'src', video: 'src', a: 'href' };

/**
 * Photos that get resized into several widths (lib/vite-plugin-blog.mjs).
 */
export function isPhoto(url) {
  return isAsset(url) && /\.(jpe?g|png|webp|avif)$/i.test(url);
}

/**
 * Hands every local file the document points to over to `resolveAsset`,
 * and writes back whatever it returns. `<img>` photos go to `resolveImage`
 * instead, when given.
 */
function rehypeAssets({ resolveAsset, resolveImage = resolveAsset }) {
  return (tree) => {
    visit(tree, 'element', (node) => {
      const attribute = ASSET_ATTRIBUTES[node.tagName];
      const url = attribute && node.properties[attribute];

      if (!isAsset(url)) return;

      node.properties[attribute] =
        node.tagName === 'img' && isPhoto(url)
          ? resolveImage(url)
          : resolveAsset(url);
    });
  };
}

/**
 * A code block whose fence names a file, ```yaml title="site/index.yaml", has
 * the name on top: <figure class="code-file"><figcaption>site/index.yaml…
 */
const CODE_TITLE = /(?:^|\s)title="([^"]+)"/;

function remarkCodeFile() {
  return (tree) => {
    visit(tree, 'code', (node, index, parent) => {
      const title = node.meta?.match(CODE_TITLE)?.[1];

      if (!title || !parent) return;

      parent.children[index] = {
        type: 'codeFile',
        data: { hName: 'figure', hProperties: { className: ['code-file'] } },
        children: [
          {
            type: 'codeFileName',
            data: {
              hName: 'figcaption',
              hChildren: [{ type: 'text', value: title }],
            },
          },
          node,
        ],
      };
    });
  };
}

/**
 * Links to other posts and pages are written as files, so that they work in
 * Obsidian too; on the site they are the adventure's page
 * (/adventure/<id>, lib/views.mjs) or the page's URL:
 *
 *   ../<id>/index.md               another post, from a post
 *   ../../posts/<id>/index.md      a post, from a page
 *   ../../pages/<id>/index.md      a page, from a post or a page
 */

function rehypePostLinks({ link }) {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;

      const match = String(node.properties.href).match(FILE_LINK);
      // Where it goes in the app, for the page's template (lib/template.mjs):
      // a post's or a page's file by its id, else what's written
      let route = routeOf(String(node.properties.href ?? ''));

      if (match) {
        const [, collection = 'posts', id, hash = ''] = match;
        const page = collection === 'pages' ? 'page' : ADVENTURE;

        node.properties.href = link(`${page}/${id}${hash}`);
        route = hash ? undefined : routeOf(`/${page}/${id}`);
      }

      if (route) node.data = { ...node.data, link: route };
    });
  };
}

/**
 * Posts are long and photo-heavy: only load the photos that scroll into view.
 */
function rehypeLazyImages() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'img') return;

      node.properties.loading = 'lazy';
      node.properties.decoding = 'async';
    });
  };
}

/**
 * Each block of the story (paragraph, heading, list, table, …) with the
 * line of the Markdown it starts on, counted with the front matter: the
 * anchors that keep "Show the source" scrolled together with the post
 * (app/components/post-source.gts).
 */
function rehypeSourceLines() {
  return (tree) => {
    for (const node of tree.children) {
      if (node.type === 'element' && node.position)
        node.properties.dataSourceLine = node.position.start.line;
    }
  };
}

function remarkMatter() {
  return (_tree, file) => {
    matter(file);
  };
}

function base({ link, language, table, view, feed = false }) {
  return unified()
    .use(remarkParse)
    .use(remarkFrontmatter)
    .use(remarkMatter)
    .use(remarkGfm)
    .use(remarkCodeFile)
    .use(remarkChecklist, { language, feed })
    .use(remarkTableMarks)
    .use(remarkDataTables, { table, view })
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeRaw)
    .use(rehypePostLinks, { link });
}

const metaProcessor = unified()
  .use(remarkParse)
  .use(remarkFrontmatter)
  .use(remarkGfm)
  .freeze();

/**
 * A table marked `sort` or `filter` (lib/table.mjs) as a view block's
 * data, `add`ed: its headers' text, each cell's HTML and text; a
 * <cowtent-view> in its place (lib/template.mjs)
 */
function rehypeMarkedTables({ add }) {
  return (tree) => {
    visit(tree, 'element', (node, index, parent) => {
      const { dataSort, dataFilter } = node.properties;

      if (node.tagName !== 'table' || !parent) return;
      if (dataSort === undefined && dataFilter === undefined) return;

      const rowsOf = (part) =>
        node.children
          .filter((child) => child.tagName === part)
          .flatMap((section) =>
            section.children.filter((row) => row.tagName === 'tr'),
          )
          .map((row) =>
            row.children.filter((cell) => ['th', 'td'].includes(cell.tagName)),
          );
      const [head = []] = rowsOf('thead');

      parent.children[index] = {
        type: 'element',
        tagName: 'cowtent-view',
        properties: {
          dataView: add({
            as: 'table',
            sort: dataSort !== undefined,
            filter: dataFilter !== undefined,
            data: {
              headers: head.map((cell) => textOf(cell).trim()),
              rows: rowsOf('tbody').map((cells) => ({
                parts: cells.map((cell) => partsOf(toHtml(cell.children))),
                text: cells.map((cell) => textOf(cell)),
              })),
            },
          }),
        },
        children: [],
      };
    });
  };
}

/**
 * A post or page as the template of a component (lib/template.mjs), and
 * the data of each of its view blocks: a ```view block's from
 * `view(source)` (undefined: drawn by the route, none in the template), a
 * table marked `sort` or `filter`'s from its cells.
 */
export async function renderTemplate(
  markdown,
  { resolveAsset, resolveImage, link, language, sourceLines, view },
) {
  const views = [];
  const add = (data) => views.push(data) - 1;
  const processor = base({
    link,
    language,
    view: (source) => {
      const data = view(source);

      return data === undefined ? undefined : add(data);
    },
  })
    .use(rehypeSlug)
    .use(rehypeAssets, { resolveAsset, resolveImage })
    .use(rehypeLazyImages)
    .use(sourceLines ? rehypeSourceLines : [])
    .use(rehypeMarkedTables, { add });
  const file = new VFile(markdown);
  const tree = await processor.run(processor.parse(file), file);

  return { template: templateOf(tree), views };
}

/**
 * The HTML of a post, for the RSS feed. Feed readers do not run our CSS or JS.
 */
export async function renderFeed(
  markdown,
  { resolveAsset, link, language, table },
) {
  const file = await base({
    link,
    language,
    table,
    feed: true,
  })
    .use(rehypeAssets, { resolveAsset })
    .use(rehypeStringify)
    .process(markdown);

  return String(file);
}

/**
 * The front matter, plus an excerpt made of the first paragraphs.
 *
 * Dates were written by hand in all sorts of formats
 * ("Sun Nov 15 2026 12:00:00 GMT+0100 (…)"), so they become ISO strings.
 */
export function readMeta(markdown) {
  const file = new VFile(markdown);

  matter(file);

  const data = { ...file.data.matter };
  const words = metaProcessor()
    .parse(file)
    .children.filter((node) => node.type === 'paragraph')
    .map((node) => toString(node))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean);

  if (data.date) data.date = new Date(data.date).toISOString();

  return { ...data, excerpt: words.slice(0, EXCERPT_WORDS).join(' ') };
}
