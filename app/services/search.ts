import Service from '@ember/service';
import { tracked } from '@glimmer/tracking';

/**
 * Whether the search is open: its buttons in the themes open it
 * (SearchButton), its box is once on every page (SearchDialog)
 */
export default class SearchService extends Service {
  @tracked isOpen = false;

  open = () => {
    this.isOpen = true;
  };

  close = () => {
    this.isOpen = false;
  };
}
