import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

import { parse } from 'yaml';

/**
 * YAML read the same way everywhere (site/, views/, languages/): the
 * thing called <name> is <name>.yaml, or <name>/index.yaml, and each
 * <name>/<key>.yaml (or <name>/<key>/index.yaml) is its key <key>:, by the
 * same rule. site/menu.yaml is menu: of site/index.yaml; views/races-all/
 * filter.yaml would be filter: of views/races-all.yaml.
 *
 * Undefined when there is none of it.
 */
export function readYaml(base) {
  const own = [`${base}.yaml`, join(base, 'index.yaml')]
    .filter((file) => existsSync(file))
    .map((file) => parse(readFileSync(file, 'utf8')));
  const keys = isFolder(base) ? namesIn(base).filter((n) => n !== 'index') : [];

  if (!own.length && !keys.length) return undefined;
  // A list or a word, as it is (site/menu.yaml)
  if (own.length === 1 && !keys.length) return own[0];

  return Object.assign(
    {},
    ...own,
    ...keys.map((key) => ({ [key]: readYaml(join(base, key)) })),
  );
}

/**
 * The names of the things in a folder by the rule of readYaml: <name>.yaml
 * and <name>/ alike, each once, in order
 */
export function namesIn(dir) {
  if (!isFolder(dir)) return [];

  const names = readdirSync(dir)
    .filter(
      (entry) =>
        entry.endsWith('.yaml') ||
        (isFolder(join(dir, entry)) && hasYaml(join(dir, entry))),
    )
    .map((entry) => basename(entry, '.yaml'));

  return [...new Set(names)].sort();
}

const isFolder = (path) => existsSync(path) && statSync(path).isDirectory();

const hasYaml = (dir) =>
  readdirSync(dir).some(
    (entry) => entry.endsWith('.yaml') || isFolder(join(dir, entry)),
  );
