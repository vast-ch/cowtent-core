export const MAX_LIMITS: number;
export function roundAbove(value: number): number;
export function intervalOf(limits: number[], value: number): number | undefined;
export function limitsOf(
  values: number[],
  round?: (value: number) => number,
): number[];
export function rangeOf(
  limits: number[],
  value: number,
): { limit: number | undefined; over: boolean };
