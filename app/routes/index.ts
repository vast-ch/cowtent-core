import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { findPage } from '../content/requests.ts';
import { bodyOf } from '../content/body.ts';
import { orNotFound } from '../content/not-found.ts';

import type Store from '../services/store.ts';

/**
 * The site's address: the home, the page pages/index/index.md
 */
export default class IndexRoute extends Route {
  @service declare store: Store;

  async model() {
    return orNotFound(async () => {
      const [{ content }, body] = await Promise.all([
        this.store.request(findPage('index')),
        bodyOf('pages', 'index'),
      ]);

      return { page: content.data, body };
    });
  }
}
