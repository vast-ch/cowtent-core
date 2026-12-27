import Controller from '@ember/controller';
import { tracked } from '@glimmer/tracking';

/**
 * What the tables of a page have picked to filter by, in its address
 * (app/content/table-filter.ts)
 */
export default class PageController extends Controller {
  queryParams = ['filter'];

  @tracked filter: string | null = null;
}
