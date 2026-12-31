import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { allPosts, findPost } from '../content/requests.ts';
import { bodyOf } from '../content/body.ts';
import { galleryOf } from '../content/gallery.ts';
import { orNotFound } from '../content/not-found.ts';
import { mapOf } from '../content/route.ts';
import { listModel } from '../content/section-model.ts';
import { sectionOf } from '../content/sections.ts';

import type ItemController from '../controllers/item.ts';
import type Store from '../services/store.ts';

class NotFoundError extends Error {
  status = 404;
}

/**
 * /<folder>/<name>: another list of the folder, or a post's page, the
 * whole post, every post, listed: false too. Its facts, cover, routes and
 * gallery by its folder's view (lib/views.mjs).
 */
export default class ItemRoute extends Route {
  @service declare store: Store;

  // The next post starts with its whole route and no lightbox, not this one's
  resetController(controller: ItemController, isExiting: boolean) {
    if (isExiting) {
      controller.lat =
        controller.lng =
        controller.zoom =
        controller.pitch =
        controller.bearing =
        controller.photo =
        controller.view =
        controller.hide =
          null;
    }
  }

  async model({
    section_id,
    item_id,
  }: {
    section_id: string;
    item_id: string;
  }) {
    return orNotFound(async () => {
      const section = sectionOf(section_id);

      if (!section || section.page) {
        throw new NotFoundError(`No folder ${section_id}`);
      }
      if (section.lists.some((list) => list.name === item_id)) {
        return listModel(section, item_id);
      }

      const [{ content: post }, { content: posts }, body, routes, gallery] =
        await Promise.all([
          this.store.request(findPost(item_id)),
          this.store.request(allPosts()),
          bodyOf('posts', item_id),
          mapOf(item_id),
          galleryOf(item_id),
        ]);

      // In another folder, it isn't here
      if (post.data.section !== section_id) {
        throw new NotFoundError(`No post ${section_id}/${item_id}`);
      }

      // The listed posts of its folder: a post with listed: false isn't
      // among them, and has neither newer nor older
      const neighbours = posts.data.filter(
        (one) => one.section === section_id && one.listed !== false,
      );
      const index = neighbours.indexOf(post.data);

      return {
        kind: 'post' as const,
        section,
        post: post.data,
        // Its story (app/content/body.ts)
        body,
        newer: index < 0 ? undefined : neighbours[index - 1],
        older: index < 0 ? undefined : neighbours[index + 1],
        // Its fact box (lib/facts.mjs)
        facts: post.data.facts,
        routes,
        gallery,
      };
    });
  }
}
