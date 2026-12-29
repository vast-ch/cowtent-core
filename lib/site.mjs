import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { parse } from 'yaml';

import { THEMES } from './themes.mjs';

/**
 * The settings of a blog: core's site/index.yaml, every one at its default
 * and explained, with the blog's own site/index.yaml on top.
 */
const CORE = join(import.meta.dirname, '../site/index.yaml');

/**
 * The menu as a tree: each entry a label: with a page: it links to (index
 * the home), or with items:, entries under it, a heading that's no link
 */
export function menuOf(entries, where) {
  if (!Array.isArray(entries)) {
    throw new Error(`site/index.yaml: ${where} must be a list of entries`);
  }

  return entries.map((entry, i) => {
    const at = `${where}[${i}]`;
    const { label, page, items } = entry ?? {};

    if (label === undefined || label === null) {
      throw new Error(`site/index.yaml: ${at} needs a label:`);
    }
    if ((page === undefined) === (items === undefined)) {
      throw new Error(
        `site/index.yaml: ${at} (${label}) needs either page:, the page it links to, or items:, the entries under it`,
      );
    }

    return items === undefined
      ? {
          label: String(label),
          route: String(page) === 'index' ? 'index' : 'page',
          id: String(page),
        }
      : { label: String(label), items: menuOf(items, `${at}.items`) };
  });
}

export function readSite(contentDir) {
  const file = join(contentDir, 'site', 'index.yaml');
  const settings = existsSync(file)
    ? (parse(readFileSync(file, 'utf8')) ?? {})
    : {};

  const site = { ...parse(readFileSync(CORE, 'utf8')), ...settings };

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
    navigation: menuOf(site.menu ?? [], 'menu'),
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
