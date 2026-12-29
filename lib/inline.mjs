import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const inlineProcessor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeStringify)
  .freeze();

/** Markdown of a cell or a fact: links and emphasis, without the paragraph */
export function inline(markdown) {
  return String(inlineProcessor.processSync(markdown))
    .trim()
    .replace(/^<p>([\s\S]*)<\/p>$/, '$1');
}
