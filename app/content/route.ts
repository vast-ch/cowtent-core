import { byFolder } from './by-folder.ts';

export interface PostRoute {
  /** [lat, lon, elevation?] of the track, for the map (lib/route.mjs) */
  track: [number, number, number?][];
  /** The file's URL, to download it */
  gpx: string;
  /** Where the route is on openstreetmap.org */
  map: string;
  /** What it's called, from its file's name (files(), lib/route.mjs) */
  description: string;
}

/**
 * A post's routes on its page in each detail view, the GPX files of the
 * view's map: (lib/views.mjs), an export of its HTML module like the
 * gallery (app/content/gallery.ts)
 */
const MAPS = byFolder(
  import.meta.glob<Record<string, PostRoute[]>>('@content/posts/*/index.md', {
    import: 'maps',
  }),
);

/** Its routes on its page in a view */
export async function mapOf(id: string, view: string): Promise<PostRoute[]> {
  return (await MAPS.get(id)?.())?.[view] ?? [];
}
