import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { findPage } from '../content/requests.ts';
import { orNotFound } from '../content/not-found.ts';

import type Store from '../services/store.ts';

/**
 * The site's address: the home, the page pages/index/index.md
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
