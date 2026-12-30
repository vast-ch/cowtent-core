/**
 * The altitude profile under a route's map (app/content/route-map.ts):
 * the track's elevation along its distance, like the relief under a
 * route on Strava. Hovered, it tells how far it is from the start and to
 * the end, how much is climbed and still to climb there, and the map
 * shows a walker on that spot; played, the walker walks the route. A
 * post's routes (routes/01 - route.gpx, routes/02 - route.gpx, …) are one relief end to
 * end, each stretch in its route's colour (app/content/route-colours.ts);
 * a click on one zooms in on it, and a button back out.
 */

import { tracked } from '@glimmer/tracking';

import type { GalleryPhoto } from './gallery.ts';

/** A spot of the track, `distance` and the climbs in metres from the start */
export interface ProfilePoint {
  lngLat: [number, number];
  elevation: number;
  distance: number;
  ascent: number;
  descent: number;
}

export interface Profile {
  points: ProfilePoint[];
  distance: number;
  ascent: number;
  descent: number;
  lowest: number;
  highest: number;
}

/** The words of the profile, in the blog's language */
export interface ProfileLabels {
  play: string;
  pause: string;
  fromStart: string;
  toEnd: string;
  climbed: string;
  toClimb: string;
  zoomIn: string;
  zoomOut: string;
}

/**
 * A photo on the profile, the gallery's `index`: on `route`, `distance`
 * metres from that route's start
 */
export interface ProfilePhoto {
  index: number;
  src: string;
  caption: string;
  route: number;
  distance: number;
}

// Up or down by less than this, from the last turn, is the GPS's noise
const NOISE = 3;
// A photo taken this close to the track is on its profile
export const NEAR = 150;
// The walk from start to end, in seconds: longer for a longer route
const SECONDS_PER_KM = 1.5;
const SHORTEST_WALK = 12;
const LONGEST_WALK = 45;
// The profile's ticks, in metres along the route: the shortest step that
// makes at most TICKS of them
const TICK_STEPS = [1000, 2000, 5000, 10000, 20000, 50000, 100000];
const TICKS = 8;

const EARTH = 6371008.8;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Metres between two [lng, lat] */
export function metres(
  [lng1, lat1]: [number, number],
  [lng2, lat2]: [number, number],
) {
  const a =
    Math.sin(radians(lat2 - lat1) / 2) ** 2 +
    Math.cos(radians(lat1)) *
      Math.cos(radians(lat2)) *
      Math.sin(radians(lng2 - lng1) / 2) ** 2;

  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * The profile of a track of [lat, lng, elevation?] (lib/route.mjs), or
 * nothing when it has no elevation; a point without one takes the last
 * one before it (or the first one after it)
 */
export function profileOf(
  track: [number, number, number?][],
): Profile | undefined {
  const first = track.find((point) => point[2] !== undefined)?.[2];

  if (track.length < 2 || first === undefined) return undefined;

  const points: ProfilePoint[] = [];
  let elevation = first;
  let distance = 0;
  let ascent = 0;
  let descent = 0;
  // The last turn up or down, to leave out the noise
  let turn = first;

  for (const [lat, lng, ele] of track) {
    const lngLat: [number, number] = [lng, lat];
    const last = points.at(-1);

    if (ele !== undefined) elevation = ele;
    if (last) distance += metres(last.lngLat, lngLat);

    if (elevation - turn >= NOISE) {
      ascent += elevation - turn;
      turn = elevation;
    } else if (turn - elevation >= NOISE) {
      descent += turn - elevation;
      turn = elevation;
    }

    points.push({ lngLat, elevation, distance, ascent, descent });
  }

  const elevations = points.map((point) => point.elevation);

  return {
    points,
    distance,
    ascent,
    descent,
    lowest: Math.min(...elevations),
    highest: Math.max(...elevations),
  };
}

/**
 * Routes end to end, one after the other: the distances and climbs go on
 * from where the last one stopped. `starts` is where each begins along it.
 */
export function joinProfiles(profiles: Profile[]): {
  profile: Profile;
  starts: number[];
} {
  const points: ProfilePoint[] = [];
  const starts: number[] = [];
  let distance = 0;
  let ascent = 0;
  let descent = 0;

  for (const profile of profiles) {
    starts.push(distance);

    for (const point of profile.points) {
      points.push({
        ...point,
        distance: distance + point.distance,
        ascent: ascent + point.ascent,
        descent: descent + point.descent,
      });
    }

    distance += profile.distance;
    ascent += profile.ascent;
    descent += profile.descent;
  }

  return {
    profile: {
      points,
      distance,
      ascent,
      descent,
      lowest: Math.min(...profiles.map((profile) => profile.lowest)),
      highest: Math.max(...profiles.map((profile) => profile.highest)),
    },
    starts,
  };
}

/** The spot `distance` metres from the start, between the track's points */
export function pointAt(profile: Profile, distance: number): ProfilePoint {
  const { points } = profile;
  const at = Math.max(0, Math.min(distance, profile.distance));
  let low = 0;
  let high = points.length - 1;

  while (high - low > 1) {
    const middle = (low + high) >> 1;

    if (points[middle]!.distance <= at) low = middle;
    else high = middle;
  }

  const a = points[low]!;
  const b = points[high]!;
  const part =
    b.distance > a.distance ? (at - a.distance) / (b.distance - a.distance) : 0;
  const mix = (x: number, y: number) => x + (y - x) * part;

  return {
    lngLat: [mix(a.lngLat[0], b.lngLat[0]), mix(a.lngLat[1], b.lngLat[1])],
    elevation: mix(a.elevation, b.elevation),
    distance: at,
    ascent: mix(a.ascent, b.ascent),
    descent: mix(a.descent, b.descent),
  };
}

/** How far along the track `lngLat` is, if it's within NEAR of it */
export function distanceAlong(
  profile: Profile,
  lngLat: [number, number],
): number | undefined {
  let best: { off: number; distance: number } | undefined;

  for (const point of profile.points) {
    const off = metres(point.lngLat, lngLat);

    if (!best || off < best.off) best = { off, distance: point.distance };
  }

  return best && best.off <= NEAR ? best.distance : undefined;
}

/** 1.2 km, 850 m */
export function km(metres: number, locale?: string) {
  return metres < 1000
    ? `${Math.round(metres / 10) * 10} m`
    : `${(metres / 1000).toLocaleString(locale, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })} km`;
}

/** 1 234 m */
export const altitude = (metres: number, locale?: string) =>
  `${Math.round(metres).toLocaleString(locale)} m`;

/** How long a walk along `metres` takes, in seconds */
export const walkSeconds = (metres: number) =>
  Math.min(
    LONGEST_WALK,
    Math.max(SHORTEST_WALK, (metres / 1000) * SECONDS_PER_KM),
  );

/** The profile's ticks along `total` metres: every so many km */
export function ticksOf(total: number): number[] {
  const step =
    TICK_STEPS.find((each) => total / each <= TICKS) ?? TICK_STEPS.at(-1)!;
  const ticks = [];

  for (let at = step; at < total; at += step) ticks.push(at);

  return ticks;
}

/**
 * The gallery's photos on the profile: on the route they were taken on,
 * where they were at that time, or else on a route they're close to
 */
export function profilePhotos(
  profiles: Profile[],
  photos: GalleryPhoto[],
): ProfilePhoto[] {
  const lngLat = ([lat, lng]: [number, number]): [number, number] => [lng, lat];

  return photos.flatMap(({ photo, caption, position, route, along }, index) => {
    const at = position ?? along;

    if (!at) return [];

    const candidates =
      route !== null && route < profiles.length
        ? [route]
        : profiles.map((_, each) => each);

    for (const each of candidates) {
      const distance = distanceAlong(
        profiles[each]!,
        lngLat((each === route && along) || at),
      );

      if (distance !== undefined)
        return [
          {
            index,
            caption,
            route: each,
            distance,
            src: photo.imageUrlFor(160, 'avif') ?? '',
          },
        ];
    }

    return [];
  });
}

/** What the profile tells the map */
export interface ProfileEvents {
  /** The spot hovered or walked to, nothing when it's left */
  at: (point: ProfilePoint | undefined, walking: boolean) => void;
  /** Zoomed in on a route, by its place, or out to all of them */
  zoomed: (route: number | undefined) => void;
}

/**
 * Where on the profile: the route zoomed in on, the walk's place, the spot
 * hovered. One for the post's profile, on the page and in the map's
 * lightbox (app/components/route-profile.gts); it tells the map
 * (`on`), which shows a walker there.
 */
export class ProfileWalk {
  @tracked zoomed?: number;
  /** Where the walk is, or was paused */
  @tracked position?: number;
  @tracked hovered?: number;
  @tracked walking = false;
  readonly joined: ReturnType<typeof joinProfiles>;
  #frame?: number;

  constructor(
    readonly profiles: Profile[],
    readonly on: ProfileEvents,
  ) {
    this.joined = joinProfiles(profiles);
  }

  /** All the routes end to end, or the one zoomed in on */
  get profile(): Profile {
    return this.zoomed === undefined
      ? this.joined.profile
      : this.profiles[this.zoomed]!;
  }

  /** The spot shown: hovered, or else where the walk is */
  get at(): number | undefined {
    return this.hovered ?? this.position;
  }

  get point(): ProfilePoint | undefined {
    return this.at === undefined ? undefined : pointAt(this.profile, this.at);
  }

  #tell() {
    this.on.at(this.point, this.walking);
  }

  hover = (distance: number | undefined) => {
    this.hovered = distance;
    this.#tell();
  };

  toggle = () => (this.walking ? this.pause() : this.play());

  play = () => {
    const total = this.profile.distance;
    const seconds = walkSeconds(total);
    let last: number | undefined;

    if (this.position === undefined || this.position >= total)
      this.position = 0;

    const step = (time: number) => {
      this.position = Math.min(
        total,
        this.position! +
          (last === undefined ? 0 : ((time - last) / 1000 / seconds) * total),
      );
      last = time;
      this.#frame =
        this.position < total ? requestAnimationFrame(step) : undefined;
      this.walking = this.#frame !== undefined;
      this.#tell();
    };

    this.walking = true;
    this.#frame = requestAnimationFrame(step);
  };

  pause = () => {
    if (this.#frame !== undefined) cancelAnimationFrame(this.#frame);

    this.#frame = undefined;
    this.walking = false;
  };

  /** Shows one route, or all of them again: the walk starts over */
  zoom = (route: number | undefined) => {
    if (route === this.zoomed) return;

    this.stop();
    this.zoomed = route;
    this.on.zoomed(route);
  };

  /** No walk, no spot */
  stop = () => {
    this.pause();
    this.position = undefined;
    this.hovered = undefined;
    this.#tell();
  };
}
