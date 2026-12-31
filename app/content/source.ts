import { byFolder } from './by-folder.ts';

/**
 * A post's Markdown as written, a chunk of its own loaded when the reader
 * opens it; empty without `show-source: true` in site/index.yaml
 * (lib/vite-plugin-blog.mjs).
 */
const SOURCES = byFolder(
  import.meta.glob<string>('@content/posts/*/*/index.md', {
    query: '?source',
    import: 'default',
  }),
);

export async function sourceOf(id: string): Promise<string> {
  return (await SOURCES.get(id)?.()) ?? '';
}

/**
 * The Markdown's lines, each its tokens in their colours, by Shiki with the
 * grammar VS Code uses: the front matter as YAML, headings, bold, links.
 * Shiki and its grammars load only here, when a reader opens the source;
 * dark, like the lightbox it's shown in.
 */
export interface Token {
  content: string;
  color?: string;
}

export async function highlighted(markdown: string): Promise<Token[][]> {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] =
    await Promise.all([
      import('shiki/core'),
      import('shiki/engine/javascript'),
    ]);
  const highlighter = await createHighlighterCore({
    themes: [import('@shikijs/themes/github-dark')],
    langs: [import('@shikijs/langs/markdown'), import('@shikijs/langs/yaml')],
    engine: createJavaScriptRegexEngine(),
  });

  return highlighter
    .codeToTokens(markdown, { lang: 'markdown', theme: 'github-dark' })
    .tokens.map((line) =>
      line.map(({ content, color }) => ({ content, color })),
    );
}
