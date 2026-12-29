import { routesOf, viewRoutesOf } from '../content/route.ts';
import PostRoute from './post.ts';

/**
 * A post on its page in a view, /races/<post id>: the whole post, its
 * facts by the view's layout as: detail and its routes by the view's
 * routes: (lib/views.mjs). Its own page, /<post id>, is the canonical one.
 */
export default class ViewPostRoute extends PostRoute {
  async model({ view_id, post_id }: { view_id: string; post_id: string }) {
    const model = await super.model({ post_id });
    const facts = model?.post.views?.[view_id];

    // Not a post of the view, or a view without such pages: the 404 page
    if (!model || facts === undefined) return null;

    const own = await viewRoutesOf(post_id, view_id);

    return {
      ...model,
      facts: facts ?? undefined,
      routes: own ?? (await routesOf(post_id)),
      // The photos' routes are the post's own, not these
      gallery: own
        ? model.gallery.map((photo) => ({ ...photo, route: null, along: null }))
        : model.gallery,
    };
  }
}
