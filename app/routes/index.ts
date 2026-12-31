import Route from '@ember/routing/route';
import { service } from '@ember/service';

import site from 'virtual:blog-site';

import { orNotFound } from '../content/not-found.ts';
import { sectionModel } from '../content/section-model.ts';

import type Store from '../services/store.ts';

/**
 * The site's address: the folder of posts/ site/index.yaml's home: names,
 * else the first, its first list or its page
 */
export default class IndexRoute extends Route {
  @service declare store: Store;

  async model() {
    return orNotFound(() => sectionModel(this.store, site.home));
  }
}
