import { module, test } from 'qunit';

import { fold, search } from '../../app/content/search.ts';

import type { Entry } from '../../app/content/search.ts';

const entry = (id: string, fields: Partial<Entry>): Entry => ({
  id,
  title: id,
  excerpt: '',
  tags: '',
  facts: '',
  story: '',
  ...fields,
});

const marked = (parts: { text: string; mark: boolean }[]) =>
  parts.map((part) => (part.mark ? `[${part.text}]` : part.text)).join('');

module('Unit | search', function () {
  test('lower case without accents, one character for one', function (assert) {
    assert.strictEqual(fold('Grütschalp Älpli'), 'grutschalp alpli');
    assert.strictEqual(fold('Grütschalp').length, 'Grütschalp'.length);
  });

  test('every word somewhere, a word in the title first', function (assert) {
    const entries = [
      entry('story', { story: 'Up the ridge to the summit.' }),
      entry('title', { title: 'The ridge', excerpt: 'A summit.' }),
      entry('half', { story: 'Only the ridge.' }),
    ];

    assert.deepEqual(
      search(entries, 'RIDGE summit').map((result) => result.id),
      ['title', 'story'],
    );
    assert.deepEqual(
      search(entries, '   '),
      [],
      'nothing typed, nothing found',
    );
  });

  test('the matches marked, a long text only around them', function (assert) {
    const story = `${'Lorem ipsum dolor. '.repeat(10)}Then Grütschalp, and ${'more words here. '.repeat(10)}`;
    const [result] = search(
      [entry('a', { title: 'Grütschalp', story })],
      'grutschalp',
    );

    assert.strictEqual(marked(result!.titleParts), '[Grütschalp]');

    const hit = result!.hits.find(({ field }) => field === 'story')!;
    const text = marked(hit.parts);

    assert.true(text.includes('Then [Grütschalp], and'), text);
    assert.true(text.startsWith('… '), text);
    assert.true(text.endsWith(' …'), text);
    assert.true(text.length < 130, text);
  });
});
