import site from 'virtual:blog-site';

import type { MenuItem } from 'virtual:blog-site';

const linksOf = (items: MenuItem[]): MenuItem[] =>
  items.flatMap((item) => (item.items ? linksOf(item.items) : [item]));

/** How the menu names a page, under a heading too; undefined without it */
export const menuLabel = (id: string) =>
  linksOf(site.navigation).find((item) => item.id === id)?.label;
