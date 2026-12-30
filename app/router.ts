import EmberRouter from '@embroider/router';

import config from './config/environment.ts';

export default class Router extends EmberRouter {
  location = config.locationType;
  rootURL = config.rootURL;
}

Router.map(function () {
  this.route('page', { path: '/page/:page_id' });
  // A post's page: its facts, cover, map and gallery by its view
  // (views/posts/)
  this.route('post', { path: '/post/:post_id' });
  this.route('not-found', { path: '/*path' });
});
