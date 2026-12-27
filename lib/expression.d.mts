export type Tree = object;

export function parse(source: string, names?: string[]): Tree;

export function evaluate(
  tree: Tree,
  values: Record<string, unknown>,
): number | string | undefined;

export function namesOf(tree: Tree): string[];

export function tabOf(source: string): string;
