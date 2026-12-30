import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';

import { readAll } from '../../lib/content.mjs';
import { searchIndexOf, storyOf } from '../../lib/search.mjs';

const FIXTURES = join(import.meta.dirname, '../fixtures/content');

test('a story as plain text: no front matter, code or HTML', () => {
  const story = storyOf(
    [
      '---',
      'title: Up',
      '---',
      '',
      '## The ridge',
      '',
      'A [link](../a/index.md) and **bold**.',
      '',
      '<!-- a note -->',
      '',
      '```view',
      'view: adventures',
      '```',
      '',
      '| Where | When |',
      '| --- | --- |',
      '| Top | Noon |',
    ].join('\n'),
  );

  assert.equal(story, 'The ridge A link and bold. Where When Top Noon');
});

test('every listed post, the newest first, its tags by name and its facts', () => {
  const index = searchIndexOf(readAll(FIXTURES, 'posts'), {
    messages: { 'tags.munro': 'Munro bagging' },
  });

  assert.deepEqual(
    index.map((post) => post.id),
    [
      '2023-08-04-a-scramble',
      '2022-07-03-big-skyrace',
      '2021-06-02-second-munro',
      '2020-05-01-first-munro',
    ],
    'not the races not run yet (listed: false), not the draft',
  );

  const scramble = index[0];

  assert.match(scramble.tags, /^Munro bagging · /);
  assert.match(scramble.facts, /Switzerland/);
  assert.match(scramble.facts, /the first Munro/, 'a fact in plain text');
  assert.doesNotMatch(scramble.facts, /\]\(|https?:/, 'no links');
  assert.doesNotMatch(scramble.story, /^---|title:/, 'no front matter');
});
