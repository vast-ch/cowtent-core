import MiniSearch from 'minisearch';

import type posts from 'virtual:blog-search';

export type Entry = (typeof posts)[number];

/** Where a post matched, in the order shown under its title */
export const FIELDS = ['excerpt', 'tags', 'facts', 'story'] as const;
export type Field = (typeof FIELDS)[number];

/** A bit of text, `mark` where the query matched it */
export interface Part {
  text: string;
  mark: boolean;
}

export interface Result {
  id: string;
  /** Its title, for the palette's label */
  title: string;
  date?: string;
  titleParts: Part[];
  /** The fields it matched in, but its title: a bit of each around the match */
  hits: { field: Field; parts: Part[] }[];
}

// How much a word found in each field counts
const WEIGHTS = { title: 8, excerpt: 4, tags: 3, facts: 2, story: 1 };
const SEARCHED = Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[];

// The most results shown, and the length of a bit of a long field
const MOST = 20;
const AROUND = 100;

/**
 * Lower case without accents, one character for one: the matches' places
 * in it are theirs in the text (Grütschalp is found by grutschalp)
 */
export const fold = (text: string) =>
  text
    .split('')
    .map((char) => char.normalize('NFD').charAt(0).toLowerCase().charAt(0))
    .join('');

// A word as MiniSearch splits text into them: between spaces and
// punctuation
const WORD = /[^\n\r\p{Z}\p{P}]+/gu;

// The places of the words found in a folded text
function rangesOf(folded: string, terms: Set<string>) {
  return [...folded.matchAll(WORD)]
    .filter(([word]) => terms.has(word))
    .map(({ 0: word, index }): [number, number] => [
      index,
      index + word.length,
    ]);
}

// The text from `from` to `to`, its matches marked
function partsOf(
  text: string,
  ranges: [number, number][],
  from = 0,
  to = text.length,
) {
  const parts: Part[] = [];
  let at = from;

  for (const [start, end] of ranges) {
    if (end <= from || start >= to) continue;
    if (start > at) parts.push({ text: text.slice(at, start), mark: false });
    parts.push({
      text: text.slice(Math.max(start, at), Math.min(end, to)),
      mark: true,
    });
    at = Math.min(end, to);
  }
  if (at < to) parts.push({ text: text.slice(at, to), mark: false });

  return parts;
}

// A long text's bit around its first match, cut between words
function bitOf(text: string, ranges: [number, number][]): Part[] {
  if (text.length <= AROUND) return partsOf(text, ranges);

  const first = ranges[0]![0];
  let from = Math.max(0, first - AROUND / 3);
  let to = Math.min(text.length, from + AROUND);

  if (from > 0) from = text.indexOf(' ', from) + 1 || from;
  // Not from the separator between two facts or tags
  if (text.startsWith('· ', from)) from += 2;
  if (to < text.length) to = text.lastIndexOf(' ', to) || to;

  const parts = partsOf(text, ranges, from, to);

  if (from > 0) parts.unshift({ text: '… ', mark: false });
  if (to < text.length) parts.push({ text: ' …', mark: false });

  return parts;
}

// Each list of posts searched by its index, made the first time
const INDEXES = new WeakMap<Entry[], MiniSearch<Entry>>();

function indexOf(entries: Entry[]) {
  let index = INDEXES.get(entries);

  if (!index) {
    index = new MiniSearch<Entry>({
      fields: SEARCHED,
      processTerm: fold,
      searchOptions: {
        boost: WEIGHTS,
        combineWith: 'AND',
        // "lom" finds Lomond, "lomnd" too: a word of 4 letters and more
        // may have a letter wrong for every 5
        prefix: true,
        fuzzy: (term) => (term.length > 3 ? 0.2 : false),
      },
    });
    index.addAll(entries);
    INDEXES.set(entries, index);
  }

  return index;
}

/**
 * The posts with every word of the query, in their title, excerpt, tags,
 * facts or story, the start of a word or with a typo too (MiniSearch): the
 * best first, a word in the title counting the most. The words of each
 * that matched are marked.
 */
export function search(entries: Entry[], query: string): Result[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));

  return indexOf(entries)
    .search(query)
    .slice(0, MOST)
    .map(({ id, terms }) => {
      const entry = byId.get(id as string)!;
      const found = new Set(terms);

      return {
        id: entry.id,
        title: entry.title,
        date: entry.date,
        titleParts: partsOf(entry.title, rangesOf(fold(entry.title), found)),
        hits: FIELDS.flatMap((field) => {
          const ranges = rangesOf(fold(entry[field]), found);

          return ranges.length
            ? [{ field, parts: bitOf(entry[field], ranges) }]
            : [];
        }).slice(0, 2),
      };
    });
}
