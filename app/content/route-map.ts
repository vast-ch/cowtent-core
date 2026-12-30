import { waitForPromise } from '@ember/test-waiters';
import { isTesting } from '@embroider/macros';

import { routeColour } from './route-colours.ts';
import { TERRAIN_SOURCE } from './route-map-3d.ts';

import type {
  IControl,
  Map as MapLibreMap,
  MapLayerMouseEvent,
  Marker,
} from 'maplibre-gl';
import type { GalleryPhoto } from './gallery.ts';
import type { Point } from './schemas.ts';

/**
 * OpenStreetMap in the Swiss style, from OSM Switzerland's tile server:
 * the whole world, without a key; the same map as winds.mobi's
 */
export const TILES = 'https://tile.osm.ch/switzerland/{z}/{x}/{y}.png';
export const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';

/** The names of the map's switches and buttons, in the blog's language */
export interface LayerLabels {
  track: string;
  photos: string;
  points: string;
  profile: string;
  enlarge: string;
  threeD: string;
  flat: string;
}

export type LayerName = 'track' | 'photos' | 'points' | 'profile';

export const LAYER_NAMES: LayerName[] = [
  'track',
  'photos',
  'points',
  'profile',
];

/** What a map shows (app/services/post-view.ts), the whole route without a center */
export interface MapState {
  center?: [number, number];
  zoom?: number;
  /** The photo ringed, by its place in the gallery */
  shown?: number;
  hidden: LayerName[];
  /** Tilted is 3D, over the terrain (route-map-3d.ts); flat without */
  pitch?: number;
  bearing?: number;
}

/** What a map tells when it's moved, switched or clicked */
export interface MapEvents {
  moved?: (
    center: [number, number],
    zoom: number,
    angle: { pitch: number; bearing: number },
  ) => void;
  switched?: (hidden: LayerName[]) => void;
  photo?: (index: number) => void;
  enlarge?: () => void;
  /** Moved by hand: the profile's walk stops */
  dragged?: () => void;
}

export interface RouteMap {
  /** Shows what the address says it should */
  apply: (state: MapState) => void;
  /**
   * Moves the map, as it is, into another place: the post's map into its
   * lightbox and back, so it's one map that doesn't load anything again
   */
  moveTo: (place: HTMLElement, inLightbox: boolean) => void;
  /** The walker at the profile's spot, followed while it walks; gone without */
  walkTo: (lngLat: [number, number] | undefined, walking: boolean) => void;
  /** The route the profile zoomed in on, or all of them */
  fitRoute: (route: number | undefined) => void;
  remove: () => void;
}

// [lat, lng, elevation?] of each point of a route (lib/route.mjs)
export type Track = [number, number, number?][];

export interface Pins {
  /** Each route's track, in its colour */
  tracks: Track[];
  points?: Point[];
  photos?: GalleryPhoto[];
  /** An altitude profile along its bottom (app/components/route-profile.gts) */
  profile?: boolean;
  labels?: LayerLabels;
  /** The map in its lightbox: the wheel zooms it, no button to enlarge it */
  inLightbox?: boolean;
  /** Drawn now, not once it's about to scroll into view */
  eager?: boolean;
  state?: MapState;
  on?: MapEvents;
}

/** A walker, for the pin on the map at the profile's spot */
const WALKER =
  '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="13" cy="4" r="2"/><path d="M10.5 7.5l-3 1.5-1.5 4 1.8.6 1.1-2.9 1.2-.6-1.6 8.4L5 21.2l1.4 1.3 4.2-3.4.9-3.6 2 2V22h1.9v-5.7l-2.1-2.1.7-3.5 1.2 1.5H19v-1.9h-2.9l-1.9-3.1c-.5-.8-1.2-1.2-2-1.2-.3 0-.6.1-.9.2z"/><path d="M17.3 9.3l1.4 13h-1l-1.3-12.4z"/></svg>';

/** An element with its classes */
const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
) => {
  const element = document.createElement(tag);

  element.className = className;

  return element;
};

/**
 * A photo where it was taken: a round bubble on a pin, the pin's tip on the
 * place, so the photo doesn't hide it. Ringed in colour-1 while it's the
 * one shown (`is-shown`).
 */
function photoPin(src: string, caption: string): HTMLButtonElement {
  const pin = el('button', 'route-photo group/pin block cursor-pointer');
  const bubble = el(
    'span',
    'route-bubble flex flex-col items-center drop-shadow-md',
  );
  const img = el(
    'img',
    'aspect-square w-full rounded-full object-cover ring-2 ring-white group-[.is-shown]/pin:ring-4 group-[.is-shown]/pin:ring-colour-1-600',
  );
  const tip = el(
    'span',
    'route-tip -mt-px h-0 w-0 border-x-[4px] border-t-[6px] border-x-transparent border-t-white group-[.is-shown]/pin:border-t-colour-1-600',
  );

  pin.type = 'button';
  pin.title = caption;
  pin.setAttribute('aria-label', caption);
  img.src = src;
  img.alt = '';
  bubble.append(img, tip);
  pin.append(bubble);

  return pin;
}

/** The walker on the map at the profile's spot: a pin like the photos' */
function walkerPin(): HTMLButtonElement {
  const pin = el('button', 'route-walker pointer-events-none block w-8');
  const bubble = el('span', 'flex flex-col items-center drop-shadow-md');

  pin.type = 'button';
  pin.tabIndex = -1;
  pin.setAttribute('aria-hidden', 'true');
  bubble.innerHTML = WALKER;
  bubble.firstElementChild!.setAttribute(
    'class',
    'aspect-square w-full rounded-full bg-colour-1-600 p-1 text-white ring-2 ring-white',
  );
  bubble.append(
    el(
      'span',
      '-mt-px h-0 w-0 border-x-[6px] border-t-[9px] border-x-transparent border-t-white',
    ),
  );
  pin.append(bubble);

  return pin;
}

/** A length in CSS, rem or px, in pixels */
const pixels = (length: string) =>
  parseFloat(length) *
  (length.trim().endsWith('rem')
    ? parseFloat(getComputedStyle(document.documentElement).fontSize)
    : 1);

/** How tilted the terrain button makes the map */
const PITCH = 60;

/** The terrain a tilted map stands on */
const TERRAIN = { source: 'terrain', exaggeration: 1 };

/**
 * Around the route when the whole of it is shown; at the bottom, the
 * altitude profile's height on top (fitPadding)
 */
const PADDING = 24;

// stone-900, as the rest of the blog; the routes are in the theme's
// colours (app/content/route-colours.ts)
const POINT_RIM = '#1c1917';

const EXPAND =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const NONE: RouteMap = {
  apply: () => {},
  moveTo: () => {},
  walkTo: () => {},
  fitRoute: () => {},
  remove: () => {},
};

/** Marks the 3D button's tilt as a move by hand, like a drag's or the zoom's */
const BY_HAND = { byHand: true };

/**
 * Once the map is about to scroll into view: MapLibre is a big download
 * and more to start, so a post shows and scrolls first. Tests draw it
 * straight away.
 */
export function nearView(element: HTMLElement) {
  if (isTesting() || !('IntersectionObserver' in window))
    return Promise.resolve();

  return new Promise<void>((resolve) => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          resolve();
        }
      },
      { rootMargin: '600px' },
    );

    observer.observe(element);
  });
}

/** A group of buttons or switches in a corner of the map */
function control(build: (box: HTMLElement) => void, className = ''): IControl {
  let box: HTMLElement | undefined;

  return {
    onAdd: () => {
      box = document.createElement('div');
      box.className = `maplibregl-ctrl maplibregl-ctrl-group ${className}`;
      build(box);

      return box;
    },
    onRemove: () => box?.remove(),
  };
}

function button(className: string, html = '') {
  const element = document.createElement('button');

  element.type = 'button';
  element.className = className;
  element.innerHTML = html;

  return element;
}

const visibility = (hidden: LayerName[], name: LayerName) =>
  hidden.includes(name) ? 'none' : 'visible';

/**
 * The routes of a post on OpenStreetMap, in its `.route-map`
 * (app/components/route.gts), each in its colour: the tracks and the points of
 * the facts with a latitude and longitude as layers of the map, every
 * photo of the gallery that knows where it was taken as a small round
 * photo (a marker, for its HTML). Tilted (the 3D button, or dragged), it
 * stands on the terrain (app/content/route-map-3d.ts). It shows
 * the `state` it's given, and tells `on` what's done to it: moved,
 * turned, switched, a photo clicked, the button to enlarge it. MapLibre
 * only loads on a page with a route, in the browser, when the map is
 * about to be seen.
 */
export async function routeMap(
  container: HTMLElement,
  {
    tracks: all,
    profile: hasProfile = false,
    points = [],
    photos = [],
    labels,
    inLightbox = false,
    eager = false,
    state = { hidden: [] },
    on = {},
  }: Pins,
): Promise<RouteMap> {
  const tracks = all.filter((track) => track.length > 0);

  if (!tracks.length) return NONE;

  if (!eager) await nearView(container);

  const [maplibregl, { default: workerUrl }] = await waitForPromise(
    Promise.all([
      import('maplibre-gl'),
      // MapLibre looks for its worker next to its own file, which the
      // bundler moves: it's handed the worker's address instead
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ]),
  );

  // Gone from the page while MapLibre loaded
  if (!container.isConnected) return NONE;

  maplibregl.setWorkerUrl(workerUrl);

  const lngLat = ([lat, lng]: [number, number, number?]): [number, number] => [
    lng,
    lat,
  ];
  const located = points.filter(
    (point): point is Point & { latitude: number; longitude: number } =>
      point.latitude !== undefined && point.longitude !== undefined,
  );
  // Where it was taken, or else where on its route it was at that time
  const placed = photos.flatMap(
    ({ photo, caption, position, route, along }, index) => {
      const at = position ?? along;

      return at
        ? [
            {
              photo,
              caption,
              position: lngLat(at),
              along: along ? lngLat(along) : undefined,
              route,
              index,
            },
          ]
        : [];
    },
  );

  // The whole of it: the tracks, the points and the photos; and each
  // route on its own, for the profile's zoom
  const bounds = new maplibregl.LngLatBounds();
  const routeBounds = tracks.map((track) => {
    const each = new maplibregl.LngLatBounds();

    for (const position of track) each.extend(lngLat(position));

    return each;
  });

  for (const track of tracks)
    for (const position of track) bounds.extend(lngLat(position));
  for (const { longitude, latitude } of located)
    bounds.extend([longitude, latitude]);
  for (const { position } of placed) bounds.extend(position);

  const { center, zoom, pitch = 0, bearing = 0, hidden } = state;
  // The map's own element, which moves with it (moveTo)
  const element = document.createElement('div');

  // As high as the map, the profile's height kept for it
  // (--profile-height), higher with room for the photos' pins on it
  element.className = 'route-map-canvas size-full';
  container.append(element);

  let map: MapLibreMap;

  try {
    map = new maplibregl.Map({
      container: element,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: [TILES],
            tileSize: 256,
            maxzoom: 19,
            attribution: ATTRIBUTION,
          },
          terrain: TERRAIN_SOURCE,
          track: {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: tracks.map((track, index) => ({
                type: 'Feature',
                properties: { colour: routeColour(index) },
                geometry: {
                  type: 'LineString',
                  coordinates: track.map(lngLat),
                },
              })),
            },
          },
          points: {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: located.map(
                ({ name, altitude, latitude, longitude }) => ({
                  type: 'Feature',
                  properties: {
                    label:
                      altitude === undefined ? name : `${name}, ${altitude} m`,
                  },
                  geometry: {
                    type: 'Point',
                    coordinates: [longitude, latitude],
                  },
                }),
              ),
            },
          },
        },
        layers: [
          { id: 'osm', type: 'raster', source: 'osm' },
          {
            id: 'track',
            type: 'line',
            source: 'track',
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility: visibility(hidden, 'track'),
            },
            paint: { 'line-color': ['get', 'colour'], 'line-width': 4 },
          },
          {
            id: 'points',
            type: 'circle',
            source: 'points',
            layout: { visibility: visibility(hidden, 'points') },
            paint: {
              'circle-radius': 6,
              'circle-color': '#ffffff',
              'circle-stroke-color': POINT_RIM,
              'circle-stroke-width': 2.5,
            },
          },
        ],
        sky: {
          'sky-color': '#9cc8ec',
          'horizon-color': '#f5f5f4',
          'sky-horizon-blend': 0.6,
        },
        // Tilted from the address, on the terrain
        ...(pitch > 0 ? { terrain: TERRAIN } : {}),
      },
      // Where the address says, or the whole route
      ...(center && zoom !== undefined
        ? { center: lngLat(center), zoom }
        : {
            bounds,
            fitBoundsOptions: { padding: PADDING },
          }),
      pitch,
      bearing,
      maxPitch: 85,
      attributionControl: { compact: true },
      ...(labels && {
        locale: {
          'TerrainControl.Enable': labels.threeD,
          'TerrainControl.Disable': labels.flat,
        },
      }),
    });
  } catch {
    // No WebGL: no map
    element.remove();

    return NONE;
  }

  map.addControl(
    new maplibregl.NavigationControl({ visualizePitch: true }),
    'top-left',
  );

  // A point's name and altitude under the mouse
  const tooltip = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 10,
    className: 'route-tooltip',
  });

  map.on('mouseenter', 'points', (event: MapLayerMouseEvent) => {
    const [feature] = event.features ?? [];
    // A feature of the points' source: a Point, with its label
    const point = feature?.geometry as
      { type: 'Point'; coordinates: [number, number] } | undefined;

    if (!feature || point?.type !== 'Point') return;

    tooltip
      .setLngLat(point.coordinates)
      .setText(String(feature.properties['label']))
      .addTo(map);
  });
  map.on('mouseleave', 'points', () => tooltip.remove());

  // A photo in a bubble on a pin, the pin's tip where it was taken, so the
  // photo doesn't hide the place; smaller on a phone, ringed while it's
  // the one shown. Upright in 3D too, standing on the terrain.
  const size = window.matchMedia('(min-width: 640px)').matches ? 31 : 21;
  const pins = new Map<number, { pin: HTMLElement; marker: Marker }>();

  for (const { photo, caption, position, index } of placed) {
    const pin = photoPin(photo.imageUrlFor(480, 'avif') ?? '', caption);

    pin.style.width = `${size}px`;
    pin.addEventListener('click', (event) => {
      event.stopPropagation();
      on.photo?.(index);
    });
    pins.set(index, {
      pin,
      marker: new maplibregl.Marker({
        element: pin,
        anchor: 'bottom',
      }).setLngLat(position),
    });
  }

  let current = state;

  let enlargeBox: HTMLElement | undefined;

  // Under the zoom and the compass, MapLibre's terrain button: on the
  // terrain the map tilts, off it lies flat again
  if (labels) {
    map.addControl(new maplibregl.TerrainControl(TERRAIN), 'top-left');
    map.on('terrain', () => {
      const on = map.getTerrain() !== null;

      if (on === map.getPitch() > 0) return;

      map.easeTo({ pitch: on ? PITCH : 0, bearing: 0 }, BY_HAND);
    });
  }

  // The walker at the profile's spot
  const walker = walkerPin();

  // Seen even behind a ridge in 3D, where MapLibre would fade it
  const walkerMarker = new maplibregl.Marker({
    element: walker,
    anchor: 'bottom',
    opacityWhenCovered: '1',
  });
  // While it walks, the map follows the walker: a glide to where it is
  // first, then centred on it all the way
  const follow = (at: [number, number]) => {
    const { x, y } = map.project(at);
    const { clientWidth: width, clientHeight: height } = map.getContainer();
    const far = Math.hypot(x - width / 2, y - height / 2) > 40;

    if (map.isMoving()) return;
    if (far) map.easeTo({ center: at, duration: 700 });
    else map.jumpTo({ center: at });
  };

  if (hasProfile) element.classList.add('has-profile');

  // What the map fits a route into: clear of the profile along its bottom
  // and with room for a photo's pin at its top, while they're shown
  function fitPadding() {
    // As high as the room kept for it (--profile-height, app/components/route.gts)
    const profile =
      hasProfile && !current.hidden.includes('profile')
        ? pixels(
            getComputedStyle(element).getPropertyValue('--profile-height'),
          ) + 8
        : 0;
    // The photos' pins stand up from where they were taken
    const pin = pins.size && !current.hidden.includes('photos') ? size + 6 : 0;

    return {
      top: PADDING + pin,
      left: PADDING,
      right: PADDING,
      bottom: PADDING + profile,
    };
  }

  // A drag stops the walk
  map.on('movestart', (event) => {
    if ((event as { originalEvent?: Event }).originalEvent) on.dragged?.();
  });

  // A switch for each of what's on the map, when there's more than the track
  const switches = new Map<LayerName, HTMLInputElement>();
  const names = LAYER_NAMES.filter((name) =>
    name === 'track'
      ? true
      : name === 'profile'
        ? hasProfile
        : (name === 'points' ? located.length : pins.size) > 0,
  );

  if (labels && names.length > 1) {
    map.addControl(
      control((box) => {
        for (const name of names) {
          const label = document.createElement('label');

          label.className = 'flex cursor-pointer items-center gap-1.5';
          const input = document.createElement('input');

          input.type = 'checkbox';
          input.checked = !hidden.includes(name);
          input.addEventListener('change', () => {
            const now = names.filter((n) => !switches.get(n)?.checked);

            apply({ ...current, hidden: now });
            on.switched?.(now);
          });
          label.append(input, ` ${labels[name]}`);
          box.append(label);
          switches.set(name, input);
        }
      }, 'route-layers flex flex-col gap-1 px-2.5 py-2 text-sm text-stone-800'),
      'top-right',
    );
  }

  // Top right, under the switches: enlarge, only out of the lightbox
  if (labels && on.enlarge) {
    map.addControl(
      control((box) => {
        // flex! over MapLibre's own button styles
        const enlarge = button(
          'route-enlarge flex! items-center justify-center text-stone-800 [&_svg]:size-4',
          EXPAND,
        );

        enlargeBox = box;

        enlarge.title = labels.enlarge;
        enlarge.setAttribute('aria-label', labels.enlarge);
        enlarge.addEventListener('click', () => on.enlarge?.());
        box.append(enlarge);
      }),
      'top-right',
    );
  }

  // Once the style is there (its 'load'), layers and terrain can be changed,
  // whatever tiles are still coming in
  let ready = false;

  // Told what to show by the address: tilted on the terrain, flat without
  const terrain = (tilted: boolean) => {
    if (ready && tilted !== (map.getTerrain() !== null))
      map.setTerrain(tilted ? TERRAIN : null);
  };

  const sameView = (next: MapState) => {
    const here = map.getCenter();
    const close = (a: number, b: number, by: number) => Math.abs(a - b) < by;

    return (
      close(here.lat, next.center![0], 2e-5) &&
      close(here.lng, next.center![1], 2e-5) &&
      close(map.getZoom(), next.zoom!, 0.01) &&
      close(map.getPitch(), next.pitch ?? 0, 0.5) &&
      close(map.getBearing(), next.bearing ?? 0, 0.5)
    );
  };

  // What's on it: the layers' visibility once the style is there, the
  // photos' markers, the switches, the ring
  const show = ({ hidden: off, shown }: MapState) => {
    if (ready) {
      for (const name of ['track', 'points'] as const) {
        map.setLayoutProperty(name, 'visibility', visibility(off, name));
      }
    }

    for (const [index, { pin, marker }] of pins) {
      if (off.includes('photos')) marker.remove();
      else marker.addTo(map);

      pin.classList.toggle('is-shown', index === shown);
      pin.style.zIndex = index === shown ? '1' : '';
    }

    element.classList.toggle(
      'has-profile',
      hasProfile && !off.includes('profile'),
    );

    for (const [name, input] of switches) input.checked = !off.includes(name);
  };

  function apply(next: MapState) {
    current = next;

    if (next.center && next.zoom !== undefined) {
      if (!sameView(next)) {
        map.jumpTo({
          center: lngLat(next.center),
          zoom: next.zoom,
          pitch: next.pitch ?? 0,
          bearing: next.bearing ?? 0,
        });
      }
    } else {
      map.jumpTo({ pitch: next.pitch ?? 0, bearing: next.bearing ?? 0 });
      show(next);
      map.fitBounds(bounds, { padding: fitPadding(), animate: false });
    }

    show(next);
    terrain((next.pitch ?? 0) > 0);
  }

  show(current);

  // The whole of it above the profile, now that it's there
  if (!(center && zoom !== undefined))
    map.fitBounds(bounds, { padding: fitPadding(), animate: false });
  map.once('load', () => {
    ready = true;
    show(current);
  });

  // Moved by hand (a drag, the wheel, the keys, the zoom or 3D buttons),
  // not resized or told what to show by the other map or the address
  map.on('moveend', (event) => {
    const { originalEvent, byHand } = event as {
      originalEvent?: Event;
      byHand?: boolean;
    };

    if (!originalEvent && !byHand) return;

    const { lat, lng } = map.getCenter();

    on.moved?.([lat, lng], +map.getZoom().toFixed(2), {
      pitch: Math.round(map.getPitch()),
      bearing: Math.round(map.getBearing()),
    });
  });

  // On the page, the wheel and one finger scroll past it; in its lightbox
  // they move it, and there's no button to enlarge it
  const place = (lightbox: boolean) => {
    if (lightbox) map.cooperativeGestures.disable();
    else map.cooperativeGestures.enable();

    if (enlargeBox) enlargeBox.style.display = lightbox ? 'none' : '';
  };

  place(inLightbox);

  return {
    apply,
    moveTo: (next, lightbox) => {
      if (element.parentElement !== next) next.append(element);

      place(lightbox);
      map.resize();
    },
    walkTo: (at, walking) => {
      if (!at) {
        walkerMarker.remove();

        return;
      }

      walkerMarker.setLngLat(at).addTo(map);

      if (walking) follow(at);
    },
    fitRoute: (route) => {
      map.fitBounds(
        route === undefined ? bounds : routeBounds[route]!,
        {
          padding: fitPadding(),
          pitch: map.getPitch(),
          bearing: map.getBearing(),
        },
        BY_HAND,
      );
    },
    remove: () => {
      map.remove();
    },
  };
}
