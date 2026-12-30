import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { readSite } from '../../lib/site.mjs';

function site(yaml) {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-site-'));
  mkdirSync(join(dir, 'site'));
  writeFileSync(join(dir, 'site', 'index.yaml'), yaml);

  return readSite(dir);
}

test('the theme is alps unless site/index.yaml picks one it knows', () => {
  assert.equal(site('').theme, 'alps');
  assert.equal(site('theme: night').theme, 'night');
  assert.equal(site('theme: nightt').theme, 'alps');
});

test('the theme switcher is off unless site/index.yaml turns it on', () => {
  assert.equal(site('').themeSwitcher, false);
  assert.equal(site('theme-switcher: true').themeSwitcher, true);
});

test('"Show the source" is off unless site/index.yaml turns it on', () => {
  assert.equal(site('').showSource, false);
  assert.equal(site('show-source: yes please').showSource, false);
  assert.equal(site('show-source: true').showSource, true);
});

function withEnv(env, run) {
  const saved = Object.fromEntries(
    Object.keys(env).map((name) => [name, process.env[name]]),
  );

  Object.assign(process.env, env);
  try {
    return run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

test("the address is site/index.yaml's url:, else the one the host gave the site", () => {
  const none = {
    SITE_URL: '',
    NETLIFY: '',
    URL: '',
    VERCEL: '',
    VERCEL_PROJECT_PRODUCTION_URL: '',
    RENDER: '',
    RENDER_EXTERNAL_URL: '',
  };

  withEnv(none, () => {
    assert.equal(site('').host, 'http://localhost:4200');
    assert.equal(site('url: https://bella.ch/').host, 'https://bella.ch');
  });
  withEnv({ ...none, SITE_URL: 'https://bella.github.io/blog' }, () => {
    assert.equal(site('').host, 'https://bella.github.io/blog');
    assert.equal(site('').base, '/blog/');
  });
  withEnv(
    { ...none, NETLIFY: 'true', URL: 'https://bella.netlify.app' },
    () => {
      assert.equal(site('').host, 'https://bella.netlify.app');
      assert.equal(site('url: https://bella.ch').host, 'https://bella.ch');
    },
  );
  withEnv(
    { ...none, VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'bella.vercel.app' },
    () => assert.equal(site('').host, 'https://bella.vercel.app'),
  );
  withEnv(
    {
      ...none,
      RENDER: 'true',
      RENDER_EXTERNAL_URL: 'https://bella.onrender.com',
    },
    () => assert.equal(site('').host, 'https://bella.onrender.com'),
  );
  withEnv({ ...none, URL: 'https://elsewhere.example' }, () => {
    assert.equal(site('').host, 'http://localhost:4200', 'URL only on Netlify');
  });
});

test("a blog's own colours over the theme's: a list of at most seven", () => {
  assert.deepEqual(site('').colours, []);
  assert.deepEqual(site('colours: ["#ff1493", "#00E5FF"]').colours, [
    '#ff1493',
    '#00E5FF',
  ]);
  assert.throws(() => site('colours: ["pink"]'), /colours must be/);
  assert.throws(() => site(`colours: [${'"#000000",'.repeat(8)}]`), /seven/);
});

test('the colour scale of tables: two or more colours, the lowest first', () => {
  assert.deepEqual(site('').scaleColours, []);
  assert.deepEqual(
    site('scale-colours: ["#bbf7d0", "#fde68a", "#f87171"]').scaleColours,
    ['#bbf7d0', '#fde68a', '#f87171'],
  );
  assert.throws(
    () => site('scale-colours: ["#bbf7d0"]'),
    /scale-colours must be two or more/,
  );
  assert.throws(
    () => site('scale-colours: [green, red]'),
    /scale-colours must be two or more/,
  );
});

test("without site/index.yaml every setting is core's", () => {
  const settings = readSite(mkdtempSync(join(tmpdir(), 'cowtent-site-')));

  assert.equal(settings.title, 'My outdoor blog');
  assert.equal(settings.language, 'en');
  assert.deepEqual(settings.navigation, []);
});

test('the menu: links to pages, and headings over entries of their own, each link with the pages of a post its page opens', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-site-'));

  mkdirSync(join(dir, 'site'));
  writeFileSync(
    join(dir, 'site', 'menu.yaml'),
    '- { label: Home, page: index }\n- label: Races\n  items:\n    - { label: Year by year, page: races-all }\n',
  );

  // Core's pages: the home's list opens ../adventure/index.md, the races
  // table ../race/index.md
  assert.deepEqual(readSite(dir).navigation, [
    { label: 'Home', route: 'index', id: 'index', opens: ['adventure'] },
    {
      label: 'Races',
      items: [
        {
          label: 'Year by year',
          route: 'page',
          id: 'races-all',
          opens: ['race'],
        },
      ],
    },
  ]);
});

test('site/<name>.yaml is the key <name> of site/index.yaml', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cowtent-site-'));

  mkdirSync(join(dir, 'site'));
  writeFileSync(
    join(dir, 'site', 'index.yaml'),
    'menu:\n  - { label: Home, page: index }\n',
  );
  writeFileSync(join(dir, 'site', 'theme.yaml'), 'night\n');

  const settings = readSite(dir);

  assert.equal(settings.theme, 'night');
  assert.deepEqual(settings.navigation, [
    { label: 'Home', route: 'index', id: 'index', opens: ['adventure'] },
  ]);
});
