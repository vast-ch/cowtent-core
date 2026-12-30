import { fn } from '@ember/helper';
import { on } from '@ember/modifier';
import { registerDestructor } from '@ember/destroyable';
import { service } from '@ember/service';
import { htmlSafe } from '@ember/template';
import Component from '@glimmer/component';
import { cached } from '@glimmer/tracking';

import { routeClasses } from '../content/route-colours.ts';
import { altitude, km, pointAt, ticksOf } from '../content/route-profile.ts';

import type Owner from '@ember/owner';
import type { TOC } from '@ember/component/template-only';
import type { IntlService } from 'ember-intl';
import type {
  ProfileLabels,
  ProfilePhoto,
  ProfilePoint,
  ProfileWalk,
} from '../content/route-profile.ts';

interface Args {
  walk: ProfileWalk;
  photos: ProfilePhoto[];
  labels: ProfileLabels;
  withPhotos: boolean;
  /** The photo ringed, by its place in the gallery */
  ringed?: number;
  onPhoto: (index: number) => void;
}

// A line icon, 24 by 24
const Line: TOC<{ Blocks: { default: [] } }> = <template>
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >{{yield}}</svg>
</template>;

// A dot where it started, the way behind it
const FromStart = <template>
  <Line><circle cx="5" cy="12" r="3" fill="currentColor" /><path
      d="M8 12h12M16 8l4 4-4 4"
    /></Line>
</template>;
// The way ahead to a flag
const ToEnd = <template>
  <Line><path d="M3 12h9M8 8l4 4-4 4" /><path
      d="M16 21V4l5 2.5-5 2.5"
      fill="currentColor"
    /></Line>
</template>;
// A slope behind, climbed
const Climbed = <template>
  <Line><path d="M3 20l7-9 4 4 7-9" /><path d="M15 6h6v6" /></Line>
</template>;
// A slope ahead, dashed: still to climb
const ToClimb = <template>
  <Line><path d="M3 20l7-9 4 4 7-9" stroke-dasharray="2.5 3" /><path
      d="M15 6h6v6"
    /></Line>
</template>;

const NUMBER =
  'flex items-center gap-1 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-stone-300';

const style = (css: string) => htmlSafe(css);

/**
 * The altitude profile along the bottom of a route's map
 * (app/components/route.gts): the track's elevation along its distance,
 * like the relief under a route on Strava. Hovered, it tells how far it
 * is from the start and to the end, how much is climbed and still to
 * climb there, and the map shows a walker on that spot; played, the
 * walker walks the route. Several routes are one relief end to end, each
 * stretch in its route's colour (app/content/route-colours.ts); a click
 * on one zooms in on it, and a button back out. Where it is, is `@walk`'s
 * (app/content/route-profile.ts).
 */
export class RouteProfile extends Component<{
  Args: Args;
  Element: HTMLDivElement;
}> {
  @service declare intl: IntlService;

  constructor(owner: Owner, args: Args) {
    super(owner, args);
    registerDestructor(this, () => args.walk.pause());
  }

  get locale() {
    return this.intl.primaryLocale;
  }

  get many() {
    return this.args.walk.profiles.length > 1;
  }

  get profile() {
    return this.args.walk.profile;
  }

  // A little room above and below the relief, and never flatter than
  // 100 m; the photos' pins have their own room above it
  get bounds() {
    const { lowest, highest } = this.profile;
    const span = Math.max(highest - lowest, 100);
    const bottom = lowest - span * 0.08;

    return { bottom, top: bottom + span * 1.12 };
  }

  x = (distance: number) => (distance / this.profile.distance) * 100;

  y = (elevation: number) => {
    const { top, bottom } = this.bounds;

    return ((top - elevation) / (top - bottom)) * 100;
  };

  line = (points: ProfilePoint[]) =>
    points
      .map(
        (point, index) =>
          `${index ? 'L' : 'M'}${this.x(point.distance).toFixed(2)} ${this.y(point.elevation).toFixed(2)}`,
      )
      .join('');

  area = (points: ProfilePoint[]) =>
    `${this.line(points)}L${this.x(points.at(-1)!.distance).toFixed(2)} 100L${this.x(points[0]!.distance).toFixed(2)} 100Z`;

  /** Each route's stretch, in its colour */
  get stretches() {
    const { walk } = this.args;

    if (walk.zoomed !== undefined)
      return [this.stretch(walk.zoomed, this.profile.points)];

    let first = 0;

    return walk.profiles.map((route, index) => {
      const points = this.profile.points.slice(
        first,
        first + route.points.length,
      );

      first += route.points.length;

      return this.stretch(index, points);
    });
  }

  stretch(index: number, points: ProfilePoint[]) {
    return {
      index,
      d: this.area(points),
      class: `route-relief-stretch ${routeClasses(index).fill} [fill-opacity:0.45]`,
    };
  }

  get walked() {
    return style(
      `clip-path: inset(0 ${100 - this.x(this.args.walk.position ?? 0)}% 0 0)`,
    );
  }

  /** A tick every so many km: a faint line down the relief, its distance at the foot */
  get ticks() {
    const kilometres = new Intl.NumberFormat(this.locale, {
      style: 'unit',
      unit: 'kilometer',
      maximumFractionDigits: 0,
    });

    return ticksOf(this.profile.distance).map((at) => ({
      style: style(`left: ${this.x(at)}%`),
      label: kilometres.format(at / 1000),
    }));
  }

  /** The photos taken on the way, the pin's tip on the relief where it was */
  @cached
  get pins() {
    const { walk, ringed } = this.args;

    return this.args.photos.flatMap((photo) => {
      if (walk.zoomed !== undefined && photo.route !== walk.zoomed) return [];

      const along =
        photo.distance +
        (walk.zoomed === undefined ? walk.joined.starts[photo.route]! : 0);

      return [
        {
          ...photo,
          ringed: photo.index === ringed,
          style: style(
            `left: ${this.x(along)}%; top: ${this.y(pointAt(this.profile, along).elevation)}%`,
          ),
        },
      ];
    });
  }

  get withPhotos() {
    return this.args.withPhotos && this.pins.length > 0;
  }

  get highest() {
    return altitude(this.profile.highest, this.locale);
  }

  get lowest() {
    return altitude(this.profile.lowest, this.locale);
  }

  /** The spot and its numbers, while hovered or walked */
  @cached
  get spot() {
    const { walk } = this.args;
    const { point } = walk;

    if (!point) return undefined;

    const left = `${this.x(point.distance)}%`;
    const total = this.profile;

    return {
      cursor: style(`left: ${left}`),
      dot: style(`left: ${left}; top: ${this.y(point.elevation)}%`),
      // Over the spot, kept inside the strip
      numbers: style(
        `left: clamp(0%, calc(${left} - 5.25rem), calc(100% - 10.5rem))`,
      ),
      height: altitude(point.elevation, this.locale),
      fromStart: km(point.distance, this.locale),
      toEnd: km(total.distance - point.distance, this.locale),
      climbed: altitude(point.ascent, this.locale),
      toClimb: altitude(total.ascent - point.ascent, this.locale),
    };
  }

  // The spot under the pointer, hovered or touched and dragged along
  along = (event: PointerEvent | MouseEvent) => {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();

    return (
      (Math.max(0, Math.min(event.clientX - box.left, box.width)) / box.width) *
      this.profile.distance
    );
  };

  hover = (event: PointerEvent) => this.args.walk.hover(this.along(event));

  leave = () => this.args.walk.hover(undefined);

  // A click on a route's stretch zooms in on it
  zoomIn = (event: MouseEvent) => {
    const { walk } = this.args;

    if (!this.many || walk.zoomed !== undefined) return;

    const at = this.along(event);

    walk.zoom(
      Math.max(
        0,
        walk.joined.starts.findLastIndex((start) => start <= at),
      ),
    );
  };

  zoomOut = (event: MouseEvent) => {
    event.stopPropagation();
    this.args.walk.zoom(undefined);
  };

  photo = (index: number, event: MouseEvent) => {
    event.stopPropagation();
    this.args.onPhoto(index);
  };

  <template>
    {{! A strip along the map's bottom, as high as the map makes room for
      (--profile-height, app/components/route.gts) }}
    <div
      class="route-profile group/profile absolute inset-x-2 bottom-2 z-[2] flex h-(--profile-height) items-stretch gap-2 rounded-xl bg-white/85 p-2 pl-1 font-sans text-stone-900 shadow-md backdrop-blur-sm
        {{if this.spot 'is-at'}}
        {{if this.withPhotos 'with-photos'}}
        {{if this.isZoomed 'is-zoomed'}}
        {{if @walk.walking 'is-walking'}}"
      ...attributes
    >
      <button
        type="button"
        class="route-play flex size-9 shrink-0 cursor-pointer items-center justify-center self-center rounded-full text-colour-1-700 hover:bg-colour-1-50 focus-visible:outline-2 focus-visible:outline-colour-1-600 [&_svg]:size-6"
        title={{if @walk.walking @labels.pause @labels.play}}
        aria-label={{if @walk.walking @labels.pause @labels.play}}
        {{on "click" @walk.toggle}}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          {{#if @walk.walking}}
            <path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor" />
          {{else}}
            <path d="M8 5v14l11-7z" fill="currentColor" />
          {{/if}}
        </svg>
      </button>

      {{! template-lint-disable no-invalid-interactive }}
      <div
        class="route-profile-chart relative min-w-0 flex-1 touch-pan-y
          {{if
            this.many
            'cursor-zoom-in group-[.is-zoomed]/profile:cursor-crosshair'
            'cursor-crosshair'
          }}"
        title={{if this.canZoomIn @labels.zoomIn}}
        {{on "pointermove" this.hover}}
        {{on "pointerleave" this.leave}}
        {{on "click" this.zoomIn}}
      >
        {{! The relief and what's on it, under the room for the pins }}
        <div
          class="absolute inset-x-0 top-0 bottom-0 group-[.with-photos]/profile:top-7 sm:group-[.with-photos]/profile:top-10"
        >
          <div
            class="route-profile-ticks pointer-events-none absolute inset-0 text-[0.625rem] leading-none font-medium whitespace-nowrap text-stone-500 tabular-nums"
            aria-hidden="true"
          >
            {{#each this.ticks as |tick|}}
              <span
                class="absolute inset-y-0 flex items-end border-l border-stone-500/30 pl-0.5"
                style={{tick.style}}
              >{{tick.label}}</span>
            {{/each}}
          </div>

          <svg
            class="route-relief absolute inset-0 size-full overflow-visible"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {{#each this.stretches as |stretch|}}
              <path
                class={{stretch.class}}
                data-route={{stretch.index}}
                d={{stretch.d}}
              />
            {{/each}}
            <path
              class="route-relief-walked fill-colour-1-600 [fill-opacity:0.3]"
              style={{this.walked}}
              d={{this.area this.profile.points}}
            />
            <path
              class="fill-none stroke-stone-700 [stroke-width:1.5] [vector-effect:non-scaling-stroke]"
              d={{this.line this.profile.points}}
            />
          </svg>

          {{#each (if this.withPhotos this.pins) as |pin|}}
            <button
              type="button"
              class="route-profile-photo group/pin absolute z-[1] block w-5 -translate-x-1/2 -translate-y-full cursor-pointer sm:w-8
                {{if pin.ringed 'is-shown'}}"
              style={{pin.style}}
              title={{pin.caption}}
              aria-label={{pin.caption}}
              {{on "click" (fn this.photo pin.index)}}
            >
              <span
                class="route-bubble flex flex-col items-center drop-shadow-md"
              >
                <img
                  class="aspect-square w-full rounded-full object-cover ring-2 ring-white group-[.is-shown]/pin:ring-4 group-[.is-shown]/pin:ring-colour-1-600"
                  src={{pin.src}}
                  alt=""
                />
                <span
                  class="route-tip -mt-px h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-white group-[.is-shown]/pin:border-t-colour-1-600 sm:border-x-[5px] sm:border-t-[8px]"
                ></span>
              </span>
            </button>
          {{/each}}

          {{#if this.spot}}
            <span
              class="pointer-events-none absolute z-[3] size-3.5 -translate-1/2 rounded-full bg-colour-1-600 ring-2 ring-white"
              style={{this.spot.dot}}
            ></span>
          {{/if}}

          {{! The highest and the lowest, in the relief's corners, a little
            backing to be read over its line }}
          <div
            class="route-profile-scale pointer-events-none absolute inset-0 z-[2] text-[0.625rem] leading-none font-medium whitespace-nowrap text-stone-600 tabular-nums"
            aria-hidden="true"
          >
            <span
              class="absolute top-0 left-0 rounded bg-white/75 px-1 py-0.5"
            >{{this.highest}}</span>
            <span
              class="absolute bottom-0 left-0 rounded bg-white/75 px-1 py-0.5"
            >{{this.lowest}}</span>
          </div>
        </div>

        {{#if this.spot}}
          <span
            class="pointer-events-none absolute inset-y-0 z-[2] w-px -translate-x-1/2 bg-stone-900/60"
            style={{this.spot.cursor}}
          ></span>
        {{/if}}

        {{#if this.isZoomed}}
          {{! Back to all the routes, over the relief's top right }}
          <button
            type="button"
            class="route-zoom-out absolute top-0 right-0 z-[4] flex cursor-pointer items-center gap-0.5 rounded-full bg-white/90 py-0.5 pr-2 pl-1 text-xs font-medium text-colour-1-700 shadow-sm ring-1 ring-stone-900/10 hover:bg-colour-1-50 focus-visible:outline-2 focus-visible:outline-colour-1-600 [&_svg]:size-3.5"
            aria-label={{@labels.zoomOut}}
            {{on "click" this.zoomOut}}
          ><Line><path d="M15 18l-6-6 6-6" /></Line>{{@labels.zoomOut}}</button>
        {{/if}}
      </div>

      {{! The numbers at the spot, above the strip over it: how high, how far
        from the start and to the end, how much climbed and still to climb
        (the dashed slope) }}
      <div
        class="route-profile-numbers pointer-events-none absolute bottom-full mb-2 grid w-max grid-cols-2 gap-x-3 gap-y-0.5 rounded-lg bg-stone-900/90 px-2.5 py-1.5 text-xs whitespace-nowrap text-white tabular-nums shadow-lg
          {{unless this.spot 'invisible'}}"
        style={{this.spot.numbers}}
        aria-live="polite"
      >
        {{#if this.spot}}
          <span
            class="route-number-height col-span-2 text-sm font-semibold"
          >{{this.spot.height}}</span>
          <span
            class="route-number-from-start {{NUMBER}}"
            title={{@labels.fromStart}}
          ><FromStart /><span
              class="route-number-value"
            >{{this.spot.fromStart}}</span></span>
          <span
            class="route-number-to-end {{NUMBER}} text-stone-300"
            title={{@labels.toEnd}}
          ><ToEnd /><span
              class="route-number-value"
            >{{this.spot.toEnd}}</span></span>
          <span
            class="route-number-climbed {{NUMBER}}"
            title={{@labels.climbed}}
          ><Climbed /><span
              class="route-number-value"
            >{{this.spot.climbed}}</span></span>
          <span
            class="route-number-to-climb {{NUMBER}} text-stone-300"
            title={{@labels.toClimb}}
          ><ToClimb /><span
              class="route-number-value"
            >{{this.spot.toClimb}}</span></span>
        {{/if}}
      </div>
    </div>
  </template>

  get isZoomed() {
    return this.args.walk.zoomed !== undefined;
  }

  get canZoomIn() {
    return this.many && !this.isZoomed;
  }
}
