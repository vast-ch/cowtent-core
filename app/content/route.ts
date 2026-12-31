import { byFolder } from './by-folder.ts';

export interface PostRoute {
  /** [lat, lon, elevation?] of the track, for the map (lib/route.mjs) */
  track: [number, number, number?][];
  /** The file's URL, to download it */
  gpx: string;
  /** What it's called, from its file's name (site/files.yaml, lib/route.mjs) */
  description: string;
}

/**
 * A post's routes on its page, the GPX files of its view's map:
 * (lib/views.mjs), an export of its HTML module like the gallery
 * (app/content/gallery.ts)
 */
const MAPS = byFolder(
  import.meta.glob<PostRoute[]>('@content/posts/*/*/index.md', {
    import: 'routes',
  }),
);

export async function mapOf(id: string): Promise<PostRoute[]> {
  return (await MAPS.get(id)?.()) ?? [];
}
