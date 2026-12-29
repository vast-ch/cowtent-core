import { findPage } from '../content/requests.ts';
import { ADVENTURE } from '../content/links.ts';
import { mapOf } from '../content/route.ts';
import PostRoute from './post.ts';

/**
 * A post's page, /<page>/<post id>: a page with a view block of a view
 * as: detail (/adventure/<id>, /race/<id>). The whole post, its facts by
 * that view and its routes by the view's map: (lib/views.mjs).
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

    const [routes, own] = await Promise.all([
      mapOf(post_id, view),
      mapOf(post_id, ADVENTURE),
    ]);
    const same =
      routes.map(({ gpx }) => gpx).join('\n') ===
      own.map(({ gpx }) => gpx).join('\n');

    return {
      ...model,
      // Its page, for the links to the newer and the older post
      page: page_id,
      facts: facts ?? undefined,
      routes,
      // The photos' routes are the ones of its own page's map
      gallery: same
        ? model.gallery
        : model.gallery.map((photo) => ({
            ...photo,
            route: null,
            along: null,
          })),
    };
  }
}
