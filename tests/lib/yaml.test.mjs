import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { namesIn, readYaml } from '../../lib/yaml.mjs';
import { readViews } from '../../lib/views.mjs';
import { readLanguage } from '../../lib/language.mjs';

const folder = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-yaml-'));

  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), text);
  }

  return dir;
};

test('<name>.yaml or <name>/index.yaml, each <name>/<key>.yaml its key', () => {
  const dir = folder({
    'a.yaml': 'x: 1\n',
    'b/index.yaml': 'x: 2\n',
    'b/y.yaml': '3\n',
    'b/z/index.yaml': 'w: 4\n',
    'c/list.yaml': '- one\n- two\n',
  });

  assert.deepEqual(readYaml(join(dir, 'a')), { x: 1 });
  assert.deepEqual(readYaml(join(dir, 'b')), { x: 2, y: 3, z: { w: 4 } });
  assert.deepEqual(readYaml(join(dir, 'c')), { list: ['one', 'two'] });
  assert.equal(readYaml(join(dir, 'none')), undefined);
  assert.deepEqual(namesIn(dir), ['a', 'b', 'c']);
});

test('a view and a language can be folders too', () => {
  const blog = folder({
    'views/lists/hikes/index.yaml': 'as: table\n',
    'views/lists/hikes/columns.yaml': '- title\n- distance\n',
    'languages/en/tags.yaml': 'alp: Alp\n',
  });

  assert.deepEqual(readViews(blog).get('hikes').settings.columns, [
    'title',
    'distance',
  ]);
  assert.equal(readLanguage(blog, 'en').t('tags.alp'), 'Alp');
});
