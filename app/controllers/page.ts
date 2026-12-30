import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';

/**
 * What the tables of a page have picked to filter by, in its address
 * (app/content/table-filter.ts), and the page of its lists of posts
 * (?page=2, none on the first)
 */
export default class PageController extends Controller {
  queryParams = ['filter', 'page'];

  @tracked filter: string | null = null;
  @tracked page: string | null = null;
}
