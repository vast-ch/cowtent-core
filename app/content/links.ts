/**
 * The page every post has, its address wherever a post is named:
 * /adventure/<post id> (lib/views.mjs's ADVENTURE)
 */
export const ADVENTURE = 'adventure';

/** The models of the detail route: a post on a page of a post each */
export const postOn = (page: string | undefined, id: string) => [
  page ?? ADVENTURE,
  id,
];
