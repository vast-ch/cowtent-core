export function limitsOf(
  values: number[],
  round?: (value: number) => number,
): number[];
export function rangeOf(
  limits: number[],
  value: number,
): { limit: number | undefined; over: boolean };
export function rangeName(
  limits: number[],
  value: number,
  unit?: string,
): string;
export function rangeNames(limits: number[], unit?: string): string[];
