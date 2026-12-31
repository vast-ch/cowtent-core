/**
 * A folder of posts/ by its name: a number first orders the menu, the rest
 * is its name there, and in its address in small letters with dashes.
 * "02 - Races" is Races at /races, "About me" About me at /about-me.
 * Shared by the build and the app (app/content/body.ts).
 */
export function sectionOf(folder) {
  const [, order, label] = folder.match(/^(?:(\d+) - )?(.+)$/);

  return {
    folder,
    label,
    id: label
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, ''),
    order: order === undefined ? undefined : Number(order),
  };
}
