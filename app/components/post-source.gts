import { on } from '@ember/modifier';
import Component from '@glimmer/component';
import { tracked } from '@glimmer/tracking';
import { htmlSafe } from '@ember/template';

import { modifier } from 'ember-modifier';
import { t } from 'ember-intl';

import { highlighted, sourceOf } from '../content/source.ts';
import { Facts } from './facts.gts';
import { Lightbox } from './lightbox.gts';
import { Prose } from './prose.gts';

import type { ComponentLike } from '@glint/template';
import type { Token } from '../content/source.ts';
import type { Facts as FactRows, Post } from '../content/schemas.ts';

type Pair = [markdown: number, post: number];

/** Where `element` is in the scrolled `pane`, from the pane's top */
const offset = (pane: HTMLElement, element: HTMLElement) =>
  element.getBoundingClientRect().top -
  pane.getBoundingClientRect().top +
  pane.scrollTop;

/**
 * The places that belong together, as scroll positions of each side: the
 * front matter's first fact (`first`) and the facts table, then each block
 * of the story and the line of the Markdown it starts on (data-source-line,
 * from lib/markdown.mjs), from the tops to the ends. Measured anew each
 * time: photos that load change the heights.
 */
function pairsOf(
  markdown: HTMLElement,
  post: HTMLElement,
  first: string | undefined,
): Pair[] {
  const lines = [...markdown.querySelectorAll<HTMLElement>('.line')];
  const end: Pair = [
    markdown.scrollHeight - markdown.clientHeight,
    post.scrollHeight - post.clientHeight,
  ];
  const pairs: Pair[] = [[0, 0]];
  const facts = post.querySelector<HTMLElement>('[data-test-facts]');
  // The facts are the front matter's keys: the first one's line
  const factsLine = first
    ? lines.find((line) => line.textContent.startsWith(`${first}:`))
    : undefined;

  if (facts && factsLine)
    pairs.push([offset(markdown, factsLine), offset(post, facts)]);

  for (const block of post.querySelectorAll<HTMLElement>(
    '[data-source-line]',
  )) {
    const line = lines[Number(block.dataset['sourceLine']) - 1];

    if (line) pairs.push([offset(markdown, line), offset(post, block)]);
  }

  // Both ends together, and only forwards on both sides
  return [...pairs.filter(([a, b]) => a < end[0] && b < end[1]), end].filter(
    (pair, index, all) =>
      index === 0 ||
      (pair[0] > all[index - 1]![0] && pair[1] >= all[index - 1]![1]),
  );
}

/** A scroll position on one side to the other's, between two pairs */
function across(pairs: Pair[], at: number, from: 0 | 1): number {
  const to = from === 0 ? 1 : 0;
  const next = pairs.findIndex((pair) => pair[from] > at);

  if (next <= 0) return next === 0 ? 0 : pairs.at(-1)![to];

  const [a, b] = [pairs[next - 1]!, pairs[next]!];

  return a[to] + ((at - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}

/**
 * Either side scrolled, the other follows to the same place. Its own
 * scroll, caused by this, doesn't scroll back.
 */
function together(
  markdown: HTMLElement,
  post: HTMLElement,
  first: string | undefined,
) {
  let following: HTMLElement | undefined;
  let frame = 0;

  const follow = (event: Event) => {
    const side = event.currentTarget as HTMLElement;

    if (following === side) {
      following = undefined;
      return;
    }

    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const from = side === markdown ? 0 : 1;
      const other = from === 0 ? post : markdown;
      const top = Math.round(
        across(pairsOf(markdown, post, first), side.scrollTop, from),
      );

      if (Math.abs(other.scrollTop - top) < 1) return;
      following = other;
      other.scrollTop = top;
    });
  };

  markdown.addEventListener('scroll', follow, { passive: true });
  post.addEventListener('scroll', follow, { passive: true });

  return () => {
    cancelAnimationFrame(frame);
    markdown.removeEventListener('scroll', follow);
    post.removeEventListener('scroll', follow);
  };
}

// A token's colour
const colourOf = (token: Token) =>
  token.color ? htmlSafe(`color: ${token.color}`) : undefined;

/**
 * "Show the source" (show-source: true in site/index.yaml): the post's Markdown
 * as written, its syntax coloured (app/content/source.ts), next to the
 * post it makes, the facts and the story, in a full-screen lightbox,
 * scrolled together. On a phone, one above the other.
 */
export class PostSource extends Component<{
  Args: { post: Post; body?: ComponentLike; facts?: FactRows };
}> {
  @tracked isOpen = false;
  @tracked lines?: Token[][];
  // The Markdown's pane, for the post's to scroll with
  markdown?: HTMLElement;

  open = async () => {
    this.isOpen = true;

    if (this.lines !== undefined) return;

    this.lines = await highlighted(await sourceOf(this.args.post.id));
  };

  get first() {
    return this.args.facts?.rows[0]?.key;
  }

  source = modifier((element: HTMLElement) => {
    this.markdown = element;
  });

  // The post's pane scrolls with the Markdown's, once it's there
  scrolls = modifier((post: HTMLElement, [lines]: [Token[][] | undefined]) =>
    lines && this.markdown
      ? together(this.markdown, post, this.first)
      : undefined,
  );

  close = () => {
    this.isOpen = false;
  };

  <template>
    <button
      type="button"
      class="mt-12 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-stone-600 ring-1 ring-stone-300 hover:text-colour-1-700 hover:ring-colour-1-300"
      data-test-show-source
      {{on "click" this.open}}
    >
      <svg viewBox="0 0 24 24" class="size-4" aria-hidden="true">
        <path
          d="M8 7l-5 5 5 5M16 7l5 5-5 5"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      {{t "post.source.show"}}
    </button>

    <Lightbox
      @isOpen={{this.isOpen}}
      @onClose={{this.close}}
      @label={{@post.title}}
      @closeLabel={{t "post.source.close"}}
    >
      <div
        class="grid min-h-0 flex-1 grid-rows-2 gap-3 px-3 pb-3 lg:grid-cols-2 lg:grid-rows-1"
      >
        <div
          class="post-source min-h-0 overflow-auto rounded-xl bg-[#24292e] p-4 text-sm/6 text-[#e1e4e8]"
          data-test-source
          {{this.source}}
        >
          {{#if this.lines}}
            <code class="block">{{#each this.lines as |line|}}<span
                  class="line block min-h-lh [overflow-wrap:anywhere] whitespace-pre-wrap"
                >{{#each line as |token|}}<span
                      style={{colourOf token}}
                    >{{token.content}}</span>{{/each}}</span>{{/each}}</code>
          {{else}}
            <p class="text-slate-400">{{t "post.source.loading"}}</p>
          {{/if}}
        </div>
        <div
          class="min-h-0 overflow-auto rounded-xl bg-stone-50 p-6 text-stone-900 sm:p-8"
          data-test-source-post
          {{this.scrolls this.lines}}
        >
          <h1 class="font-display text-3xl font-semibold">{{@post.title}}</h1>
          <div class="mt-8">
            {{#if @facts}}
              <Facts @facts={{@facts}} @section={{@post.section}} />
            {{/if}}
            {{#if @body}}
              <Prose @body={{@body}} />
            {{/if}}
          </div>
        </div>
      </div>
    </Lightbox>
  </template>
}
