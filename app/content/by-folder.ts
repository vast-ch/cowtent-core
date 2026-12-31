import { sectionOf } from '../../lib/section-name.mjs';

/**
 * The modules of an `import.meta.glob('@content/posts/*\/*\/index.md')`,
 * by id: the post's folder name. The glob's keys are paths, and the path
 * depends on where @content points (vite.config.mjs).
 */
export function byFolder<T>(modules: Record<string, T>): Map<string, T> {
  return new Map(
    Object.entries(modules).map(([path, module]) => [
      path.split('/').at(-2)!,
      module,
    ]),
  );
}

/**
 * The modules of an `import.meta.glob('@content/posts/*\/index.md')`, the
 * pages, by id: their folder's (lib/section-name.mjs), about-me for
 * "03 - About me"
 */
export function byPage<T>(modules: Record<string, T>): Map<string, T> {
  return new Map(
    Object.entries(modules).map(([path, module]) => [
      sectionOf(path.split('/').at(-2)!).id,
      module,
    ]),
  );
}
