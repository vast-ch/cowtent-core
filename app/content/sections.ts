import site from 'virtual:blog-site';

/**
 * The folders of posts/ (lib/content.mjs) and their addresses, as LinkTo
 * takes them (app/router.ts): the home /, a folder's first list or its
 * page /<folder>, another list or a post /<folder>/<list or post id>.
 */

export const sectionOf = (id: string) =>
  site.sections.find((section) => section.id === id);

/** The route of a folder's first list, or its page: the home's is / */
export const sectionRoute = (section: string) =>
  section === site.home ? 'index' : 'section';

export const sectionModels = (section: string) =>
  section === site.home ? [] : [section];

/** A post's route's models: its folder and its id */
export const postModels = (id: string) => [site.postSections[id] ?? '', id];

/** A post's address, from the site's base */
export const postPath = (id: string) => `/${postModels(id).join('/')}`;

/** A list's address, its folder's first at the folder's */
export const listPath = (section: string, name: string) => {
  const first = sectionOf(section)?.lists[0]?.name === name;

  if (first) return section === site.home ? '/' : `/${section}`;

  return `/${section}/${name}`;
};
