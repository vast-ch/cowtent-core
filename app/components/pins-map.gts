import Component from '@glimmer/component';
import { service } from '@ember/service';

import { modifier } from 'ember-modifier';

import { pinsMap } from '../content/pins-map.ts';
import { postModels } from '../content/sections.ts';

import type RouterService from '@ember/routing/router-service';
import type { Pin, PinsOnMap } from '../content/pins-map.ts';

/**
 * A list as: map, its posts' places as pins (app/content/pins-map.ts),
 * each opening its post; the prerender draws an empty box for it. Where
 * it is and how close is in the address (`lat`, `lng`, `zoom`, the
 * controllers' query params), so going back, or to it again, shows the
 * same.
 */
export class PinsMap extends Component<{
  Args: {
    pins: Pin[];
    /** The posts whose pins show: those its Filter leaves (SmartTable) */
    shown: string[];
  };
}> {
  @service declare router: RouterService;

  draw = modifier((element: HTMLElement, [pins]: [Pin[]]) => {
    if (import.meta.env.SSR) return;

    const drawn = pinsMap(element, pins, {
      // Read when it's drawn, not while this runs: the address changes as
      // the map moves and the Filter picks, which mustn't draw it again
      view: () => {
        const { lat, lng, zoom } = this.router.currentRoute?.queryParams ?? {};
        const [y, x, z] = [Number(lat), Number(lng), Number(zoom)];

        return lat &&
          Number.isFinite(y) &&
          Number.isFinite(x) &&
          Number.isFinite(z)
          ? { center: [y, x], zoom: z }
          : undefined;
      },
      open: (post) =>
        void this.router.transitionTo('item', ...postModels(post)),
      moved: ([at, on], close) =>
        void this.router.replaceWith({
          queryParams: {
            lat: at.toFixed(5),
            lng: on.toFixed(5),
            zoom: close.toFixed(2),
          },
        }),
    });

    this.drawn = drawn;

    return () => void drawn.then(({ remove }) => remove());
  });

  drawn?: Promise<PinsOnMap>;

  // The pins of the posts shown, on the map drawn: picked in the Filter
  shows = modifier((_element: HTMLElement, [shown]: [string[]]) => {
    void this.drawn?.then(({ show }) => show(shown));
  });

  <template>
    <div
      class="pins-map not-prose relative isolate my-6 aspect-[16/10] w-full overflow-hidden rounded-2xl bg-stone-100 font-sans"
      data-test-pins-map={{@pins.length}}
      {{this.draw @pins}}
      {{this.shows @shown}}
    ></div>
  </template>
}
