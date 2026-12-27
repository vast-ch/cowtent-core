import { module, test } from 'qunit';

import { readPicks, writePicks } from '../../app/content/table-filter.ts';

module('Unit | table filter in the address', function () {
  test('each column by its key, its values after it', function (assert) {
    const picks = new Map([
      ['country', ['Scotland', 'Norway']],
      ['distance', ['< 20 km']],
      ['empty', []],
    ]);
    const param = writePicks(picks);

    assert.strictEqual(param, 'country:Scotland,Norway;distance:< 20 km');
    assert.deepEqual(
      [...readPicks(param)],
      [
        ['country', ['Scotland', 'Norway']],
        ['distance', ['< 20 km']],
      ],
    );
  });

  test("a value's own separators survive", function (assert) {
    const picks = new Map([['Where', ['Bern, Thun; 50%: yes']]]);

    assert.deepEqual([...readPicks(writePicks(picks))], [...picks]);
  });

  test('nothing picked is no parameter', function (assert) {
    assert.strictEqual(writePicks(new Map()), null);
    assert.strictEqual(readPicks(null).size, 0);
    assert.strictEqual(readPicks('nonsense').size, 0);
  });
});
