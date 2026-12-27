import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SCALE_COLOURS, scaleColour } from '../../lib/table-format.mjs';

test('a colour scale spreads its colours evenly, straight lines in between', () => {
  const [green, yellow, red] = SCALE_COLOURS;
  const mix = (to, part, from) =>
    `color-mix(in oklch, ${to} ${part}%, ${from})`;

  assert.equal(scaleColour(0), mix(yellow, 0, green), 'the lowest, green');
  assert.equal(scaleColour(0.25), mix(yellow, 50, green));
  assert.equal(scaleColour(0.5), mix(red, 0, yellow), 'the middle, yellow');
  assert.equal(scaleColour(0.75), mix(red, 50, yellow));
  assert.equal(scaleColour(1), mix(red, 100, yellow), 'the highest, red');

  const five = ['#1', '#2', '#3', '#4', '#5'];

  assert.equal(
    scaleColour(0.6, five),
    mix('#4', 40, '#3'),
    'a blog’s own, five',
  );
  assert.equal(scaleColour(0.5, ['#a', '#b']), mix('#b', 50, '#a'), 'two');
  assert.equal(
    scaleColour(1.5, ['#a', '#b']),
    mix('#b', 100, '#a'),
    'never past the end',
  );
});
