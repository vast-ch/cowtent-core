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

const wordsOf = (query: string) => fold(query).split(/\s+/).filter(Boolean);

// The places of the words in a folded text, overlapping ones merged
function rangesOf(folded: string, words: string[]) {
  const ranges: [number, number][] = [];

  for (const word of words) {
    for (
      let at = folded.indexOf(word);
      at >= 0;
      at = folded.indexOf(word, at + word.length)
    ) {
      ranges.push([at, at + word.length]);
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);

  return ranges.reduce<[number, number][]>((merged, range) => {
    const last = merged.at(-1);

    if (last && range[0] <= last[1]) last[1] = Math.max(last[1], range[1]);
    else merged.push([...range]);

    return merged;
  }, []);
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

/**
 * The posts with every word of the query, in their title, excerpt, tags,
 * facts or story: the best first (a word in the title counts the most),
 * else the newest
 */
export function search(entries: Entry[], query: string): Result[] {
  const words = wordsOf(query);

  if (!words.length) return [];

  return entries
    .map((entry) => {
      const folded = {
        title: fold(entry.title),
        excerpt: fold(entry.excerpt),
        tags: fold(entry.tags),
        facts: fold(entry.facts),
        story: fold(entry.story),
      };
      let score = 0;

      for (const word of words) {
        const weights = (Object.keys(WEIGHTS) as (keyof typeof WEIGHTS)[])
          .filter((field) => folded[field].includes(word))
          .map((field) => WEIGHTS[field]);

        if (!weights.length) return undefined;
        score += Math.max(...weights);
      }

      return { entry, folded, score };
    })
    .filter((found) => found !== undefined)
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST)
    .map(({ entry, folded }) => ({
      id: entry.id,
      title: entry.title,
      date: entry.date,
      titleParts: partsOf(entry.title, rangesOf(folded.title, words)),
      hits: FIELDS.flatMap((field) => {
        const ranges = rangesOf(folded[field], words);

        return ranges.length
          ? [{ field, parts: bitOf(entry[field], ranges) }]
          : [];
      }).slice(0, 2),
    }));
}
