export interface FactValues {
  ascent?: number;
  distance?: number;
  duration?: string;
  movingTime?: string;
}
export const DIMENSIONS: {
  group: string;
  unit: string;
  of: (facts: FactValues) => number | undefined;
  round?: (value: number) => number;
}[];
export function factLimits(
  facts: (FactValues | undefined)[],
): Record<string, number[]>;
