import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AccountActionsService } from '../../core/auth/account-actions.service';
import { AuthService } from '../../core/auth/auth.service';
import { TaskCountsService } from '../../core/data/task-counts.service';
import { LISTED_MODULES, TIMELINE } from '../../core/modules/module-registry';
import { ThemeService } from '../../core/theme/theme.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';

/**
 * The modules, each with its home page, and the Timeline. On a small screen, which has no sidebar, the account actions
 * are here too. Wide screens have all of this in the sidebar, with no link to this page.
 */
@Component({
  selector: 'app-modules',
  imports: [RouterLink, IconComponent],
  template: `
    <div class="mb-4">
      <h1 class="h3 mb-1">Modules</h1>
      <p class="text-body-secondary mb-0">Each part of the app, in one place</p>
    </div>

    <ul class="row row-cols-1 row-cols-sm-2 row-cols-xl-3 g-3 list-unstyled mb-0">
      @for (module of modules; track module.id) {
        <li class="col">
          <a
            class="card h-100 module-card active-module"
            [routerLink]="module.route"
            [attr.data-module]="module.id"
          >
            <div class="card-body d-flex gap-3 align-items-start">
              <span class="module-icon"><app-icon [name]="module.icon" /></span>
              <div class="min-w-0 flex-grow-1">
                <p class="fw-semibold mb-1">
                  {{ module.name }}
                  @if (module.id === 'tasks' && overdueTasks() > 0) {
                    <span class="badge rounded-pill text-bg-danger ms-1" data-testid="overdue-badge"
                      >{{ overdueTasks() }} overdue</span
                    >
                  }
                </p>
                <p class="small text-body-secondary mb-0">{{ module.description }}</p>
              </div>
              <app-icon name="arrow-right" [size]="16" class="text-body-secondary" />
            </div>
          </a>
        </li>
      }
    </ul>

    <ul class="list-group mt-4">
      <li class="list-group-item p-0">
        <a class="row-action" [routerLink]="timeline.route" data-testid="timeline">
          <app-icon [name]="timeline.icon" class="text-body-secondary" />
          <span>
            <span class="d-block fw-medium">{{ timeline.label }}</span>
            <span class="d-block small text-body-secondary">{{ timeline.description }}</span>
          </span>
        </a>
      </li>
    </ul>

    <section class="d-md-none mt-4" aria-labelledby="account-heading" data-testid="account">
      <h2 id="account-heading" class="h6 mb-2">
        Account
        @if (auth.user(); as user) {
          <span class="fw-normal text-body-secondary">· {{ user.username }}</span>
        }
      </h2>
      <ul class="list-group">
        <li class="list-group-item p-0">
          <button type="button" class="row-action" (click)="theme.toggle()">
            <app-icon
              [name]="theme.theme() === 'dark' ? 'sun' : 'moon'"
              class="text-body-secondary"
            />
            {{ theme.theme() === 'dark' ? 'Light mode' : 'Dark mode' }}
          </button>
        </li>
        @for (action of account.actions(); track action.label) {
          <li class="list-group-item p-0">
            <button
              type="button"
              class="row-action"
              [disabled]="action.disabled"
              (click)="action.run()"
            >
              <app-icon [name]="action.icon" class="text-body-secondary" /> {{ action.label }}
            </button>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    .row-action {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: 100%;
      padding: 0.75rem 1rem;
      border: 0;
      border-radius: inherit;
      background: none;
      color: inherit;
      text-align: left;
      text-decoration: none;
    }

    .row-action:hover {
      background: var(--bs-tertiary-bg);
    }

    .row-action:focus-visible {
      outline: 2px solid var(--bs-primary);
      outline-offset: -2px;
    }

    .module-card {
      color: inherit;
      text-decoration: none;
    }

    .active-module:hover {
      border-color: var(--bs-primary-border-subtle);
    }

    .active-module:focus-visible {
      outline: 2px solid var(--bs-primary);
      outline-offset: 2px;
    }

    .module-icon {
      display: inline-flex;
      padding: 0.625rem;
      border-radius: var(--bs-border-radius-lg);
      background: var(--bs-primary-bg-subtle);
      color: var(--bs-primary-text-emphasis);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModulesComponent {
  readonly modules = LISTED_MODULES;
  readonly timeline = TIMELINE;
  protected readonly auth = inject(AuthService);
  protected readonly account = inject(AccountActionsService);
  protected readonly theme = inject(ThemeService);
  protected readonly overdueTasks = inject(TaskCountsService).overdue;
}
