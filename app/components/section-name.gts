import Component from '@glimmer/component';
import { service } from '@ember/service';

import { t } from 'ember-intl';

import type RouterService from '@ember/routing/router-service';
import type { Section } from 'virtual:blog-site';

/**
 * Where on the blog the page is, for the top of the page in the alps
 * theme: the name of the folder of posts/ its list, post or page is in,
 * "Not found" for none.
 */
export class SectionName extends Component {
  @service declare router: RouterService;

  // The folder of the model of the route (app/routes/), none for an
  // address with nothing at it
  get section() {
    const route = this.router.currentRoute;

    return route && 'attributes' in route
      ? (route.attributes as { section?: Section } | null)?.section
      : undefined;
  }

  <template>
    {{#if this.section}}
      {{this.section.label}}
    {{else}}
      {{t "not-found.title"}}
    {{/if}}
  </template>
}
