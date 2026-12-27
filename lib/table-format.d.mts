export interface NumberFormat {
  format?: 'number' | 'duration' | 'pace' | 'stars';
  unit?: string;
  decimals?: number;
}

export function formatNumber(
  value: number | undefined,
  format: NumberFormat,
  locale?: string,
): string;

export function totalOf(
  kind: string,
  values: (number | undefined)[],
): number | undefined;

export const TOTALS: string[];

export const SCALE_COLOURS: string[];

export function scaleColour(where: number, colours?: string[]): string;
export const SEPARATOR: string;
