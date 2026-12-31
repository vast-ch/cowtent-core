import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';

/**
 * Another list of a folder: what it picked to filter by, its page of
 * posts and a map's `lat`, `lng` and `zoom`, like a folder's first
 * (app/controllers/section.ts). A post: what
 * it shows of its map and photos, in its address
 * (app/services/post-view.ts): `lat`, `lng` and `zoom`, `photo=7` (from 1),
 * `view=photo|map` for the open lightbox, `pitch` and `bearing` tilted (3D), `hide=points,photos,track`;
 * `filter`, what its tables picked (app/content/table-filter.ts).
 */
export default class ItemController extends Controller {
  queryParams = [
    'lat',
    'lng',
    'zoom',
    'pitch',
    'bearing',
    'photo',
    'view',
    'hide',
    'filter',
    'page',
  ];

  @tracked lat: string | null = null;
  @tracked lng: string | null = null;
  @tracked zoom: string | null = null;
  @tracked pitch: string | null = null;
  @tracked bearing: string | null = null;
  @tracked photo: string | null = null;
  @tracked view: string | null = null;
  @tracked hide: string | null = null;
  @tracked filter: string | null = null;
  @tracked page: string | null = null;
}
