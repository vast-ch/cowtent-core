import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { visit } from 'unist-util-visit';

import { fileLinkOf, partsOf } from './links.mjs';

// A link to a post's or a page's file (fileLinkOf), its address on the
// site; `from` the file the value is of
function rehypeFileLinks({ from }) {
  return (tree) => {
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'a') return;

      const link = fileLinkOf(node.properties.href, from);

      if (link !== undefined) node.properties.href = `/${link}`;
    });
  };
}

const inlineProcessor = (from) =>
  unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(rehypeFileLinks, { from });

/**
 * Markdown of a cell or a fact as its parts (lib/links.mjs): text, links
 * and emphasis, without the paragraph; a link to a post's file its address
 * (`from`, the file the value is of)
 */
export function inline(markdown, from) {
  const processor = inlineProcessor(from);
  const tree = processor.runSync(processor.parse(markdown));
  const [only] = tree.children.filter((node) => node.type === 'element');

  return partsOf(
    tree.children.length === 1 && only?.tagName === 'p'
      ? only.children
      : tree.children,
  );
}
