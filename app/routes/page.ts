import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { findPage } from '../content/requests.ts';
import { bodyOf } from '../content/body.ts';
import { orNotFound } from '../content/not-found.ts';

import type Store from '../services/store.ts';

export default class PageRoute extends Route {
  @service declare store: Store;

  async model({ page_id }: { page_id: string }) {
    return orNotFound(async () => {
      const [{ content }, body] = await Promise.all([
        this.store.request(findPage(page_id)),
        bodyOf('pages', page_id),
      ]);

      return { page: content.data, body };
    });
  }
}
