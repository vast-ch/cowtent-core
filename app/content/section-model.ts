import lists from 'virtual:blog-lists';

import { bodyOf } from './body.ts';
import { findPage } from './requests.ts';
import { sectionOf } from './sections.ts';

import type { Section } from 'virtual:blog-site';
import type { ComponentLike } from '@glint/template';
import type { ViewData } from '../components/view-block.gts';
import type Store from '../services/store.ts';
import type { Page } from './schemas.ts';

/** A list of a folder's posts on its page (app/components/list-view.gts) */
export type ListModel = {
  kind: 'list';
  section: Section;
  name: string;
  /** Its folder's name if it's the only list, else its own */
  title: string;
  width?: string;
  view: ViewData;
};

/** A folder's page of its own (app/components/page-view.gts) */
export type PageModel = {
  kind: 'page';
  section: Section;
  page: Page;
  body?: ComponentLike;
};

class NotFoundError extends Error {
  status = 404;
}

/** A folder's list by its name, its posts loaded */
export async function listModel(
  section: Section,
  name: string,
): Promise<ListModel> {
  const list = section.lists.find((one) => one.name === name);
  const view = (await lists[`${section.id}/${name}`]?.())?.default as
    ViewData | undefined;

  if (!list || !view) throw new NotFoundError(`No list ${section.id}/${name}`);

  return {
    kind: 'list',
    section,
    name,
    title: section.lists.length === 1 ? section.label : list.title,
    width: list.width,
    view,
  };
}

/** What a folder's address shows: its page, or its first list */
export async function sectionModel(
  store: Store,
  id: string,
): Promise<ListModel | PageModel> {
  const section = sectionOf(id);

  if (!section) throw new NotFoundError(`No folder ${id}`);
  if (!section.page) return listModel(section, section.lists[0]!.name);

  const [{ content }, body] = await Promise.all([
    store.request(findPage(id)),
    bodyOf('pages', id),
  ]);

  return { kind: 'page', section, page: content.data, body };
}
