/**
 * The classes of the theme's seven colours, colour-1 … colour-7
 * (app/themes/<theme>/colours.css), each written out in full so that
 * Tailwind finds them: what the tags, the tables' filters and the routes
 * colour themselves by, in turn.
 */
export const THEME_COLOURS = [
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-1-600',
    chip: 'bg-colour-1-50 text-colour-1-800 has-[a:hover]:bg-colour-1-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-1-700',
    choice: 'text-colour-1-800 border-colour-1-300 hover:bg-colour-1-50',
    picked: 'bg-colour-1-600! border-colour-1-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-1-500',
    ring: 'ring-colour-1-400',
    bg: 'bg-colour-1-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-2-600',
    chip: 'bg-colour-2-50 text-colour-2-800 has-[a:hover]:bg-colour-2-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-2-700',
    choice: 'text-colour-2-800 border-colour-2-300 hover:bg-colour-2-50',
    picked: 'bg-colour-2-600! border-colour-2-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-2-500',
    ring: 'ring-colour-2-400',
    bg: 'bg-colour-2-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-3-600',
    chip: 'bg-colour-3-50 text-colour-3-800 has-[a:hover]:bg-colour-3-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-3-700',
    choice: 'text-colour-3-800 border-colour-3-300 hover:bg-colour-3-50',
    picked: 'bg-colour-3-600! border-colour-3-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-3-500',
    ring: 'ring-colour-3-400',
    bg: 'bg-colour-3-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-4-600',
    chip: 'bg-colour-4-50 text-colour-4-800 has-[a:hover]:bg-colour-4-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-4-700',
    choice: 'text-colour-4-800 border-colour-4-300 hover:bg-colour-4-50',
    picked: 'bg-colour-4-600! border-colour-4-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-4-500',
    ring: 'ring-colour-4-400',
    bg: 'bg-colour-4-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-5-600',
    chip: 'bg-colour-5-50 text-colour-5-800 has-[a:hover]:bg-colour-5-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-5-700',
    choice: 'text-colour-5-800 border-colour-5-300 hover:bg-colour-5-50',
    picked: 'bg-colour-5-600! border-colour-5-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-5-500',
    ring: 'ring-colour-5-400',
    bg: 'bg-colour-5-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-6-600',
    chip: 'bg-colour-6-50 text-colour-6-800 has-[a:hover]:bg-colour-6-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-6-700',
    choice: 'text-colour-6-800 border-colour-6-300 hover:bg-colour-6-50',
    picked: 'bg-colour-6-600! border-colour-6-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-6-500',
    ring: 'ring-colour-6-400',
    bg: 'bg-colour-6-600',
  },
  {
    // tag-cloud.ts: a tag's text, its chip on a post
    text: 'text-colour-7-600',
    chip: 'bg-colour-7-50 text-colour-7-800 has-[a:hover]:bg-colour-7-100',
    // smart-table.gts: a filter's name, its choices, a choice picked
    label: 'text-colour-7-700',
    choice: 'text-colour-7-800 border-colour-7-300 hover:bg-colour-7-50',
    picked: 'bg-colour-7-600! border-colour-7-600! text-white!',
    // route-colours.ts: a route's points, photo rings, dot
    fill: 'fill-colour-7-500',
    ring: 'ring-colour-7-400',
    bg: 'bg-colour-7-600',
  },
];

export type ThemeColour = (typeof THEME_COLOURS)[number];

/** The `index`th colour (0 is colour-1), round again after colour-7 */
export const themeColour = (index: number): ThemeColour =>
  THEME_COLOURS[index % THEME_COLOURS.length]!;
