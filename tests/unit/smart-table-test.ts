import { module, test } from 'qunit';

import {
  dateOf,
  filterOf,
  kindOf,
  matches,
  normalise,
  numberOf,
  sortedOrder,
} from '../../app/content/smart-table.ts';

import type { Kind, Picked } from '../../app/content/smart-table.ts';

/** The column's cells in the order a sort puts them */
const sort = (
  cells: string[],
  direction: 'ascending' | 'descending' = 'ascending',
  kind?: Kind,
) =>
  sortedOrder(
    cells.map((cell) => [cell]),
    0,
    direction,
    kind,
  ).map((index) => cells[index]);

module('Unit | smart table', function () {
  test('numbers sort as numbers, not as text', function (assert) {
    assert.deepEqual(sort(['10', '9', '100', '-3', '0']), [
      '-3',
      '0',
      '9',
      '10',
      '100',
    ]);
    assert.deepEqual(
      sort(['CHF 1,249', 'CHF 949', 'CHF 79', "2'548 m"]),
      ['CHF 79', 'CHF 949', 'CHF 1,249', "2'548 m"],
      'units, thousands with a comma or an apostrophe',
    );
    assert.deepEqual(sort(['CHF 949', 'CHF 1,249', 'CHF 79'], 'descending'), [
      'CHF 1,249',
      'CHF 949',
      'CHF 79',
    ]);
  });

  test('decimal numbers sort as decimal numbers', function (assert) {
    assert.deepEqual(sort(['3.5', '3.25', '12.1', '0.75', '3']), [
      '0.75',
      '3',
      '3.25',
      '3.5',
      '12.1',
    ]);
    assert.deepEqual(
      sort(['2,5 km', '2,25 km', '10,1 km']),
      ['2,25 km', '2,5 km', '10,1 km'],
      'a decimal comma',
    );
    assert.strictEqual(numberOf('½ day'), 0.5);
    assert.strictEqual(numberOf('5:36'), 336, 'a time is in minutes');
    assert.deepEqual(sort(['10:05', '5:36', '0:45']), [
      '0:45',
      '5:36',
      '10:05',
    ]);
  });

  test('dates sort as dates', function (assert) {
    assert.deepEqual(sort(['2026-12-05', '2025-01-31', '2026-02-01']), [
      '2025-01-31',
      '2026-02-01',
      '2026-12-05',
    ]);
    assert.deepEqual(
      sort(['5.12.2026', '19.12.2026', '01.11.2026']),
      ['01.11.2026', '5.12.2026', '19.12.2026'],
      'day first, as in Europe, not as numbers',
    );
    assert.deepEqual(
      sort(['5 December 2026', '30 April 2027', 'Nov 1, 2026']),
      ['Nov 1, 2026', '5 December 2026', '30 April 2027'],
      'month names',
    );
    assert.strictEqual(dateOf('5. Dezember 2026'), Date.UTC(2026, 11, 5));
    assert.strictEqual(
      dateOf('19.12.2026-03.01.2027'),
      Date.UTC(2026, 11, 19),
      'a span sorts by its start',
    );
    assert.strictEqual(kindOf(['2026-12-05', '5.12.2026', '']), 'date');
  });

  test('text sorts alphabetically, numbers in it by their value', function (assert) {
    assert.deepEqual(
      sort(['banana', 'Apple', 'cherry', 'Äpfel']),
      ['Äpfel', 'Apple', 'banana', 'cherry'],
      'Ä as A, upper and lower case alike',
    );
    assert.deepEqual(sort(['Item 10', 'Item 2', 'Item 1']), [
      'Item 1',
      'Item 2',
      'Item 10',
    ]);
    assert.strictEqual(kindOf(['Everyone', 'Residents', 'Everyone']), 'text');
  });

  test('empty cells go last, either way', function (assert) {
    assert.deepEqual(sort(['20', '-', '3', '', '100']), [
      '3',
      '20',
      '100',
      '-',
      '',
    ]);
    assert.deepEqual(sort(['20', '-', '3', '', '100'], 'descending'), [
      '100',
      '20',
      '3',
      '-',
      '',
    ]);
    assert.deepEqual(
      sort(['CHF 63', 'included', 'CHF 10', 'CHF 30'], 'ascending'),
      ['CHF 10', 'CHF 30', 'CHF 63', 'included'],
      'in a column of numbers, a cell without one goes last',
    );
  });

  test('equal ones keep their order', function (assert) {
    assert.deepEqual(
      sortedOrder(
        [
          ['b', '1'],
          ['a', '2'],
          ['b', '3'],
        ],
        0,
        'ascending',
      ),
      [1, 0, 2],
    );
  });

  test("a table of posts' filter sorts its values by theirs: stars by number", function (assert) {
    assert.deepEqual(
      filterOf(['★★★★☆', '★★☆☆☆', '★★★★★', '★★☆☆☆'], 'number', 'choices', [
        '4',
        '2',
        '5',
        '2',
      ]),
      { type: 'choices', values: ['★★☆☆☆', '★★★★☆', '★★★★★'] },
    );
    assert.deepEqual(
      filterOf(['10', '9', '10', '9'], 'number', 'choices'),
      { type: 'choices', values: ['9', '10'] },
      'numbers by number, not as text',
    );
  });

  test('a column of few values filters by them, a single emoji too', function (assert) {
    const filter = filterOf(['✅', '❌', '✅', '❓¹', '❓²', '✅']);

    assert.deepEqual(
      filter,
      { type: 'choices', values: ['✅', '❌', '❓'] },
      'the footnote marks are not part of the value',
    );
    assert.strictEqual(normalise('  ❓³ '), '❓');
    assert.deepEqual(
      filterOf(['1', '2', '3', '4', '5', '6', '7', '8', '9']),
      { type: 'none' },
      'every row different: nothing to filter by',
    );
    assert.deepEqual(filterOf(['same', 'same']), { type: 'none' });
    assert.deepEqual(
      filterOf([
        'CHF 63',
        'CHF 63 from 3 days',
        'CHF 63',
        '✅',
        'CHF 63',
        'CHF 63 from 3 days',
        'CHF 63',
      ]),
      { type: 'choices', values: ['CHF 63', 'CHF 63 from 3 days', '✅'] },
      'values that repeat',
    );
    assert.deepEqual(
      filterOf([
        'CHF 30',
        'CHF 30',
        'CHF 38',
        'CHF 99',
        'CHF 199',
        'CHF 249',
        'CHF 449',
      ]),
      { type: 'none' },
      'one value twice is not enough: 6 values in 7 rows',
    );
  });

  test('rows match what is picked in every column', function (assert) {
    const rows = [
      ['AlpsPass', '✅', '✅', 'CHF 949'],
      ['Winter Pass', '❌', '✅', 'CHF 449'],
      ['Ski pass', '✅', '❓¹', 'CHF 79'],
      ['Mürren day', '❌', '❌', 'CHF 61'],
    ];
    const shown = (picked: Map<number, Picked>) =>
      rows.filter((row) => matches(row, picked)).map((row) => row[0]);

    assert.deepEqual(
      shown(new Map([[1, new Set(['✅'])]])),
      ['AlpsPass', 'Ski pass'],
      'one emoji',
    );
    assert.deepEqual(
      shown(
        new Map<number, Picked>([
          [1, new Set(['✅'])],
          [2, new Set(['✅'])],
        ]),
      ),
      ['AlpsPass'],
      'each column',
    );
    assert.deepEqual(
      shown(new Map([[2, new Set(['✅', '❓'])]])),
      ['AlpsPass', 'Winter Pass', 'Ski pass'],
      'any of a column’s values, a footnote mark or not',
    );
    assert.deepEqual(
      shown(new Map<number, Picked>([[1, new Set()]])),
      ['AlpsPass', 'Winter Pass', 'Ski pass', 'Mürren day'],
      'nothing picked shows all',
    );
  });
});
