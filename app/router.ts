import EmberRouter from '@embroider/router';

import config from './config/environment.ts';

export default class Router extends EmberRouter {
  location = config.locationType;
  rootURL = config.rootURL;
}

Router.map(function () {
  this.route('page', { path: '/page/:page_id' });
  // A post's page (/adventure/<post id>, /race/<post id>): its facts and
  // routes by the page's view
  this.route('detail', { path: '/:page_id/:post_id' });
  this.route('not-found', { path: '/*path' });
});
