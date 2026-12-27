import { test } from 'node:test';
import assert from 'node:assert/strict';

import { evaluate, namesOf, parse, tabOf } from '../../lib/expression.mjs';

const names = ['distance', 'ascent', 'time', 'date', 'category-position'];
const value = (source, values) => evaluate(parse(source, names), values);

test('an expression works out a value from the columns', () => {
  assert.equal(
    value('ascent / (distance * 10)', { ascent: 3000, distance: 30 }),
    10,
  );
  assert.equal(
    value('distance + ascent / 100', { ascent: 1500, distance: 20 }),
    35,
  );
  assert.equal(value('-distance + 2', { distance: 5 }), -3);
  assert.equal(value('year(date)', { date: '2025-08-22' }), 2025);
  assert.equal(value('max(distance, ascent)', { distance: 5, ascent: 9 }), 9);
  assert.equal(value('category-position * 2', { 'category-position': 4 }), 8);
});

test('count() is one a row, so its total is the rows', () => {
  assert.equal(evaluate(parse('count()', []), {}), 1);
});

test('a column without a value, or a division by zero, leaves it empty', () => {
  assert.equal(value('ascent / distance', { ascent: 300 }), undefined);
  assert.equal(
    value('ascent / distance', { ascent: 300, distance: 0 }),
    undefined,
  );
  assert.equal(value('year(date)', {}), undefined);
});

test('a mistake in an expression says what it is', () => {
  assert.throws(() => parse('pace * 2', names), /no column pace/);
  assert.throws(() => parse('distance +', names), /ends too soon/);
  assert.throws(() => parse('(distance', names), /expected "\)"/);
  assert.throws(() => parse('distance ^ 2', names), /"\^" is not/);
  assert.throws(() => parse('sqrt(distance)', names), /no function sqrt/);
  assert.throws(() => parse('distance 2', names), /more after/);
});

test('the columns an expression needs', () => {
  assert.deepEqual(namesOf(parse('ascent / (distance * 10)', names)), [
    'ascent',
    'distance',
  ]);
});

test('a tab is its name, or worked out: year(today()) is this year', () => {
  assert.equal(tabOf('2025'), '2025');
  assert.equal(tabOf('Sky race'), 'Sky race');
  assert.equal(tabOf('year(today())'), String(new Date().getFullYear()));
  assert.throws(
    () => tabOf('year(tomorrow())'),
    /there is no function tomorrow/,
  );
});
