export interface NumberFormat {
  format?: 'number' | 'duration' | 'pace' | 'stars';
  /** Its field's format from the language files: "{a, number, ::.0} km" */
  pattern?: string;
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

export function withPattern(
  pattern: string | undefined,
  values: (string | number | undefined)[],
  locale?: string,
): string | undefined;
