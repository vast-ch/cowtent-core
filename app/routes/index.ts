import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { findPage } from '../content/requests.ts';
import { orNotFound } from '../content/not-found.ts';

import type Store from '../services/store.ts';

/**
 * The site's address: the home, a page made of the index view's first
 * layout (views/index.yaml), every post as a list by default
 */
export default class IndexRoute extends Route {
  @service declare store: Store;

  async model() {
    return orNotFound(async () => {
      const { content } = await this.store.request(findPage('index'));

      return { page: content.data };
    });
  }
}
