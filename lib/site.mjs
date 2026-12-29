import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';

import { THEMES } from './themes.mjs';

/**
 * The settings of a blog: core's site/ folder, every one at its default
 * and explained, with the blog's own site/ on top, key by key.
 */
const CORE = join(import.meta.dirname, '../site');

/**
 * A settings folder as one map: its index.yaml, and each other
 * <name>.yaml as the key <name> of it (site/menu.yaml is menu:)
 */
export function readFolder(dir) {
  if (!existsSync(dir)) return {};

  const index = join(dir, 'index.yaml');
  const settings = existsSync(index)
    ? (parse(readFileSync(index, 'utf8')) ?? {})
    : {};

  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.yaml') || file === 'index.yaml') continue;
    settings[file.slice(0, -'.yaml'.length)] = parse(
      readFileSync(join(dir, file), 'utf8'),
    );
  }

  return settings;
}

/**
 * The fields of the posts' front matter (data:, site/data.yaml): core's,
 * the blog's in the place of core's of the same name
 */
export function dataOf(contentDir) {
  return {
    ...readFolder(CORE).data,
    ...readFolder(join(contentDir, 'site')).data,
  };
}

/**
 * The menu as a tree (site/menu.yaml): each entry a label: with a page:
 * it links to (index the home), or with items:, entries under it, a
 * heading that's no link
 */
export function menuOf(entries) {
  return entries.map(({ label, page, items }) =>
    items
      ? { label: String(label), items: menuOf(items) }
      : {
          label: String(label),
          route: String(page) === 'index' ? 'index' : 'page',
          id: String(page),
        },
  );
}

export function readSite(contentDir) {
  const settings = readFolder(join(contentDir, 'site'));
  const site = { ...readFolder(CORE), ...settings };

  const colours = settings.colours ?? [];

  if (
    !Array.isArray(colours) ||
    colours.length > 7 ||
    !colours.every((hex) => /^#[0-9a-f]{6}$/i.test(String(hex)))
  ) {
    throw new Error(
      `site/index.yaml: colours must be a list of at most seven like "#0e7490", got ${JSON.stringify(colours)}`,
    );
  }

  const scaleColours = settings['scale-colours'] ?? [];

  if (
    !Array.isArray(scaleColours) ||
    scaleColours.length === 1 ||
    !scaleColours.every((hex) => /^#[0-9a-f]{6}$/i.test(String(hex)))
  ) {
    throw new Error(
      `site/index.yaml: scale-colours must be two or more like "#bbf7d0", the lowest value's first, got ${JSON.stringify(scaleColours)}`,
    );
  }

  // No slash at the end: paths start with one. Without url: in site/index.yaml,
  // the address the host gave the site (hostAddress)
  const host = String(
    site.url || hostAddress(process.env) || 'http://localhost:4200',
  ).replace(/\/+$/, '');

  return {
    title: String(site.title),
    shortTitle: String(site['short-title'] ?? site.title),
    description: String(site.description),
    owner: String(site.owner),
    host,
    // Where the site starts on its host, with a slash at both ends:
    // /cowtent-starter/ on https://vast-ch.github.io/cowtent-starter
    base: `${new URL(host).pathname.replace(/\/+$/, '')}/`,
    email: String(site.email),
    navigation: menuOf(site.menu ?? []),
    language: String(site.language),
    // A theme it doesn't know is the default one
    theme: THEMES.includes(site.theme) ? site.theme : THEMES[0],
    themes: THEMES,
    themeSwitcher: site['theme-switcher'] === true,
    showSource: site['show-source'] === true,
    colours: colours.map(String),
    scaleColours: scaleColours.map(String),
  };
}

/**
 * The address the host gave the site, from its build environment, each
 * only where that host's own flag is set, so that an unrelated URL never
 * leaks in. Cloudflare Pages has no production address in it: a blog
 * there writes url: in site/index.yaml.
 */
function hostAddress(env) {
  // GitHub Pages: the workflow passes the address actions/configure-pages
  // gives
  if (env.SITE_URL) return env.SITE_URL;
  // Netlify: the primary domain, its own once it has one
  if (env.NETLIFY === 'true' && env.URL) return env.URL;
  // Vercel: the production domain, without https://
  if (env.VERCEL === '1' && env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  // Render: the onrender.com address
  if (env.RENDER === 'true' && env.RENDER_EXTERNAL_URL) {
    return env.RENDER_EXTERNAL_URL;
  }

  return undefined;
}
