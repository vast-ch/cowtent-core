import { hash } from '@ember/helper';
import { registerDestructor } from '@ember/destroyable';
import { service } from '@ember/service';
import Component from '@glimmer/component';

import { t } from 'ember-intl';
import { modifier } from 'ember-modifier';

import { routeClasses } from '../content/route-colours.ts';
import { nearView, routeMap } from '../content/route-map.ts';
import {
  ProfileWalk,
  profileOf,
  profilePhotos,
} from '../content/route-profile.ts';
import { Lightbox } from './lightbox.gts';
import { RouteProfile } from './route-profile.gts';

import type Owner from '@ember/owner';
import type { GalleryPhoto } from '../content/gallery.ts';
import type { PostRoute } from '../content/route.ts';
import type {
  LayerLabels,
  MapEvents,
  MapState,
  RouteMap,
} from '../content/route-map.ts';
import type { Profile } from '../content/route-profile.ts';
import type { Point } from '../content/schemas.ts';
import type PostViewService from '../services/post-view.ts';

// The colour of its line on the map (app/content/route-colours.ts)
const dot = (index: number) =>
  `mr-1 inline-block size-2.5 rounded-full ${routeClasses(index).bg}`;

// The room kept along the map's bottom for the altitude profile, more with
// the photos' pins on it (with-photos)
const PROFILE_HEIGHT =
  '[--profile-height:5.5rem] sm:[--profile-height:7rem] has-[.with-photos]:[--profile-height:7.25rem] sm:has-[.with-photos]:[--profile-height:9rem]';

interface Args {
  routes: PostRoute[];
  points?: Point[];
  photos?: GalleryPhoto[];
}

/**
 * The post's routes on OpenStreetMap, above the gallery, each in its
 * colour (app/content/route-colours.ts): the tracks,
 * the points of the facts with a latitude and longitude, and the gallery's
 * photos where they were taken (app/content/route-map.ts), and along
 * its bottom the altitude profile (app/components/route-profile.gts),
 * when the tracks have elevations. Under it, the files to download.
 *
 * It's one map: drawn once it's about to scroll into view, or at once
 * when its lightbox opens first, and moved into the lightbox and back as
 * it is, so nothing loads twice. It shows, and changes, what the post's
 * address says (app/services/post-view.ts).
 */
export class Route extends Component<{ Args: Args }> {
  @service declare postView: PostViewService;

  map?: Promise<RouteMap>;
  page?: HTMLElement;
  /** Where on the profile, the same on the page and in the lightbox */
  walk?: ProfileWalk;

  constructor(owner: Owner, args: Args) {
    super(owner, args);

    const profiles = args.routes.map((route) => profileOf(route.track));

    if (
      profiles.length > 0 &&
      profiles.every((profile): profile is Profile => profile !== undefined)
    ) {
      this.walk = new ProfileWalk(profiles, {
        at: (point, walking) =>
          void this.map?.then((map) => map.walkTo(point?.lngLat, walking)),
        zoomed: (route) => void this.map?.then((map) => map.fitRoute(route)),
      });
    }

    registerDestructor(this, () => {
      this.walk?.pause();
      void this.map?.then((map) => map.remove());
    });
  }

  /** The gallery's photos on the profile */
  get profilePhotos() {
    return this.walk
      ? profilePhotos(this.walk.profiles, this.args.photos ?? [])
      : [];
  }

  get showsProfile() {
    return !this.postView.mapState.hidden.includes('profile');
  }

  get profileWithPhotos() {
    return !this.postView.mapState.hidden.includes('photos');
  }

  get on(): MapEvents {
    return {
      moved: this.postView.moved,
      switched: this.postView.switched,
      photo: this.postView.showPhoto,
      enlarge: () => this.postView.showMap(),
      dragged: () => this.walk?.pause(),
    };
  }

  get isMany() {
    return this.args.routes.length > 1;
  }

  get isOpen() {
    return this.postView.view === 'map';
  }

  /** The map, drawn in `place` if it isn't yet */
  draw(place: HTMLElement, labels: LayerLabels, inLightbox: boolean) {
    this.map ??= routeMap(place, {
      tracks: this.args.routes.map((route) => route.track),
      points: this.args.points,
      photos: this.args.photos,
      profile: this.walk !== undefined,
      labels,
      inLightbox,
      eager: true,
      state: this.postView.mapState,
      on: this.on,
    });

    return this.map;
  }

  // Its place on the page, where it comes back to from the lightbox
  onPage = modifier((element: HTMLElement, [labels]: [LayerLabels]) => {
    this.page = element;
    void nearView(element).then(() => {
      if (element.isConnected) void this.draw(element, labels, false);
    });
  });

  // While the lightbox is open, the map is in it
  inLightbox = modifier((element: HTMLElement, [labels]: [LayerLabels]) => {
    // After this render: drawing reads the address, which this mustn't
    // follow, or every move would take the map out and back in
    void Promise.resolve()
      .then(() => this.draw(element, labels, true))
      .then((map) => {
        if (element.isConnected) map.moveTo(element, true);
      });

    return () => {
      const page = this.page;

      if (page?.isConnected)
        void this.map?.then((map) => map.moveTo(page, false));
    };
  });

  // What the address says, wherever the map is
  shows = modifier((_element: HTMLElement, [state]: [MapState]) => {
    void this.map?.then((map) => map.apply(state));
  });

  <template>
    {{#let
      (hash
        track=(t "post.route.layers.track")
        photos=(t "post.route.layers.photos")
        points=(t "post.route.layers.points")
        profile=(t "post.route.layers.profile")
        play=(t "post.route.profile.play")
        pause=(t "post.route.profile.pause")
        fromStart=(t "post.route.profile.from-start")
        toEnd=(t "post.route.profile.to-end")
        climbed=(t "post.route.profile.climbed")
        toClimb=(t "post.route.profile.to-climb")
        zoomIn=(t "post.route.profile.zoom-in")
        zoomOut=(t "post.route.profile.zoom-out")
        enlarge=(t "post.route.enlarge")
        threeD=(t "post.route.three-d")
        flat=(t "post.route.flat")
      )
      as |labels|
    }}
      <section
        class="mt-16"
        aria-labelledby="route-title"
        data-test-route
        {{this.shows this.postView.mapState}}
      >
        <h2 id="route-title" class="section-heading">
          {{t "post.route.map"}}
        </h2>

        <figure class="route mt-6">
          <div
            class="route-map relative isolate flex aspect-[16/15] w-full items-center justify-center overflow-hidden rounded-2xl bg-stone-100 font-sans sm:aspect-[16/10]
              {{PROFILE_HEIGHT}}"
            role="region"
            aria-labelledby="route-title"
            {{this.onPage labels}}
          >
            {{#unless this.isOpen}}
              {{#if this.walk}}
                {{#if this.showsProfile}}
                  <RouteProfile
                    @walk={{this.walk}}
                    @photos={{this.profilePhotos}}
                    @labels={{labels}}
                    @withPhotos={{this.profileWithPhotos}}
                    @ringed={{this.postView.mapState.shown}}
                    @onPhoto={{this.postView.showPhoto}}
                  />
                {{/if}}
              {{/if}}
            {{/unless}}
          </div>
        </figure>

        {{! Each GPX to download, a dot of its colour on the map; several
          each by its description }}
        <p
          class="mt-3 text-sm/6 text-slate-700 [&_a]:text-colour-1-700 [&_a]:underline hover:[&_a]:text-colour-1-900"
          data-test-route-downloads
        >
          {{#each @routes as |route index|}}
            {{if index " · "}}<a
              href={{route.gpx}}
              download
              title={{t "post.route.download"}}
              class="whitespace-nowrap"
              data-test-route-download
            ><span class={{dot index}} aria-hidden="true"></span>{{if
                this.isMany
                route.description
                (t "post.route.download")
              }}</a>
          {{/each}}
        </p>

        <Lightbox
          @isOpen={{this.isOpen}}
          @onClose={{this.postView.close}}
          @label={{t "post.route.map"}}
          @closeLabel={{t "post.route.close"}}
          data-test-route-lightbox
        >
          {{#if this.isOpen}}
            <div class="flex min-h-0 flex-1 px-4 pb-4 sm:px-16" data-beside>
              <div
                class="route-map route-map-lightbox relative isolate min-h-0 w-full flex-1 overflow-hidden rounded-xl bg-stone-100 font-sans
                  {{PROFILE_HEIGHT}}"
                role="region"
                aria-label={{t "post.route.map"}}
                {{this.inLightbox labels}}
              >
                {{#if this.walk}}
                  {{#if this.showsProfile}}
                    <RouteProfile
                      @walk={{this.walk}}
                      @photos={{this.profilePhotos}}
                      @labels={{labels}}
                      @withPhotos={{this.profileWithPhotos}}
                      @ringed={{this.postView.mapState.shown}}
                      @onPhoto={{this.postView.showPhoto}}
                    />
                  {{/if}}
                {{/if}}
              </div>
            </div>
          {{/if}}
        </Lightbox>
      </section>
    {{/let}}
  </template>
}
