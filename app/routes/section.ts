import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { orNotFound } from '../content/not-found.ts';
import { sectionModel } from '../content/section-model.ts';

import type Store from '../services/store.ts';

/** A folder of posts/, /<folder>: its first list, or its page */
export default class SectionRoute extends Route {
  @service declare store: Store;

  async model({ section_id }: { section_id: string }) {
    return orNotFound(() => sectionModel(this.store, section_id));
  }
}
