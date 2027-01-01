import { IconName } from '../../shared/ui/icon/icon.component';

/** One area of the app, like Money or Documents. The Modules page, the menu and Today read this list. */
export interface AppModule {
  /** Stable key, also used in tests and test ids. */
  readonly id: string;
  readonly name: string;
  /** One short line for the Modules page. */
  readonly description: string;
  readonly icon: IconName;
  /** Absolute route of the module's home page. */
  readonly route: string;
}

/** All modules, in the order the Modules page shows them. Add a new module here, with its routes. */
export const MODULES: readonly AppModule[] = [
  {
    id: 'money',
    name: 'Money',
    description: 'Spending, budgets, subscriptions and net worth',
    icon: 'banknote',
    route: '/money',
  },
  {
    id: 'documents',
    name: 'Documents',
    description: 'Scans, receipts and the dates they expire',
    icon: 'file-text',
    route: '/documents',
  },
  {
    id: 'tasks',
    name: 'Tasks',
    description: 'To-dos and maintenance that comes back',
    icon: 'list-checks',
    route: '/tasks',
  },
  {
    id: 'home',
    name: 'Home',
    description: 'The home, what is in it, and its upkeep',
    icon: 'house',
    route: '/home',
  },
  {
    id: 'people',
    name: 'People',
    description: 'Birthdays, gifts and lent items',
    icon: 'users',
    route: '/people',
  },
  {
    id: 'inbox',
    name: 'Inbox',
    description: 'Quick notes, to sort later',
    icon: 'note',
    route: '/inbox',
  },
  {
    id: 'calendar',
    name: 'Calendar',
    description: 'Events, birthdays and every date at home',
    icon: 'calendar',
    route: '/calendar',
  },
  {
    id: 'journal',
    name: 'Journal',
    description: 'Notes on the day, and on this day in other years',
    icon: 'book-open',
    route: '/journal',
  },
];

/** The module with this server name ("Money"), or undefined for one that this app does not know. */
export function registryModule(serverName: string): AppModule | undefined {
  const id = serverName.toLowerCase();
  return MODULES.find((module) => module.id === id);
}

/** One entry of the main menu (the sidebar on wide screens, the bottom bar on narrow ones). */
export interface MainMenuItem {
  readonly label: string;
  readonly icon: IconName;
  readonly route: string;
  /** The centre action of the bottom bar. */
  readonly primary?: boolean;
}

/** The main menu, the same on the web and Android (D11). */
export const MAIN_MENU: readonly MainMenuItem[] = [
  { label: 'Today', icon: 'sunrise', route: '/today' },
  { label: 'Timeline', icon: 'history', route: '/timeline' },
  { label: 'Capture', icon: 'plus', route: '/capture', primary: true },
  { label: 'Modules', icon: 'layout-grid', route: '/modules' },
  { label: 'Search', icon: 'search', route: '/search' },
];
