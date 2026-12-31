import { waitForPromise } from '@ember/test-waiters';

import site from 'virtual:blog-site';

import { scaleColour } from '../../lib/table-format.mjs';
import { ATTRIBUTION, nearView, TILES } from './route-map.ts';

import type { GeoJSONSource, MapLayerMouseEvent } from 'maplibre-gl';

/** A place of a post on a list's map (as: map, viewDataOf in lib/views.mjs) */
export interface Pin {
  /** The post it opens */
  post: string;
  /** What it says under the mouse: the post's title */
  label: string;
  latitude: number;
  longitude: number;
  /** Where on the table's colour scale it is, 0 to 1 (colour:) */
  scale?: number;
}

/** A map drawn: shows the pins of some posts, or goes away */
export interface PinsOnMap {
  show: (posts: string[]) => void;
  remove: () => void;
}

const NONE: PinsOnMap = { show: () => {}, remove: () => {} };

const PADDING = 32;
const ZOOM_OUT = 0.5;

/**
 * A list's posts' places as pins on the map the posts' own have (its tiles,
 * route-map.ts): the map fits them all, a pin's label shows under the
 * mouse and a click opens its post. Drawn when it comes near the screen;
 * the function it gives back takes it away.
 */
export async function pinsMap(
  container: HTMLElement,
  pins: Pin[],
  {
    view: viewOf,
    open,
    moved,
  }: {
    /** Where the address says it was, else it fits the pins */
    view: () => { center: [number, number]; zoom: number } | undefined;
    open: (post: string) => void;
    /** Moved by the reader: where to and how close */
    moved: (center: [number, number], zoom: number) => void;
  },
): Promise<PinsOnMap> {
  if (!pins.length) return NONE;

  await nearView(container);

  const [maplibregl, { default: workerUrl }] = await waitForPromise(
    Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?url'),
      import('maplibre-gl/dist/maplibre-gl.css'),
    ]),
  );

  if (!container.isConnected) return NONE;

  maplibregl.setWorkerUrl(workerUrl);

  const view = viewOf();

  // A pin's colour the table's at its place on the scale (smart-table.gts),
  // read as the page has it: MapLibre takes no CSS variables
  const probe = document.createElement('span');

  container.append(probe);

  const colourOf = (scale: number | undefined) => {
    if (scale === undefined) return '#ffffff';

    probe.style.color = scaleColour(
      scale,
      site.scaleColours.length > 0 ? site.scaleColours : undefined,
    );

    return getComputedStyle(probe).color;
  };
  const coloured = pins.map((pin) => ({ ...pin, colour: colourOf(pin.scale) }));

  probe.remove();

  // The pins of the posts shown, all of them without
  const featuresOf = (shown: Set<string> | undefined) => ({
    type: 'FeatureCollection' as const,
    features: coloured
      .filter((pin) => !shown || shown.has(pin.post))
      .map(({ post, label, colour, latitude, longitude }) => ({
        type: 'Feature' as const,
        properties: { post, label, colour },
        geometry: {
          type: 'Point' as const,
          coordinates: [longitude, latitude],
        },
      })),
  });

  const bounds = new maplibregl.LngLatBounds();

  for (const pin of pins) bounds.extend([pin.longitude, pin.latitude]);

  let map: InstanceType<typeof maplibregl.Map>;

  try {
    map = new maplibregl.Map({
      container,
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
          pins: { type: 'geojson', data: featuresOf(undefined) },
        },
        layers: [
          { id: 'osm', type: 'raster', source: 'osm' },
          {
            id: 'pins',
            type: 'circle',
            source: 'pins',
            paint: {
              'circle-radius': 7,
              'circle-color': ['get', 'colour'],
              'circle-stroke-color': '#1c1917',
              'circle-stroke-width': 2.5,
            },
          },
        ],
      },
      ...(view
        ? { center: [view.center[1], view.center[0]], zoom: view.zoom }
        : { bounds, fitBoundsOptions: { padding: PADDING, maxZoom: 13 } }),
      attributionControl: { compact: true },
      cooperativeGestures: true,
    });
  } catch {
    // No WebGL: no map
    return NONE;
  }

  // A little further out than all of them just fit, so they've room
  if (!view) map.setZoom(map.getZoom() - ZOOM_OUT);

  // Moved by the reader (not by the code): into the address
  map.on('moveend', (event: { originalEvent?: Event }) => {
    if (!event.originalEvent) return;

    const { lat, lng } = map.getCenter();

    moved([lat, lng], map.getZoom());
  });
  map.addControl(new maplibregl.NavigationControl(), 'top-left');

  const tooltip = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    offset: 10,
    className: 'route-tooltip',
  });

  map.on('mouseenter', 'pins', (event: MapLayerMouseEvent) => {
    const [feature] = event.features ?? [];
    const point = feature?.geometry as
      { type: 'Point'; coordinates: [number, number] } | undefined;

    if (!feature || point?.type !== 'Point') return;

    map.getCanvas().style.cursor = 'pointer';
    tooltip
      .setLngLat(point.coordinates)
      .setText(String(feature.properties['label']))
      .addTo(map);
  });
  map.on('mouseleave', 'pins', () => {
    map.getCanvas().style.cursor = '';
    tooltip.remove();
  });
  map.on('click', 'pins', (event: MapLayerMouseEvent) => {
    const post: unknown = event.features?.[0]?.properties['post'];

    if (typeof post === 'string') open(post);
  });

  return {
    show: (posts) => {
      const shown = () =>
        void map
          .getSource<GeoJSONSource>('pins')
          ?.setData(featuresOf(new Set(posts)));

      if (map.isStyleLoaded()) shown();
      else map.once('load', shown);
    },
    remove: () => map.remove(),
  };
}
