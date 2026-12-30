import Route from '@ember/routing/route';
import { service } from '@ember/service';

import { allPosts, findPost } from '../content/requests.ts';
import { bodyOf } from '../content/body.ts';
import { orNotFound } from '../content/not-found.ts';

import type PostController from '../controllers/post.ts';
import type Store from '../services/store.ts';

export default class PostRoute extends Route {
  @service declare store: Store;

  // The next post starts with its whole route and no lightbox, not this one's
  resetController(controller: PostController, isExiting: boolean) {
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

  async model({ post_id }: { post_id: string }) {
    return orNotFound(async () => {
      const [{ content: post }, { content: posts }, body] = await Promise.all([
        this.store.request(findPost(post_id)),
        this.store.request(allPosts()),
        bodyOf('posts', post_id),
      ]);

      // A post with listed: false isn't among them, and has neither
      const index = posts.data.indexOf(post.data);

      return {
        post: post.data,
        // Its story (app/content/body.ts)
        body,
        newer: index < 0 ? undefined : posts.data[index - 1],
        older: index < 0 ? undefined : posts.data[index + 1],
        // Its fact box, the adventure view's (views/adventure.yaml)
        facts: post.data.facts,
      };
    });
  }
}
