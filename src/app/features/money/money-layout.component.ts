import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { IconComponent, IconName } from '../../shared/ui/icon/icon.component';
import { AuthService } from '../../core/auth/auth.service';
import { StatementImportLauncher } from '../../core/data/statement-import-launcher.service';
import { moneyPath } from './money-paths';

export interface MoneyNavLink {
  path: string;
  label: string;
  icon: IconName;
  exact: boolean;
}

export interface MoneyNavGroup {
  label: string;
  links: MoneyNavLink[];
}

/** The Money sub-menu. The setup pages are behind one tab: you visit them now and then. */
export const MONEY_NAV: readonly MoneyNavGroup[] = [
  {
    label: 'Overview',
    links: [
      { path: moneyPath(), label: 'Dashboard', icon: 'dashboard', exact: true },
      { path: moneyPath('net-worth'), label: 'Net worth', icon: 'trending-up', exact: false },
      { path: moneyPath('investments'), label: 'Investments', icon: 'banknote', exact: false },
      { path: moneyPath('goals'), label: 'Goals', icon: 'check-circle', exact: false },
      { path: moneyPath('review'), label: 'Review', icon: 'calendar', exact: false },
    ],
  },
  {
    label: 'Spending',
    links: [
      {
        path: moneyPath('transactions'),
        label: 'Transactions',
        icon: 'transactions',
        exact: false,
      },
      { path: moneyPath('budgets'), label: 'Budgets', icon: 'budgets', exact: false },
      { path: moneyPath('subscriptions'), label: 'Subscriptions', icon: 'refresh', exact: false },
    ],
  },
];

/** The pages behind "Setup", as a second row of tabs on each of them. */
export const MONEY_SETUP: readonly MoneyNavLink[] = [
  { path: moneyPath('accounts'), label: 'Accounts', icon: 'bank', exact: false },
  { path: moneyPath('categories'), label: 'Categories', icon: 'tag', exact: false },
  { path: moneyPath('tags'), label: 'Tags', icon: 'hash', exact: false },
  { path: moneyPath('rules'), label: 'Rules', icon: 'rules', exact: false },
];

/**
 * The Money module's frame: its pages as a row of tabs above them (it scrolls sideways on a narrow screen), and "Import
 * statements". The app's sidebar is the only menu column.
 */
@Component({
  selector: 'app-money-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, IconComponent],
  template: `
    <div class="money-layout">
      <nav class="money-nav" aria-label="Money">
        <p class="money-title">
          <app-icon name="banknote" [size]="18" />
          <span>Money</span>
        </p>
        @if (canWrite()) {
          <button
            type="button"
            class="btn btn-primary btn-sm import-button"
            (click)="importer.open()"
          >
            <app-icon name="upload" [size]="16" />
            <span>Import statements</span>
          </button>
        }
        <div class="money-groups">
          @for (group of groups; track group.label) {
            <div class="money-group">
              <p class="money-group-label" [id]="'money-nav-' + group.label">{{ group.label }}</p>
              <ul class="money-list" [attr.aria-labelledby]="'money-nav-' + group.label">
                @for (link of group.links; track link.path) {
                  <li>
                    <a
                      class="money-item"
                      [routerLink]="link.path"
                      routerLinkActive="active"
                      [routerLinkActiveOptions]="{ exact: link.exact }"
                      ariaCurrentWhenActive="page"
                      (isActiveChange)="$event && showActiveTab()"
                    >
                      <app-icon [name]="link.icon" [size]="18" />
                      <span>{{ link.label }}</span>
                    </a>
                  </li>
                }
              </ul>
            </div>
          }
          <div class="money-group">
            <!-- Active on each setup page, not only on the one it opens. -->
            <a
              class="money-item"
              [routerLink]="setup[0].path"
              [class.active]="onSetup()"
              [attr.aria-current]="onSetup() ? 'true' : null"
              data-testid="money-setup"
            >
              <app-icon name="sliders" [size]="18" />
              <span>Setup</span>
            </a>
          </div>
        </div>
        @if (onSetup()) {
          <ul class="setup-list" aria-label="Setup">
            @for (link of setup; track link.path) {
              <li>
                <a
                  class="setup-item"
                  [routerLink]="link.path"
                  routerLinkActive="active"
                  ariaCurrentWhenActive="page"
                >
                  <app-icon [name]="link.icon" [size]="16" />
                  <span>{{ link.label }}</span>
                </a>
              </li>
            }
          </ul>
        }
      </nav>
      <div class="money-content">
        <router-outlet />
      </div>
    </div>
  `,
  styleUrl: './money-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MoneyLayoutComponent {
  protected readonly importer = inject(StatementImportLauncher);
  /** A read-only user (T60) cannot import. */
  protected readonly canWrite = inject(AuthService).canWrite;
  readonly groups = MONEY_NAV;
  readonly setup = MONEY_SETUP;
  private readonly router = inject(Router);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    // On a narrow screen the row scrolls sideways: the tab of the open page must be in view. The links say so
    // themselves (isActiveChange); this is for Setup.
    const injector = inject(Injector);
    effect(() => {
      if (!this.onSetup()) return;
      afterNextRender(() => this.showActiveTab(), { injector });
    });
  }

  protected showActiveTab(): void {
    const row = this.host.nativeElement.querySelector('.money-groups');
    const tab = row?.querySelector('.money-item.active');
    if (!row || !tab) return;
    const [outer, inner] = [row.getBoundingClientRect(), tab.getBoundingClientRect()];
    // Only the row moves, not the page (as scrollIntoView can).
    if (inner.left < outer.left || inner.right > outer.right) {
      row.scrollLeft += inner.left - outer.left - (outer.width - inner.width) / 2;
    }
  }

  /** One of the setup pages is open. */
  readonly onSetup = computed(() => {
    const path = this.url().split(/[?#]/)[0];
    return MONEY_SETUP.some((link) => path === link.path);
  });
}
