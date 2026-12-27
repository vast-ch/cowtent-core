import Route from '@ember/routing/route';
import { service } from '@ember/service';

import site from 'virtual:blog-site';

import type RouterService from '@ember/routing/router-service';

/**
 * The site's address opens its home: page (site.yaml), the adventures by
 * default (pages/adventures, a list of every post)
 */
export default class IndexRoute extends Route {
  @service declare router: RouterService;

  beforeModel() {
    this.router.replaceWith('page', site.home);
  }
}
