import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

import { FILE_LINK, partsOf } from './links.mjs';
import { ADVENTURE } from './views.mjs';

// A link to a post's or a page's file, its address on the site
function rehypeFileLinks() {
  return (tree) => {
    visit(tree, 'element', (node) => {
      const match =
        node.tagName === 'a' && String(node.properties.href).match(FILE_LINK);

      if (!match) return;

      const [, collection = 'posts', id, hash = ''] = match;

      node.properties.href = `/${collection === 'pages' ? 'page' : ADVENTURE}/${id}${hash}`;
    });
  };
}

const inlineProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeFileLinks)
  .freeze();

/**
 * Markdown of a cell or a fact as its parts (lib/links.mjs): text, links
 * and emphasis, without the paragraph; a link to a post's file its address
 */
export function inline(markdown) {
  const tree = inlineProcessor.runSync(inlineProcessor.parse(markdown));
  const [only] = tree.children.filter((node) => node.type === 'element');

  return partsOf(
    tree.children.length === 1 && only?.tagName === 'p'
      ? only.children
      : tree.children,
  );
}
