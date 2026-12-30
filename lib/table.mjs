import { visit } from 'unist-util-visit';

/**
 * A table that sorts or filters says so in a comment on the line above it,
 * which Obsidian, GitHub and the feed don't show:
 *
 *   <!-- sort filter -->
 *   | Pass | Skiing | Price |
 *   |------|--------|-------|
 *
 * `sort` makes its columns sortable, `filter` adds the Filter button, one
 * or both, in any order. The comment goes, the table gets `data-sort` and
 * `data-filter`: a SmartTable on the site (lib/markdown.mjs,
 * app/components/view-block.gts), a plain table in the feed. Any other
 * table stays as it is.
 */
const MARK = /^<!--\s*((?:sort|filter)(?:[\s,]+(?:sort|filter))*)\s*-->$/i;

export function remarkTableMarks() {
  return (tree) => {
    visit(tree, 'table', (node, index, parent) => {
      const before = index > 0 ? parent.children[index - 1] : undefined;
      const match =
        before?.type === 'html' ? before.value.trim().match(MARK) : null;

      if (!match) return;

      const words = match[1].toLowerCase().split(/[\s,]+/);

      node.data = {
        ...node.data,
        hProperties: {
          ...node.data?.hProperties,
          ...(words.includes('sort') && { dataSort: '' }),
          ...(words.includes('filter') && { dataFilter: '' }),
        },
      };
      parent.children.splice(index - 1, 1);

      return index;
    });
  };
}
