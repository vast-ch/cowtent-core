import { findPage } from '../content/requests.ts';
import { galleryOf } from '../content/gallery.ts';
import { mapOf } from '../content/route.ts';
import PostRoute from './post.ts';

/**
 * A post's page, /<page>/<post id>: a page with a view block of a view
 * as: detail (/adventure/<id>, /race/<id>). The whole post, its facts by
 * that view, its cover, routes and gallery by the view's cover:, map:
 * and gallery: (lib/views.mjs).
 */
export default class DetailRoute extends PostRoute {
  async model({ page_id, post_id }: { page_id: string; post_id: string }) {
    const page = await this.store
      .request(findPage(page_id))
      .then(({ content }) => content.data)
      .catch(() => undefined);
    const view = page?.detail;

    // Not a page of a post each: the 404 page
    if (!view) return null;

    const model = await super.model({ post_id });
    const facts = model?.post.views?.[view];

    // Not a post of the view: the 404 page
    if (!model || facts === undefined) return null;

    const [routes, gallery] = await Promise.all([
      mapOf(post_id, view),
      galleryOf(post_id, view),
    ]);

    return {
      ...model,
      // Its page, for the links to the newer and the older post
      page: page_id,
      facts: facts ?? undefined,
      routes,
      // Its view, for its cover
      view,
      gallery,
    };
  }
}
