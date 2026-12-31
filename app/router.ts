import EmberRouter from '@embroider/router';

import config from './config/environment.ts';

export default class Router extends EmberRouter {
  location = config.locationType;
  rootURL = config.rootURL;
}

// A folder of posts/ (lib/content.mjs) at /<folder>: its first list, or
// its page; under it another of its lists or a post, by its name or id.
// The home (/) is the folder site/index.yaml's home: names, else the first.
Router.map(function () {
  this.route('section', { path: '/:section_id' });
  this.route('item', { path: '/:section_id/:item_id' });
  this.route('not-found', { path: '/*path' });
});
