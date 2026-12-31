import { module, skip, test } from 'qunit';
import {
  click,
  currentURL,
  fillIn,
  find,
  triggerEvent,
  triggerKeyEvent,
  visit,
  waitFor,
  waitUntil,
} from '@ember/test-helpers';

import { setupApplicationTest } from '../helpers/index.ts';

import { allPosts } from '../../app/content/requests.ts';

import type Store from '../../app/services/store.ts';

// These run the real app against the dummy posts in tests/fixtures/content/
// (vite.config.mjs): four published ones, two races that are only rows of
// the races table (listed: false) and a draft
const SCRAMBLE = '/adventures/2023-08-04-a-scramble';

module('Acceptance | blog', function (hooks) {
  setupApplicationTest(hooks);

  test("the index lists the first folder's posts, newest first", async function (assert) {
    await visit('/');

    const ids = [...document.querySelectorAll('[data-test-post]')].map(
      (element) => element.getAttribute('data-test-post') ?? '',
    );

    assert.deepEqual(ids, [
      '2023-08-04-a-scramble',
      '2021-06-02-second-munro',
      '2020-05-01-first-munro',
    ]);
  });

  test('a post renders its content and tags', async function (assert) {
    await visit(SCRAMBLE);

    assert.dom('h1').hasText('T6: A scramble');
    assert.dom('.prose p').exists();
    assert
      .dom('.prose a[href="/adventures/2020-05-01-first-munro"]')
      .exists('a link to ../<id>/index.md is the post URL');
    assert
      .dom('[data-test-facts] a[data-test-fact-filter="rating"]')
      .hasAttribute(
        'href',
        '/?filter=rating%3A%E2%98%85%E2%98%85%E2%98%85%E2%98%85%E2%98%86',
        'the rating, a link to the adventures with it picked',
      )
      .hasText('★★★★☆');
    assert.dom('a[href^="/author/"]').doesNotExist('no author byline');
    assert
      .dom('[data-test-owner]')
      .doesNotHaveAttribute('href', 'the name is no link: the menu has them');
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('the sidebar has a tag cloud sized by use', async function (assert) {
    await visit('/');

    const size = (id: string) =>
      parseFloat(
        getComputedStyle(
          document.querySelector(`[data-test-cloud-tag="${id}"]`)!,
        ).fontSize,
      );

    assert
      .dom('[data-test-cloud-tag="munro"]')
      .hasText('Munro')
      .hasAttribute('href', '/?tags=munro');
    assert
      .dom('[data-test-tag-cloud] [data-test-cloud-tag="country/norway"]')
      .doesNotExist('a group has its own heading');
    assert.dom('[data-test-tag-group="country"]').hasText('Country');
    assert.deepEqual(
      [
        ...document.querySelectorAll(
          '[data-test-tag-group="country"] + ul [data-test-cloud-tag]',
        ),
      ].map((tag) => tag.textContent?.trim()),
      ['Norway', 'Scotland', 'Switzerland'],
      'in alphabetical order',
    );
    assert.true(size('munro') > size('shoes'), 'more posts, bigger tag');
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('a tag without a name shows its id in words', async function (assert) {
    await visit('/');

    assert
      .dom('[data-test-cloud-tag="trail-running"]')
      .hasText('Trail Running');
    assert.dom('[data-test-tag-group="season"]').hasText('Season');
    assert.dom('[data-test-cloud-tag="season/winter"]').hasText('Winter');

    await visit('/racing/2022-07-03-big-skyrace');

    assert.dom('a[href="/?tags=trail-running"]').hasText('Trail Running');
  });

  test('a code block shows the name of its file', async function (assert) {
    await visit('/adventures/2023-08-04-a-scramble');

    assert.dom('figure.code-file figcaption').hasText('gear.yaml');
    assert.dom('figure.code-file pre code').hasText('spikes: true');
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('the rating in the facts is a filter, best first', async function (assert) {
    await visit('/');

    assert
      .dom('[data-test-filters] [data-test-tag-group="rating"]')
      .hasText('Rating');
    assert
      .dom('[data-test-tag-cloud] [data-test-cloud-tag="rating/4-stars"]')
      .doesNotExist('not a tag');
    assert.deepEqual(
      [
        ...document.querySelectorAll(
          '[data-test-tag-group="rating"] + ul [data-test-cloud-tag]',
        ),
      ].map((tag) => tag.textContent?.trim()),
      ['★★★★★', '★★★★☆', '★★☆☆☆'],
    );

    await click('[data-test-cloud-tag="rating/4-stars"]');

    assert.dom('[data-test-post]').exists({ count: 2 });

    await visit('/adventures/2023-08-04-a-scramble');

    assert
      .dom('[data-test-fact="Rating"] a')
      .hasText('★★★★☆')
      .hasAttribute('href', '/?tags=rating%2F4-stars');
  });

  test('photos next to the Markdown get bundled URLs', async function (assert) {
    // A photo in the text, and the gallery
    await visit(SCRAMBLE);

    const sources = [
      ...document.querySelectorAll('.prose img, [data-test-gallery] img'),
    ].map((img) => img.getAttribute('src') ?? '');

    assert.strictEqual(sources.length, 5);
    assert.true(
      sources.every((src) => !src.startsWith('./') && !src.includes('__ASSET')),
      sources.join(', '),
    );
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('the sidebar tags filter the posts, all of them at once', async function (assert) {
    await visit('/');
    await click('[data-test-cloud-tag="munro"]');

    assert.strictEqual(currentURL(), '/?tags=munro');
    assert.dom('[data-test-post]').exists({ count: 3 });
    assert
      .dom('[data-test-cloud-tag="rating/5-stars"]')
      .hasAttribute('data-test-leads-nowhere', '', 'no ★★★★★ Munro yet');
    assert
      .dom('[data-test-cloud-tag="rating/2-stars"]')
      .doesNotHaveAttribute('data-test-leads-nowhere', 'but ★★☆☆☆ ones');

    await click('[data-test-cloud-tag="rating/4-stars"]');

    assert.strictEqual(currentURL(), '/?tags=munro%2Crating%2F4-stars');
    assert.dom('[data-test-post]').exists({ count: 2 }, 'Munros AND ★★★★☆');
    assert.dom('[data-test-filter-tag]').exists({ count: 2 });
    assert
      .dom('[data-test-cloud-tag="munro"]')
      .hasAttribute('data-test-selected');

    await click('[data-test-cloud-tag="munro"]');

    assert.strictEqual(
      currentURL(),
      '/?tags=rating%2F4-stars',
      'a selected tag toggles off',
    );

    await click('[data-test-filter-clear]');

    assert.strictEqual(currentURL(), '/');
    assert.dom('[data-test-filter]').doesNotExist();
  });

  test('the address opens the home, a list a tag filters', async function (assert) {
    await visit('/');
    assert.strictEqual(currentURL(), '/', 'the first folder, no redirect');
    assert.dom('h1').hasText('Adventures', "its folder's name");

    await waitFor('[data-test-post]');
    assert.dom('[data-test-post]').exists({ count: 3 });
    assert.dom('table').isNotVisible('drawn as a list, not a table');

    await click('.smart-table-toggle');

    const tags = '.smart-table-filter[aria-label="Tags"]';

    assert.dom(tags).exists('a filter for each column of the view');
    await click(
      [...document.querySelectorAll(`${tags} .smart-table-choice`)].find(
        (choice) => choice.textContent.trim() === 'Shoes',
      )!,
    );
    assert.dom('[data-test-post]').exists({ count: 1 });
  });

  test("the facts' words filter the adventures; a choice that leaves nothing is struck through", async function (assert) {
    await visit('/');
    await waitFor('[data-test-post]');
    await click('.smart-table-toggle');

    const choice = (filter: string, name: string) =>
      [
        ...document.querySelectorAll(
          `.smart-table-filter[aria-label="${filter}"] .smart-table-choice`,
        ),
      ].find((one) => one.textContent.trim() === name)!;

    assert.deepEqual(
      [
        ...document.querySelectorAll(
          '.smart-table-filter[aria-label="Country"] .smart-table-choice',
        ),
      ].map((one) => one.textContent.trim()),
      ['Scotland', 'Switzerland'],
      'country: in the facts, a filter of its own',
    );

    await click(choice('Country', 'Scotland'));
    assert.dom('[data-test-post]').exists({ count: 2 });
    assert
      .dom(choice('Tags', 'Shoes'))
      .hasClass('line-through', 'no Scottish post is about shoes');
    assert
      .dom(choice('Country', 'Switzerland'))
      .doesNotHaveClass('line-through', "its own column's others stay");
  });

  test('the filter is in the address, to bookmark or send', async function (assert) {
    await visit('/');
    await waitFor('[data-test-post]');
    await click('.smart-table-toggle');
    await click(
      [
        ...document.querySelectorAll(
          '.smart-table-filter[aria-label="Country"] .smart-table-choice',
        ),
      ].find((one) => one.textContent.trim() === 'Scotland')!,
    );

    assert.strictEqual(
      currentURL(),
      '/?filter=country%3AScotland',
      "by the column's id",
    );

    await visit('/about-me');
    await visit('/?filter=country%3AScotland%3Btags%3AMunro');
    await waitFor('[data-test-post]');
    assert
      .dom('[data-test-post]')
      .exists({ count: 2 }, 'a link opens with its picks');
    assert.dom('.smart-table-count').hasText('2 of 3');
    assert.deepEqual(
      [...document.querySelectorAll('.smart-table-picked')].map((pill) =>
        pill.textContent.replace('×', '').trim(),
      ),
      ['Munro', 'Scotland'],
      "what's picked, as pills, in the filters' order",
    );

    await click('.smart-table-picked');
    assert.strictEqual(
      currentURL(),
      '/?filter=country%3AScotland',
      'a pill takes its value away',
    );

    await click('.smart-table-clear');
    assert.strictEqual(currentURL(), '/');
  });

  test("a post's tags and facts' words open its folder's first list, filtered by them", async function (assert) {
    await visit('/');

    const card = '[data-test-post="2023-08-04-a-scramble"]';

    await waitFor(card);
    await click(`${card} [data-test-post-tag="shoes"]`);
    assert.strictEqual(currentURL(), '/?filter=tags%3AShoes');
    await waitFor('[data-test-post]');
    assert.dom('.smart-table-count').hasText('1 of 3');

    await visit(SCRAMBLE);
    await click('[data-test-post-tag="shoes"]');
    assert.strictEqual(
      currentURL(),
      '/?filter=tags%3AShoes',
      'the same from the post itself',
    );

    await visit(SCRAMBLE);
    await click('[data-test-fact-filter="country"]');
    assert.strictEqual(currentURL(), '/?filter=country%3ASwitzerland');

    await visit('/racing/2022-07-03-big-skyrace');
    await click('[data-test-post-tag="running"]');
    assert.strictEqual(
      currentURL(),
      '/racing?filter=tags%3ARunning',
      "a race's, the races'",
    );
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('the facts filter the posts too, in intervals', async function (assert) {
    // The dummy posts have 1100 m, 1750 m and 2500 m of ascent
    await visit('/');

    assert.dom('[data-test-tag-group="ascent"]').hasText('Ascent');
    assert
      .dom('[data-test-cloud-tag="ascent/under-1500m"]')
      .hasText('< 1500 m');
    assert
      .dom('[data-test-cloud-tag="ascent/under-2000m"]')
      .hasText('< 2000 m');
    assert
      .dom('[data-test-cloud-tag="ascent/over-2000m"]')
      .hasText('> 2000 m', 'the last interval is open');

    await click('[data-test-cloud-tag="ascent/under-2000m"]');

    assert.strictEqual(currentURL(), '/?tags=ascent%2Funder-2000m');
    assert
      .dom('[data-test-post]')
      .exists({ count: 1 }, 'only 1500 to 2000 m, not the one under 1500 m');
    assert.dom('[data-test-filter-tag]').hasText('< 2000 m×');

    await visit('/?tags=ascent/over-2000m');

    assert.dom('[data-test-post]').exists({ count: 1 });

    // 1750 m over 12.5 km
    assert
      .dom('[data-test-cloud-tag="gradient/under-15pct"]')
      .hasText('< 15 %', 'the gradient is ascent over distance');
  });

  test('the mobile menu opens the sidebar in a drawer', async function (assert) {
    await visit('/');
    await click('[data-test-menu-button]');

    assert.dom('[data-test-mobile-nav]').exists();

    await click('[data-test-mobile-nav] a[href="/about-me"]');

    assert.strictEqual(currentURL(), '/about-me');
    assert.dom('[data-test-mobile-nav]').doesNotExist('a link closes it');
  });

  test('a tap opens the mobile menu and leaves it open', async function (assert) {
    await visit('/');

    // A finger: pointerdown and pointerup, then the click the browser sends
    // after them, which must not close the drawer it just opened
    const touch = { pointerType: 'touch', isPrimary: true };

    await triggerEvent('[data-test-menu-button]', 'pointerdown', touch);
    await triggerEvent('[data-test-menu-button]', 'pointerup', touch);
    await click('[data-test-menu-button]');

    assert.dom('[data-test-mobile-nav]').exists();
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('a filter nothing matches says so', async function (assert) {
    await visit('/?tags=munro,rating/5-stars');

    assert.dom('[data-test-post]').doesNotExist();
    assert.dom('[data-test-no-posts]').exists();
  });

  test('the menu links to the pages of site/index.yaml', async function (assert) {
    await visit('/');
    await click('[data-test-explore] a[href="/about-me"]');

    assert.strictEqual(currentURL(), '/about-me');
    assert.dom('h1').hasText('Test Writer');
  });

  test('a menu heading is no link, its entries under it are', async function (assert) {
    await visit('/');

    assert
      .dom('[data-test-explore] [data-menu-heading]')
      .hasText('Racing')
      .doesNotHaveAttribute('href');
    await click('[data-test-explore] [data-menu-group] a[href="/racing"]');
    assert.strictEqual(currentURL(), '/racing');
  });

  // The sidebar's filters, off while the filters move into the pages
  // (as: list): skipped with them
  skip('Adventures in Explore lists every post, without the filter', async function (assert) {
    await visit('/?tags=munro');
    await click('[data-test-explore] [data-test-all-adventures]');

    assert.strictEqual(currentURL(), '/');
    assert.dom('[data-test-filter]').doesNotExist();
    assert.dom('[data-test-post]').exists({ count: 4 });
  });

  test('a post asks for a note by email instead of comments', async function (assert) {
    await visit(SCRAMBLE);

    const href = document
      .querySelector('[data-test-feedback-link]')!
      .getAttribute('href')!;
    const url = new URL(href);

    assert.strictEqual(url.protocol, 'mailto:');
    assert.strictEqual(url.pathname, 'writer@example.com');
    assert.strictEqual(url.searchParams.get('subject'), 'T6: A scramble');
    assert.strictEqual(
      url.searchParams.get('body'),
      'Hi Test,\r\n\r\nI read your article "T6: A scramble" (https://blog.example.com/trips/adventures/2023-08-04-a-scramble) and I wanted to say:\r\n\r\n[fill in your text here]\r\n',
    );
  });

  test('an unknown post is a 404', async function (assert) {
    await visit('/no-such-post');

    assert.dom('[data-test-not-found]').exists();
    assert
      .dom('[data-test-not-found] h1')
      .hasText('Lost in the fog', "the blog's languages/en.yaml wins");
    assert
      .dom('[data-test-not-found] a')
      .hasText('Back to all adventures', 'the rest is the core');
  });

  test('navigating from the index to a post', async function (assert) {
    await visit('/');
    await click('[data-test-post="2020-05-01-first-munro"] h2 a');

    assert.strictEqual(currentURL(), '/adventures/2020-05-01-first-munro');
    assert.dom('h1').hasText('The first Munro');
  });

  test('the photo named cover is the cover, the rest of its name after " - " the alt text', async function (assert) {
    await visit(SCRAMBLE);
    assert.dom('img[data-test-cover]').hasAttribute('alt', 'Hands on the rock');

    await visit('/adventures/2020-05-01-first-munro');
    assert.dom('img[data-test-cover]').hasAttribute('alt', '');

    await visit('/adventures/2024-09-05-a-draft');
    assert.dom('img[data-test-cover]').doesNotExist('no photo, no cover');
  });

  test("the gallery: its view's gallery:, the file names the captions, in the order of their numbers, the others where they were taken or last", async function (assert) {
    await visit(SCRAMBLE);

    const alts = [
      ...document.querySelectorAll('[data-test-gallery-photo] img'),
    ].map((img) => img.getAttribute('alt'));

    assert.deepEqual(alts, [
      'The first photo',
      'A grey ridge under cloud',
      'Hands on the rock',
      'The third photo',
    ]);
  });

  test('a photo from the gallery opens in a lightbox', async function (assert) {
    await visit(SCRAMBLE);

    assert.dom('[data-test-gallery-photo]').exists({ count: 4 });
    assert.dom('[data-test-lightbox]').doesNotExist();

    await click('[data-test-gallery-photo]');

    assert
      .dom('[data-test-lightbox]')
      .exists()
      .hasAttribute('aria-modal', 'true', 'opens as a modal dialog');
    assert.dom('[data-test-lightbox-label]').hasText('1 / 4');
    assert.dom('[data-test-lightbox-caption]').hasAnyText();
    assert.true(currentURL().includes('photo=1'), 'the photo in the address');
    assert.true(currentURL().includes('view=photo'), 'open');

    await click('[data-test-lightbox-next]');
    assert.dom('[data-test-lightbox-label]').hasText('2 / 4');

    await triggerKeyEvent('[data-test-lightbox]', 'keydown', 'ArrowLeft');
    await triggerKeyEvent('[data-test-lightbox]', 'keydown', 'ArrowLeft');
    assert.dom('[data-test-lightbox-label]').hasText('4 / 4', 'wraps around');

    await click('[data-test-lightbox-close]');
    assert.dom('[data-test-lightbox]').doesNotExist();
    assert.false(currentURL().includes('view='), 'and out of the address');
  });

  test('a post shows its facts before the story', async function (assert) {
    await visit(SCRAMBLE);

    assert.dom('[data-test-facts]').exists();
    assert.dom('[data-test-fact="Ascent"] td').hasText('1,750 m');
    assert.dom('[data-test-fact="Duration"] td').hasText('5:36:00');
    assert
      .dom('[data-test-fact="Points"]')
      .doesNotExist("the places on the way are the map's");
    assert
      .dom('[data-test-fact="Grade"] a')
      .hasText('T6', 'a word to filter by, a link to the front page filtered');
    assert.dom('[data-test-fact="References"] td').hasText('Route · Strava');
    assert
      .dom('[data-test-facts] [data-test-route-download]')
      .doesNotExist("the routes are the map's");
    assert
      .dom('[data-test-route-downloads]')
      .hasText('route · route', 'under the map, each by its description');
    assert
      .dom('[data-test-route-download]')
      .hasAttribute('download')
      .hasAttribute('title', 'Download the GPX')
      .hasAttribute('href', /\/01-route-[\w-]+\.gpx$/);
    assert
      .dom('[data-test-route-download] .bg-colour-2-600')
      .exists("with a dot of its line's colour");
  });

  test('posts can be filtered by their facts', async function (assert) {
    const store = this.owner.lookup('service:store') as Store;
    const { content } = await store.request(allPosts());

    const bigClimbs = content.data
      .filter((post) => (post.facts?.ascent ?? 0) > 2000)
      .map((post) => post.id);

    assert.deepEqual(bigClimbs, [
      '2024-09-21-an-unlisted-ultra',
      '2022-07-03-big-skyrace',
    ]);
  });

  test('the alps theme names the section over the mountains', async function (assert) {
    await visit('/');
    assert.dom('[data-test-section]').hasText('Adventures');

    await visit(SCRAMBLE);
    assert.dom('[data-test-section]').hasText('Adventures', 'a post');

    await visit('/about-me');
    assert
      .dom('[data-test-section]')
      .hasText('About me', "a page's label in the menu, not its title");

    await visit('/no-such-post');
    assert
      .dom('[data-test-section]')
      .hasText('Not found', 'a post that isn’t there');
  });

  test('the alps theme keeps the title of a post or page under the band', async function (assert) {
    for (const url of [SCRAMBLE, '/about-me']) {
      await visit(url);

      assert.strictEqual(
        getComputedStyle(find('main > article > h1')!).position,
        'sticky',
        url,
      );
    }
  });

  test('the theme switcher changes the theme and remembers it', async function (assert) {
    try {
      await visit('/');
      assert
        .dom('[data-test-theme-switcher] [data-test-theme]')
        .exists({ count: 3 });
      assert.dom('[data-test-band]').exists('the alps layout');

      await click('[data-test-theme-switcher] [data-test-theme="night"]');

      assert.dom('[data-test-band]').doesNotExist();
      assert.dom('[data-test-topbar]').exists('swapped for the night layout');
      assert
        .dom('[data-test-theme-switcher] [data-test-theme="night"]')
        .hasAttribute('aria-pressed', 'true');
      assert.strictEqual(localStorage.getItem('cowtent-theme:/'), 'night');
      assert.strictEqual(
        getComputedStyle(document.documentElement).colorScheme,
        'dark',
        'its colours on <html>',
      );
      assert.strictEqual(
        getComputedStyle(document.documentElement)
          .getPropertyValue('--color-colour-1-600')
          .trim(),
        getComputedStyle(document.documentElement)
          .getPropertyValue('--color-indigo-400')
          .trim(),
        'its own seven colours (app/themes/night/colours.css)',
      );
    } finally {
      localStorage.removeItem('cowtent-theme:/');
    }
  });

  test("a post's routes/route.gpx is a map above the gallery, with its points and photos", async function (assert) {
    await visit(SCRAMBLE);

    assert
      .dom('[data-test-route] figure .route-map .maplibregl-map')
      .exists('the map is drawn');
    assert
      .dom('[data-test-route] + [data-test-gallery]')
      .exists('right above the gallery');
    assert
      .dom('[data-test-route] .route-photo')
      .exists({ count: 2 }, 'the photos with GPS, the cover too')
      .hasAttribute('title', 'The first photo', "in the gallery's order");
    assert
      .dom('[data-test-route] .route-layers')
      .includesText('Route')
      .includesText('Photos')
      .includesText('Points', 'a switch for the point with coordinates');
    assert
      .dom('[data-test-route] .maplibregl-ctrl-terrain')
      .hasAttribute('title', 'Show in 3D');
    assert.false(currentURL().includes('lat='), 'a clean address until moved');
    assert
      .dom('[data-test-route] [data-test-route-downloads]')
      .exists('its downloads under it');

    await click('[data-test-route] .route-photo');

    assert
      .dom('[data-test-lightbox] img')
      .hasAttribute('alt', 'The first photo', "the photo's pin opens it");
  });

  test("a photo on the map is a bubble on a pin, the pin's tip where it was taken", async function (assert) {
    await visit(SCRAMBLE);

    const pin = find('[data-test-route] figure .route-photo') as HTMLElement;

    assert
      .dom('.route-bubble img', pin)
      .exists('the photo in a bubble')
      .hasAttribute('alt', '', 'the pin says what it is, not the photo');
    assert.dom('.route-bubble .route-tip', pin).exists('on a pin');
    assert
      .dom(pin)
      .hasClass(
        'maplibregl-marker-anchor-bottom',
        'its bottom, the tip, where the photo was taken',
      );
  });

  test('a photo with GPS is shown on the map, one lightbox at a time', async function (assert) {
    await visit(SCRAMBLE);

    await click('[data-test-gallery-photo]');
    assert.dom('[data-test-lightbox-on-map]').hasText('Show on the map');

    await click('[data-test-lightbox-on-map]');
    assert.dom('[data-test-route-lightbox]').exists("the map's lightbox");
    assert
      .dom('[data-test-lightbox-caption]')
      .doesNotExist("in the photo's place");
    assert
      .dom('.route-map-lightbox .route-photo.is-shown')
      .hasAttribute('title', 'The first photo', 'the photo stands out on it');
    assert
      .dom('.route-map-lightbox .maplibregl-map')
      .exists({ count: 1 }, "one map: the page's, moved into the lightbox");
    assert.dom('[data-test-route] figure .maplibregl-map').doesNotExist();
    assert.true(
      ['view=map', 'photo=1', 'lat=', 'lng=', 'zoom=15'].every((part) =>
        currentURL().includes(part),
      ),
      'at the photo, in the address',
    );

    await click('.route-map-lightbox .route-photo');
    assert.dom('[data-test-route-lightbox]').doesNotExist();
    assert
      .dom('[data-test-lightbox] img')
      .hasAttribute(
        'alt',
        'The first photo',
        'its pin opens the photo instead',
      );

    await click('[data-test-lightbox-next]');
    assert
      .dom('[data-test-lightbox-on-map]')
      .doesNotExist('a photo without GPS has no way to the map');

    await click('[data-test-lightbox-next]');
    assert.dom('[data-test-lightbox-on-map]').exists('the cover has GPS');
  });

  test("the address keeps the post's map, photo and switches", async function (assert) {
    await visit(
      `${SCRAMBLE}?lat=46.5&lng=8.0&zoom=14&photo=1&view=map&hide=points`,
    );

    const points = (map: string) =>
      [
        ...document.querySelectorAll<HTMLInputElement>(
          `${map} .route-layers input`,
        ),
      ].find((input) => input.parentElement?.textContent?.includes('Points'))!;

    assert.dom('[data-test-route-lightbox]').exists('the lightbox it says');
    assert
      .dom('.route-map-lightbox .route-photo.is-shown')
      .exists('the photo it says');
    assert.false(
      points('.route-map-lightbox').checked,
      'the points it switched off',
    );

    await click('[data-test-lightbox-close]');
    assert.false(currentURL().includes('view='), 'closed');
    assert.true(currentURL().includes('zoom=14'), 'the map where it was');

    // A switch on one map is a switch on the other
    await click(points('[data-test-route] figure'));
    assert.false(currentURL().includes('hide='), 'all on again');

    await click('[data-test-route] figure .route-enlarge');
    assert.dom('[data-test-route-lightbox]').exists('the button opens it');
    assert.true(points('.route-map-lightbox').checked, 'the same');
  });

  test('the terrain button tilts the map onto the terrain, again lays it flat', async function (assert) {
    await visit(`${SCRAMBLE}?pitch=45&bearing=20&lat=46.64&lng=7.97&zoom=13`);

    assert
      .dom('[data-test-route] .maplibregl-ctrl-terrain-enabled')
      .hasAttribute(
        'title',
        'Show flat',
        'tilted from the address, on the terrain',
      );

    await click('[data-test-route] .maplibregl-ctrl-terrain-enabled');
    await waitUntil(() => !currentURL().includes('pitch='), { timeout: 5000 });
    assert.false(currentURL().includes('bearing='), 'flat and north up');
    assert
      .dom('[data-test-route] .maplibregl-ctrl-terrain')
      .hasAttribute('title', 'Show in 3D');

    await click('[data-test-route] .maplibregl-ctrl-terrain');
    await waitUntil(() => currentURL().includes('pitch=60'), { timeout: 5000 });
    assert
      .dom('[data-test-route] .maplibregl-ctrl-terrain-enabled')
      .exists('tilted again, on the terrain');
  });

  test('under the map, the altitude profile: hovered, its numbers and a walker on the map', async function (assert) {
    await visit(SCRAMBLE);

    const strip = '[data-test-route] figure .route-profile';

    assert.dom(strip).exists('the track has elevations');
    assert
      .dom(`${strip} .route-profile-scale`)
      .includesText('1,790 m')
      .includesText('652 m', 'its highest and lowest');
    assert
      .dom('[data-test-route] .route-layers')
      .includesText('Altitude', 'a switch for it');
    assert
      .dom(`${strip} .route-profile-photo`)
      .exists('the photos taken close to the track stand on it');

    const chart = find(`${strip} .route-profile-chart`)!;
    const box = chart.getBoundingClientRect();

    await triggerEvent(chart, 'pointermove', {
      clientX: box.left + box.width / 2,
      clientY: box.top + box.height / 2,
    });

    assert.dom(strip).hasClass('is-at');
    assert
      .dom(`${strip} .route-number-from-start`)
      .hasAttribute('title', 'From the start')
      .includesText('km');
    assert.dom(`${strip} .route-number-to-climb`).includesText(' m');
    assert
      .dom('[data-test-route] .route-walker')
      .exists('a walker on the map where it is');

    await triggerEvent(chart, 'pointerleave');

    assert.dom(strip).doesNotHaveClass('is-at');
    assert.dom('[data-test-route] .route-walker').doesNotExist('gone again');

    await click(`${strip} .route-play`);
    assert
      .dom(`${strip} .route-play`)
      .hasAttribute('aria-label', 'Pause', 'it walks the route');
    await waitUntil(() => find('[data-test-route] .route-walker'), {
      timeout: 5000,
    });
    await click(`${strip} .route-play`);
    assert
      .dom(`${strip} .route-play`)
      .hasAttribute('aria-label', 'Walk the route', 'paused');

    await click(
      [...document.querySelectorAll('[data-test-route] .route-layers label')]
        .find((label) => label.textContent?.includes('Altitude'))!
        .querySelector('input')!,
    );

    assert.dom(strip).isNotVisible('switched off');
    assert.true(currentURL().includes('hide=profile'), 'in the address');
  });

  test('several routes: one profile in their colours, a click zooms in on one', async function (assert) {
    await visit(SCRAMBLE);

    const strip = '[data-test-route] figure .route-profile';

    assert
      .dom(`${strip} .route-relief-stretch`)
      .exists(
        { count: 2 },
        'routes/01 - route.gpx and 02 - route.gpx end to end',
      );
    assert
      .dom(`${strip} .route-relief-stretch[data-route="0"]`)
      .hasClass('fill-colour-2-500', 'the first in colour-2');
    assert
      .dom(`${strip} .route-relief-stretch[data-route="1"]`)
      .hasClass('fill-colour-3-500', 'the next in colour-3');
    assert.dom(`${strip} .route-zoom-out`).isNotVisible();

    const chart = find(`${strip} .route-profile-chart`)!;
    const box = chart.getBoundingClientRect();

    await click(chart, { clientX: box.right - 2, clientY: box.bottom - 4 });

    assert.dom(strip).hasClass('is-zoomed', 'on the route clicked');
    assert.dom(`${strip} .route-relief-stretch`).exists({ count: 1 });
    assert
      .dom(`${strip} .route-relief-stretch`)
      .hasAttribute('data-route', '1', 'the second, at the right end');
    assert
      .dom(`${strip} .route-profile-scale`)
      .includesText('980 m', 'its own lowest');

    await click(`${strip} .route-zoom-out`);

    assert.dom(strip).doesNotHaveClass('is-zoomed', 'all again');
    assert.dom(`${strip} .route-relief-stretch`).exists({ count: 2 });
    assert
      .dom('[data-test-gallery-photo].ring-colour-2-400')
      .exists('a photo taken on the first route, ringed in its colour');
  });

  test('a GPX linked in the text is a link to the file', async function (assert) {
    await visit(SCRAMBLE);

    assert.dom('.prose p > a[href$=".gpx"]').hasText('the GPX file');
  });

  test('a post without routes has no map', async function (assert) {
    await visit('/adventures/2020-05-01-first-munro');

    assert.dom('[data-test-route]').doesNotExist();
  });

  test('a list item with a symbol in brackets gets its badge', async function (assert) {
    await visit(SCRAMBLE);

    const checks = [...document.querySelectorAll('.prose li.check')].map(
      (item) => item.getAttribute('data-check'),
    );

    assert.deepEqual(checks, [
      'done',
      'minus',
      'plus',
      'todo',
      'question',
      'important',
      'information',
      'star',
    ]);
    assert.dom('li.check input').doesNotExist('no checkbox of its own');
    assert
      .dom('li[data-check="done"] .check-mark')
      .hasAttribute('aria-label', 'Done');
    assert
      .dom('li[data-check="minus"]')
      .hasText('No ice axe', 'the symbol is taken off the text');
    assert
      .dom('li[data-check="done"] br')
      .exists('a new line in an item stays a new line');
    assert.deepEqual(
      [...document.querySelectorAll('.prose li:not(.check)')].map((item) =>
        item.textContent.trim(),
      ),
      ['[z] An unknown symbol stays text', 'A plain bullet'],
      'an unknown symbol and a plain bullet stay as they are',
    );
  });

  test('a draft is left out of a build', async function (assert) {
    await visit('/');

    assert.dom('[data-test-post="2024-09-05-a-draft"]').doesNotExist();
    assert.dom('[data-test-draft]').doesNotExist();
    assert
      .dom('[data-test-cloud-tag="tip"]')
      .doesNotExist('its tags are not in the cloud');

    await visit('/adventures/2024-09-05-a-draft');

    assert.dom('[data-test-not-found]').exists();
  });

  test('a marked table sorts and filters by its columns', async function (assert) {
    await visit(SCRAMBLE);

    const table = () =>
      [...document.querySelectorAll('.smart-table')].find((t) =>
        t.textContent.includes('Season pass'),
      )!;
    const passes = () =>
      [...table().querySelectorAll('tbody tr')].map((row) =>
        row.querySelector('td')!.textContent.trim(),
      );
    const header = (name: string) =>
      [...table().querySelectorAll('th')].find((th) =>
        th.textContent.includes(name),
      )!;

    assert
      .dom('.smart-table')
      .exists({ count: 2 }, 'the unmarked one stays as it is');
    assert.deepEqual(passes(), [
      'Season pass',
      'Winter pass',
      'Day pass',
      'Sledging pass',
      "Locals' pass",
    ]);

    await click(header('Price').querySelector('button')!);
    assert.deepEqual(
      passes(),
      [
        'Season pass',
        "Locals' pass",
        'Winter pass',
        'Day pass',
        'Sledging pass',
      ],
      'by price, as numbers, the most expensive first',
    );

    await click(header('Price').querySelector('button')!);
    assert.strictEqual(passes()[0], 'Sledging pass', 'then the cheapest first');

    await click(header('From').querySelector('button')!);
    assert.deepEqual(
      passes(),
      [
        'Day pass',
        'Winter pass',
        'Sledging pass',
        'Season pass',
        "Locals' pass",
      ],
      'by date, the latest first',
    );

    await click('.smart-table-toggle');
    assert.dom('.smart-table-filters').isVisible();

    const skiing = '.smart-table-filter[data-column="1"] .smart-table-choice';

    assert.deepEqual(
      [...document.querySelectorAll(skiing)].map((c) => c.textContent.trim()),
      ['✅', '❌'],
      'the footnote mark is not a value of its own',
    );

    await click(`${skiing}:first-of-type`);
    assert.deepEqual(passes(), ['Day pass', 'Season pass', "Locals' pass"]);
    assert.dom('.smart-table-count').hasText('3 of 5');

    await click('.smart-table-clear');
    assert.strictEqual(passes().length, 5, 'show all');
  });

  test('a table without values that repeat only sorts', async function (assert) {
    await visit(SCRAMBLE);

    const huts = [...document.querySelectorAll('.smart-table')].find((t) =>
      t.textContent.includes('Glecksten'),
    )!;

    assert.dom('.smart-table-toggle', huts).doesNotExist('no Filter button');
    assert.dom('th button', huts).exists({ count: 2 }, 'every column sorts');

    await click(huts.querySelector('th:nth-child(2) button')!);
    assert.deepEqual(
      [...huts.querySelectorAll('tbody tr td:first-child')].map((td) =>
        td.textContent.trim(),
      ),
      ['Schreckhorn', 'Glecksten', 'Bäregg'],
      'by altitude, the highest first',
    );
  });

  test('a table of posts opens a post in the app, no page loaded anew', async function (assert) {
    await visit('/racing');

    const link = [
      ...document.querySelectorAll<HTMLAnchorElement>('.smart-table td a'),
    ].find((a) => a.getAttribute('href') === '/racing/2022-07-03-big-skyrace')!;

    assert.ok(link, 'the race is a link');
    await click(link);
    assert.strictEqual(currentURL(), '/racing/2022-07-03-big-skyrace');
  });

  test('a link in the text to another post opens it in the app', async function (assert) {
    await visit(SCRAMBLE);
    await click('.prose a[href="/adventures/2020-05-01-first-munro"]');
    assert.strictEqual(currentURL(), '/adventures/2020-05-01-first-munro');
  });

  test('a link in the text to an address of the blog opens it in the app', async function (assert) {
    await visit(SCRAMBLE);
    await click('.prose a[href="/?filter=country%3AScotland"]');
    assert.strictEqual(currentURL(), '/?filter=country%3AScotland');
  });

  test("a post's excerpt is its first paragraph, a lead, and its description", async function (assert) {
    await visit(SCRAMBLE);
    assert
      .dom('.prose > p.lead:first-child')
      .hasText('A dummy post for the tests, with everything a post can have.');
    assert
      .dom('meta[name="description"]', document.head)
      .hasAttribute(
        'content',
        'A dummy post for the tests, with everything a post can have.',
      );
  });

  test('a link to a post in a fact opens it in the app', async function (assert) {
    await visit(SCRAMBLE);
    assert
      .dom('[data-test-fact="Warm-up"] td')
      .hasText('The day before, the first Munro', 'its words, no HTML');
    await click('[data-test-fact="Warm-up"] a');
    assert.strictEqual(currentURL(), '/adventures/2020-05-01-first-munro');
  });

  test('a marked table comes back once after another page', async function (assert) {
    await visit(SCRAMBLE);
    await visit('/about-me');
    assert.dom('.smart-table').doesNotExist();

    await visit(SCRAMBLE);
    assert.dom('.smart-table').exists({ count: 2 });
    assert.dom('.smart-table-toggle').exists({ count: 1 });
  });

  test('a race unlisted has its page, but not on the front page', async function (assert) {
    await visit('/');

    await waitFor('[data-test-post]');
    assert.dom('[data-test-post="2027-06-12-a-planned-trail"]').doesNotExist();

    await visit('/racing/2027-06-12-a-planned-trail');

    assert.dom('h1').hasText('A planned trail');
    assert
      .dom('[data-test-fact="Country"] td')
      .hasText('Italy', 'its front matter is its facts, the race ones too');
  });

  test("a race's title opens its post: every key its facts, what's worked out from them too", async function (assert) {
    await visit('/racing');
    assert
      .dom('a[href$="/racing/2022-07-03-big-skyrace"]')
      .exists('its title links there');

    await visit('/racing/2022-07-03-big-skyrace');

    assert.dom('h1').hasText('A big skyrace');
    assert
      .dom('[data-test-fact]:first-child')
      .hasAttribute('data-test-fact', 'Date', 'its date the first fact');
    assert.dom('[data-test-fact="Country"]').exists('every key');
    assert
      .dom('[data-test-fact="Top"] td')
      .hasText('25 % (50 of 200)', 'a computed field, in its format');
    assert
      .dom('[data-test-fact="Position"]')
      .doesNotExist('shown in the top, no row of its own');
    assert
      .dom('[data-test-fact="Year"]')
      .doesNotExist("none of the post's own keys");
  });

  test('a table of posts with tabs: a tab a year, the newest first', async function (assert) {
    await visit('/racing');

    // Every race, tabs: -year (the racing folder's view.yaml)
    const all = document.querySelectorAll('.smart-table')[0]!;

    assert.deepEqual(
      [...all.querySelectorAll('.smart-table-tab')].map((tab) =>
        tab.textContent.trim(),
      ),
      ['All', '2027', '2024', '2022'],
      'every row, then a tab a year',
    );
    assert.dom('th', all).doesNotIncludeText('Year');
  });

  test('the tab is in the address, a pick of its column', async function (assert) {
    await visit('/racing');

    const tab = (name: string) =>
      [...document.querySelectorAll('.smart-table-tab')].find(
        (one) => one.textContent.trim() === name,
      )!;

    await click(tab('2024'));
    assert.strictEqual(currentURL(), '/racing?filter=year%3A2024');

    await click(tab('All'));
    assert.strictEqual(currentURL(), '/racing', 'all of them, where it opens');

    await visit('/about-me');
    await visit('/racing?filter=year%3A2022');
    assert
      .dom(tab('2022'))
      .hasAttribute('aria-selected', 'true', 'a link opens on its tab');
  });

  test('a table of posts sorts, filters and totals the rows shown', async function (assert) {
    await visit('/racing');

    assert.dom('.smart-table').exists({ count: 1 }, 'a table a list');

    // Every race, opening on its All tab
    const table = () => document.querySelectorAll('.smart-table')[0]!;
    const names = () =>
      [...table().querySelectorAll('tbody tr')].map((row) =>
        row.querySelector('td')!.textContent.trim(),
      );
    const header = (name: string) =>
      [...table().querySelectorAll('th')].find(
        (th) => th.textContent.trim() === name,
      )!;
    // Distance is the 6th column of the races view (the racing folder's view.yaml)
    const distance = () =>
      table().querySelector('tfoot [data-key="c5"]')!.textContent.trim();

    assert.deepEqual(
      names(),
      ['A planned trail', 'An unlisted ultra', 'A big skyrace'],
      'the newest first, as the view sorts them',
    );
    assert
      .dom('tbody tr:first-child td a', table())
      .hasAttribute('href', '/racing/2027-06-12-a-planned-trail', 'its post');
    assert.strictEqual(distance(), '142.0 km', 'the total of every row');
    const align = (selector: string) =>
      getComputedStyle(table().querySelector(selector)!).textAlign;

    assert.strictEqual(align('thead [data-key="c0"]'), 'left', 'text, left');
    assert.strictEqual(
      align('thead [data-key="c5"]'),
      'right',
      'numbers, right',
    );
    assert.strictEqual(align('tbody [data-column="c5"]'), 'right');
    assert.strictEqual(
      align('tfoot [data-key="c5"]'),
      'right',
      'their total too',
    );
    assert.strictEqual(align('tbody [data-column="c1"]'), 'right', 'dates too');

    const scale = (row: number) =>
      table()
        .querySelector(
          `tbody tr:nth-child(${row}) td[data-column="c5"] .smart-table-scale`,
        )!
        .getAttribute('style');

    assert.ok(
      scale(1)!.includes(
        'var(--color-warning-mild) 0%, var(--color-success-mild)',
      ),
      'the shortest race, all green',
    );
    assert.ok(
      scale(2)!.includes(
        'var(--color-danger-mild) 100%, var(--color-warning-mild)',
      ),
      'the longest, all red',
    );

    await click(header('Distance').querySelector('button')!);
    assert.deepEqual(
      names(),
      ['An unlisted ultra', 'A planned trail', 'A big skyrace'],
      'by distance, the longest first, the one without last',
    );

    await click(table().querySelector('.smart-table-toggle')!);

    const distanceRanges = [
      ...table().querySelectorAll(
        '.smart-table-filter[data-column="5"] .smart-table-choice',
      ),
    ];

    assert.deepEqual(
      distanceRanges.map((choice) => choice.textContent.trim()),
      ['< 50.0 km', '> 50.0 km'],
      'a number filters by ranges, as the sidebar does',
    );
    await click(distanceRanges[1]!);
    assert.deepEqual(names(), ['An unlisted ultra'], 'over 50 km');
    await click(distanceRanges[1]!);

    const country = [
      ...table().querySelectorAll(
        '.smart-table-filter[data-column="3"] .smart-table-choice',
      ),
    ];

    assert.deepEqual(
      country.map((choice) => choice.textContent.trim()),
      ['Italy', 'Norway', 'Sweden'],
    );

    await click(country[2]!);
    assert.deepEqual(names(), ['An unlisted ultra']);
    assert.strictEqual(distance(), '100.0 km', 'the total of the rows shown');

    const tab = (name: string) =>
      [...table().querySelectorAll('.smart-table-tab')].find(
        (t) => t.textContent.trim() === name,
      )!;

    await click(tab('2027'));
    assert.deepEqual(
      names(),
      ['No row matches the filter.'],
      'the filter stays, in the tab picked',
    );

    await click(table().querySelector('.smart-table-clear')!);
    assert.deepEqual(names(), ['A planned trail'], 'only its year');
    assert.strictEqual(distance(), '42.0 km', 'the total of its year');
  });

  test('a page titled as the band names it has its title only for screen readers', async function (assert) {
    await visit('/about-me');
    assert
      .dom('article > h1')
      .doesNotHaveAttribute('data-section-name', 'Test Writer, under About me');

    await visit('/');
    assert
      .dom('article > h1')
      .hasAttribute('data-section-name')
      .hasText('Adventures');
    assert.strictEqual(
      (find('article > h1') as HTMLElement).offsetWidth,
      1,
      'out of sight, the band says it',
    );
  });

  test('a page as wide as its width:, else md', async function (assert) {
    await visit('/racing/2022-07-03-big-skyrace');

    assert.dom('article').hasClass('max-w-4xl', 'no width:, md');
    assert.dom('article').hasAttribute('data-page-width', 'md');

    await visit('/about-me');

    assert.dom('article').hasClass('max-w-2xl', 'width: xs, narrow');
    assert.dom('article').hasAttribute('data-page-width', 'xs');

    await visit('/racing');

    assert.dom('article').hasClass('max-w-none', 'width: full');
    assert.dom('article').hasAttribute('data-page-width', 'full');
    assert.strictEqual(
      getComputedStyle(find('main')!).maxWidth,
      'none',
      'the theme leaves it all the room',
    );
  });

  test('a table of posts grouped by year has a row a year', async function (assert) {
    await visit('/racing/totals');

    const years = document.querySelector('.smart-table')!;

    assert.deepEqual(
      [...years.querySelectorAll('tbody tr')].map((row) =>
        [...row.querySelectorAll('td')].map((td) => td.textContent.trim()),
      ),
      [
        ['2022', '1', '', '2,500 m'],
        ['2024', '1', '100.0 km', '4,000 m'],
        ['2027', '1', '42.0 km', '1,700 m'],
      ],
    );
  });

  test('a table of posts as: bar-graph is a bar chart a column', async function (assert) {
    await visit('/racing/stats');
    await waitFor('.table-graph canvas', { timeout: 5000 });

    const graph = document.querySelector('.table-graph')!;

    assert.deepEqual(
      [...graph.querySelectorAll('figcaption')].map((caption) =>
        caption.textContent.trim(),
      ),
      ['Races', 'Distance', 'Ascent'],
      'a chart a column, its title',
    );
    assert.strictEqual(graph.querySelectorAll('canvas').length, 3);
    assert
      .dom(graph.querySelectorAll('canvas')[1])
      .hasAttribute('role', 'img')
      .hasAttribute(
        'aria-label',
        'Distance: 2024 100.0 km, 2027 42.0 km',
        'a year without a distance is left out',
      );
    assert.dom('table[data-graph]').doesNotExist('no table to replace');

    // Away from it: the graph cleared with the page
    await click('[data-test-explore] a[href="/about-me"]');
    assert.strictEqual(currentURL(), '/about-me');
    assert.dom('.table-graph').doesNotExist();
  });

  test('a list as: scatter-graph is a dot a post, with its Filter and tabs', async function (assert) {
    await visit('/racing/pace');
    await waitFor('.scatter-graph canvas', { timeout: 5000 });

    assert.dom('[data-test-scatter-graph]').exists();
    assert
      .dom('.scatter-graph canvas')
      .hasAttribute('role', 'img')
      .hasAttribute('aria-label', /^Pace \/ Gradient: /, 'its axes and dots');
    assert.dom('[role="tab"]').exists('its tabs');
    assert.dom('table').doesNotExist('its dots, no rows');

    // Away from it: the graph cleared with the page
    await click('[data-test-explore] a[href="/about-me"]');
    assert.dom('.scatter-graph').doesNotExist();
  });

  test('show the source: the Markdown next to the post, scrolled together', async function (assert) {
    await visit(SCRAMBLE);
    assert.dom('[data-test-show-source]').hasText('Show the source');

    await click('[data-test-show-source]');
    await waitFor('[data-test-source] code');

    assert.dom('[data-test-lightbox-label]').hasText('T6: A scramble');
    assert
      .dom('[data-test-source] code')
      .includesText('## The passes', 'the Markdown as written')
      .includesText('<!-- sort filter -->');
    assert
      .dom('[data-test-source-post] h2')
      .exists('and the post it makes, next to it');
    assert
      .dom('[data-test-source-post] [data-source-line]')
      .exists('its blocks know their lines');

    const markdown = find('[data-test-source]') as HTMLElement;
    const post = find('[data-test-source-post]') as HTMLElement;

    markdown.scrollTop = markdown.scrollHeight;
    await waitUntil(() => post.scrollTop > 0, { timeout: 2000 });
    assert.true(post.scrollTop > 0, 'the post follows the Markdown');

    await click('[data-test-lightbox-close]');
    assert.dom('[data-test-source]').doesNotExist();
  });

  test('the search: a key opens it, a result opens its post', async function (assert) {
    await visit('/about-me');
    await triggerKeyEvent(document.body, 'keydown', '/');
    await waitFor('[data-test-search] input');

    await fillIn('[data-test-search] input', 'first munro');
    await waitFor('[data-test-search-result]');

    assert
      .dom('[data-test-search-result]')
      .exists({ count: 2 }, 'both words in each, in any field');
    assert
      .dom('[data-test-search-result] mark')
      .exists('the words found are marked');

    await fillIn('[data-test-search] input', 'nothing like this');
    await waitFor('[role=status]');
    assert.dom('[data-test-search-result]').doesNotExist();

    await fillIn('[data-test-search] input', 'scramble');
    await waitFor('[data-test-search-result]');
    await click('[data-test-search-result]');

    assert.strictEqual(currentURL(), SCRAMBLE, "the post's page");
    assert.dom('[data-test-search] input').doesNotExist('and it closes');
  });

  test('the search: more results than fit, each as high as its lines', async function (assert) {
    await visit('/');
    await triggerKeyEvent(document.body, 'keydown', '/');
    await waitFor('[data-test-search] input');
    await fillIn('[data-test-search] input', 'the');
    await waitFor('[data-test-search-result]');

    // A box too short for them all, as on a blog with many posts
    document.querySelector<HTMLElement>(
      '[data-test-search] [role=listbox]',
    )!.style.height = '100px';

    const results = [...document.querySelectorAll('[data-test-search-result]')];

    assert.true(results.length > 2, 'several results');
    assert.deepEqual(
      results
        .filter((result) => result.scrollHeight > result.clientHeight + 1)
        .map((result) => result.textContent.trim().slice(0, 30)),
      [],
      'each as high as its lines, none spilling over the next',
    );
  });

  test('a button in the theme opens the search', async function (assert) {
    await visit('/');
    await click('[data-test-search-button]:not([aria-label])');

    assert.dom('[data-test-search] input').isFocused();
  });

  test('a list a page at a time, the page in the address', async function (assert) {
    const ids = () =>
      [...document.querySelectorAll('[data-test-post]')].map((element) =>
        element.getAttribute('data-test-post'),
      );

    await visit('/racing/paged');
    assert.deepEqual(
      ids(),
      ['2027-06-12-a-planned-trail', '2024-09-21-an-unlisted-ultra'],
      'per-page: 2',
    );

    await click('.smart-table-pages [aria-label="Page 2"]');
    assert.strictEqual(currentURL(), '/racing/paged?page=2');
    assert.deepEqual(ids(), ['2022-07-03-big-skyrace']);

    await visit('/racing/paged?page=9');
    assert.deepEqual(
      ids(),
      ['2022-07-03-big-skyrace'],
      'past the last page, the last',
    );

    await click('.smart-table-toggle');
    await click('.smart-table-filter .smart-table-choice');
    assert.notOk(
      currentURL().includes('page='),
      'a pick starts the list from its first page',
    );
  });

  test('fewer posts than a page: all of them, no pager', async function (assert) {
    await visit('/');
    assert.dom('[data-test-post]').exists({ count: 3 });
    assert.dom('.smart-table-pages').doesNotExist();
  });
});
