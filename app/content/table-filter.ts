/**
 * What a table's filter has picked, in the page's address, to bookmark or
 * send: one `filter` query parameter, each column by its id (a table of
 * posts) or its name, its values after it.
 *
 *   ?filter=country:Scotland,Norway;distance:< 20 km
 *
 * A value's own `%`, `,`, `;` and `:` are written as %25, %2C, %3B, %3A.
 * Every table of the page reads it, each the columns it has.
 */
export type Picks = Map<string, string[]>;

const escape = (value: string) =>
  value.replace(
    /[%,;:]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

const unescape = (value: string) =>
  value.replace(/%(25|2C|3B|3A)/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  );

export function readPicks(param: string | null | undefined): Picks {
  const picks: Picks = new Map();

  for (const part of (param ?? '').split(';')) {
    const at = part.indexOf(':');

    if (at < 1) continue;

    const values = part
      .slice(at + 1)
      .split(',')
      .filter(Boolean)
      .map(unescape);

    if (values.length) picks.set(unescape(part.slice(0, at)), values);
  }

  return picks;
}

/** The parameter, null when nothing is picked (left out of the address) */
export function writePicks(picks: Picks): string | null {
  const param = [...picks]
    .filter(([, values]) => values.length)
    .map(([key, values]) => `${escape(key)}:${values.map(escape).join(',')}`)
    .join(';');

  return param || null;
}

/** The parameter that picks one value of a column: a link's to the filter */
export const pickOne = (key: string, value: string) =>
  writePicks(new Map([[key, [value]]]));
