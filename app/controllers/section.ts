import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';

/**
 * What a folder's list has picked to filter by, in its address
 * (app/content/table-filter.ts), its page of posts (?page=2, none on the
 * first) and, a map's, where it is and how close (`lat`, `lng`, `zoom`,
 * app/components/pins-map.gts)
 */
export default class SectionController extends Controller {
  queryParams = ['filter', 'page', 'lat', 'lng', 'zoom'];

  @tracked filter: string | null = null;
  @tracked page: string | null = null;
  @tracked lat: string | null = null;
  @tracked lng: string | null = null;
  @tracked zoom: string | null = null;
}
