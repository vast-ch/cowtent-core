import { toString as textOf } from 'mdast-util-to-string';
import remarkFrontmatter from 'remark-frontmatter';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import { unified } from 'unified';
import { SKIP, visit } from 'unist-util-visit';

import { isListed } from './content.mjs';
import { tagName } from './language.mjs';

// The front matter that isn't a fact: the rest is (lib/facts.mjs)
const NOT_FACTS = new Set([
  'title',
  'excerpt',
  'date',
  'tags',
  'published',
  'listed',
  'width',
  'references',
]);

const parser = unified().use(remarkParse).use(remarkFrontmatter).use(remarkGfm);

/**
 * A post's story as plain text: its paragraphs, headings and table cells,
 * without its code, view blocks and HTML
 */
export function storyOf(source) {
  const texts = [];

  visit(parser.parse(source), (node) => {
    if (['code', 'html', 'yaml'].includes(node.type)) return SKIP;
    if (['paragraph', 'heading', 'tableCell'].includes(node.type)) {
      texts.push(textOf(node));
      return SKIP;
    }
  });

  return texts.join(' ').replace(/\s+/g, ' ').trim();
}

// The words of a fact's value: its text (Markdown, as plain text), a
// point's name; not numbers and links
const wordsOf = (value) =>
  typeof value === 'string'
    ? /^https?:/.test(value)
      ? []
      : [storyOf(value)]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(wordsOf)
      : [];

/**
 * What the search (app/components/search.gts) looks through: every listed
 * post's title, excerpt, tags by their names, facts and story, the newest
 * first
 */
export function searchIndexOf(posts, language) {
  return posts
    .filter((post) => isListed(post, post.path))
    .sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))
    .map((post) => ({
      id: post.id,
      title: String(post.title ?? post.id),
      date: post.date,
      excerpt: String(post.excerpt ?? ''),
      tags: (post.tags ?? []).map((tag) => tagName(language, tag)).join(' · '),
      facts: Object.entries(post)
        .filter(
          ([key]) =>
            !NOT_FACTS.has(key) && !['id', 'path', 'source'].includes(key),
        )
        .flatMap(([, value]) => wordsOf(value))
        .join(' · '),
      story: storyOf(post.source),
    }));
}
