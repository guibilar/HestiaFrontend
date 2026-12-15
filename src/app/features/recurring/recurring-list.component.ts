import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { SubscriptionRepository } from '../../core/api/subscription-repository';
import { SubscriptionDto } from '../../core/models/outputs/subscription-output-dto';
import { SubscriptionInputDto } from '../../core/models/inputs/subscription-input-dto';
import { AuthService } from '../../core/auth/auth.service';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { StatCardComponent } from '../../shared/ui/stat-card/stat-card.component';
import { ModalComponent } from '../../shared/ui/modal/modal.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { keptValueOf } from '../../shared/utils/resource-value';
import { validationDetail } from '../../shared/utils/problem-detail';
import { DataChangesService } from '../../core/data/data-changes.service';
import { CADENCE_LABELS, shortDay } from '../../shared/utils/insights';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { formatCurrency } from '../../shared/utils/format';
import { SubscriptionFormComponent } from './subscription-form.component';

/**
 * Subscriptions, bills and rent: the payments that come again and again, found in the spending (Subscriptions module of
 * Hestia.Api). The new ones to review first; a tracked one counts in the totals, is on the Calendar, and can have a
 * reminder before each charge; an ignored one (rent, a transfer) stays out of the way.
 */
@Component({
  selector: 'app-recurring-list',
  imports: [
    MoneyPipe,
    NgTemplateOutlet,
    RouterLink,
    ErrorStateComponent,
    ModalComponent,
    SkeletonComponent,
    StatCardComponent,
    SubscriptionFormComponent,
  ],
  template: `
    <div class="mb-4">
      <h1 class="h3 mb-1">Subscriptions</h1>
      <p class="text-body-secondary mb-0">
        Payments that come again and again, found in your spending. Track the ones that you pay for
        on purpose.
      </p>
    </div>

    @if (list.error()) {
      <div class="card">
        <div class="card-body">
          <app-error-state
            message="Could not find the recurring payments."
            (retry)="list.reload()"
          />
        </div>
      </div>
    } @else if (value(); as list) {
      <div class="row row-cols-1 row-cols-sm-3 g-3 mb-3">
        <div class="col">
          <app-stat-card
            label="A month"
            icon="calendar"
            [value]="format(list.trackedMonthly)"
            [hint]="trackedHint()"
          />
        </div>
        <div class="col">
          <app-stat-card
            label="A year"
            icon="trending-up"
            [value]="format(list.trackedYearly)"
            hint="At today's prices"
          />
        </div>
        <div class="col">
          <app-stat-card
            label="To review"
            icon="alert-circle"
            [value]="list.newCount === 0 ? 'None' : list.newCount + ''"
            [hint]="
              list.newCount === 0 ? 'Each payment has a decision' : 'Track or ignore each one'
            "
            [tone]="list.newCount === 0 ? 'neutral' : 'warning'"
          />
        </div>
      </div>

      @if (list.items.length === 0) {
        <div class="card mb-3">
          <div class="card-body text-center text-body-secondary py-5">
            <p class="mb-1">No recurring payments found yet.</p>
            <p class="small mb-0">
              They show up once a merchant has charged about the same amount a few times on a
              schedule.
            </p>
          </div>
        </div>
      }

      @for (group of groups(); track group.id) {
        @if (group.items.length > 0) {
          <h2 class="h6 text-body-secondary mt-4 mb-2" [attr.data-testid]="'group-' + group.id">
            {{ group.title }}
          </h2>
          @if (group.hint) {
            <p class="small text-body-secondary">{{ group.hint }}</p>
          }
          <div class="card mb-3">
            <ul class="list-group list-group-flush">
              @for (item of group.items; track item.id) {
                <ng-container
                  [ngTemplateOutlet]="row"
                  [ngTemplateOutletContext]="{ $implicit: item }"
                />
              }
            </ul>
          </div>
        }
      }
    } @else {
      <div class="card">
        <div class="card-body"><app-skeleton [lines]="6" height="2.5rem" /></div>
      </div>
    }

    <ng-template #row let-item>
      <li
        class="list-group-item d-flex flex-wrap align-items-center gap-3 py-3"
        [class.opacity-75]="item.paymentStatus === 'Stopped' || item.decision === 'Ignored'"
      >
        <div class="flex-grow-1 min-w-0">
          <div class="d-flex flex-wrap align-items-center gap-2">
            <a
              class="fw-medium text-body text-decoration-none text-truncate"
              routerLink="/money/transactions"
              [queryParams]="{ description: item.merchant }"
              [title]="'List the ' + item.merchant + ' transactions'"
              >{{ item.name }}</a
            >
            @if (item.paymentStatus === 'Late') {
              <span class="badge rounded-pill text-bg-warning">Late or missed</span>
            }
            @if (item.paymentStatus === 'Stopped') {
              <span class="badge rounded-pill text-bg-secondary">Stopped</span>
            }
            @if (item.priceChange; as change) {
              <span
                class="badge rounded-pill"
                [class.text-bg-danger]="change.to > change.from"
                [class.text-bg-success]="change.to < change.from"
              >
                {{ change.to > change.from ? 'Up' : 'Down' }} from {{ change.from | money }}
              </span>
            }
            @if (item.decision === 'Tracked' && item.remindDaysBefore !== null) {
              <span class="badge rounded-pill text-bg-light border">{{ reminderLabel(item) }}</span>
            }
          </div>
          <div class="small text-body-secondary">
            @if (item.name !== item.merchant) {
              {{ item.merchant }} ·
            }
            @if (item.category; as category) {
              <span class="category-dot" [style.background-color]="category.color"></span
              >{{ category.name }} ·
            }
            {{ cadenceLabel(item) }}
            @if (item.paymentStatus === 'Stopped') {
              · last {{ day(item.lastDate) }}
            } @else {
              · next {{ day(item.nextDate) }}
            }
          </div>
          @if (item.notes) {
            <div class="small text-body-secondary fst-italic text-truncate">{{ item.notes }}</div>
          }
        </div>
        <div class="text-end">
          <div class="fw-semibold">
            {{ item.variableAmount ? '~' : '' }}{{ item.amount | money }}
          </div>
          @if (item.cadence !== 'Monthly') {
            <div class="small text-body-secondary">{{ item.monthlyCost | money }}/month</div>
          }
        </div>
        @if (canWrite()) {
          <div class="d-flex gap-2 actions">
            @switch (item.decision) {
              @case ('New') {
                <button type="button" class="btn btn-sm btn-primary" (click)="editing.set(item)">
                  Track
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  [disabled]="busy() === item.id"
                  (click)="ignore(item)"
                >
                  Ignore
                </button>
              }
              @case ('Tracked') {
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  (click)="editing.set(item)"
                >
                  Edit
                </button>
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  [disabled]="busy() === item.id"
                  (click)="untrack(item)"
                >
                  Stop tracking
                </button>
              }
              @default {
                <button
                  type="button"
                  class="btn btn-sm btn-outline-secondary"
                  [disabled]="busy() === item.id"
                  (click)="untrack(item)"
                >
                  Review again
                </button>
              }
            }
          </div>
        }
      </li>
    </ng-template>

    @if (editing(); as item) {
      <app-modal
        [title]="item.decision === 'Tracked' ? 'Edit ' + item.name : 'Track ' + item.name"
        (closed)="editing.set(null)"
      >
        <app-subscription-form
          [subscription]="item"
          [saving]="busy() === item.id"
          (submitSubscription)="track(item, $event)"
          (cancelled)="editing.set(null)"
        />
      </app-modal>
    }
  `,
  styles: `
    .min-w-0 {
      min-width: 0;
    }
    .category-dot {
      display: inline-block;
      width: 0.5rem;
      height: 0.5rem;
      border-radius: 50%;
      margin-right: 0.375rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecurringListComponent {
  private readonly subscriptions = inject(SubscriptionRepository);
  private readonly toasts = inject(ToastService);

  /** A statement imported from the sidebar loads them again. */
  private readonly dataChanges = inject(DataChangesService);

  /** A read-only user sees the list, without the buttons. */
  readonly canWrite = inject(AuthService).canWrite;

  readonly list = rxResource({
    params: () => this.dataChanges.version(),
    stream: () => this.subscriptions.list(),
  });
  readonly value = keptValueOf(this.list);

  /** The payment in the dialog: to track, or tracked and changed. */
  readonly editing = signal<SubscriptionDto | null>(null);
  /** The id of the payment that is saving. */
  readonly busy = signal<string | null>(null);

  readonly groups = computed(() => {
    const items = this.value()?.items ?? [];
    const coming = items.filter((i) => i.paymentStatus !== 'Stopped');
    return [
      {
        id: 'new',
        title: 'To review',
        hint: 'Track the ones that you pay for on purpose. Ignore rent, transfers and the like.',
        items: coming.filter((i) => i.decision === 'New'),
      },
      {
        id: 'tracked',
        title: 'Tracked',
        hint: '',
        items: coming.filter((i) => i.decision === 'Tracked'),
      },
      {
        id: 'ignored',
        title: 'Ignored',
        hint: '',
        items: coming.filter((i) => i.decision === 'Ignored'),
      },
      {
        id: 'stopped',
        title: 'Stopped',
        hint: 'No charge for more than a period after one was due: cancelled, most likely.',
        items: items.filter((i) => i.paymentStatus === 'Stopped'),
      },
    ];
  });

  readonly trackedHint = computed(() => {
    const count = this.groups()[1].items.length;
    return count === 0
      ? 'Nothing tracked yet'
      : `${count} tracked ${count === 1 ? 'subscription' : 'subscriptions'}`;
  });

  protected readonly day = shortDay;

  cadenceLabel(item: SubscriptionDto): string {
    return CADENCE_LABELS[item.cadence];
  }

  reminderLabel(item: SubscriptionDto): string {
    const days = item.remindDaysBefore!;
    if (days === 0) return 'Reminder on the day';
    return `Reminder ${days} ${days === 1 ? 'day' : 'days'} before`;
  }

  format(amount: number): string {
    return formatCurrency(amount);
  }

  track(item: SubscriptionDto, input: SubscriptionInputDto): void {
    const name = input.name ?? item.merchant;
    this.save(item, this.subscriptions.set(item.id, input), () => {
      this.editing.set(null);
      this.toasts.success(item.decision === 'Tracked' ? `Saved “${name}”` : `Tracking “${name}”`);
    });
  }

  ignore(item: SubscriptionDto): void {
    const input: SubscriptionInputDto = {
      decision: 'Ignored',
      name: null,
      remindDaysBefore: null,
      notes: null,
    };
    this.save(item, this.subscriptions.set(item.id, input), () =>
      this.toasts.successWithAction(`Ignored “${item.name}”`, {
        label: 'Undo',
        run: () => this.untrack(item),
      }),
    );
  }

  /** Removes the decision: the payment is to review again. */
  untrack(item: SubscriptionDto): void {
    this.save(item, this.subscriptions.reset(item.id), () => undefined);
  }

  private save(item: SubscriptionDto, request: Observable<unknown>, done: () => void): void {
    this.busy.set(item.id);
    request.subscribe({
      next: () => {
        this.busy.set(null);
        done();
        this.list.reload();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.toasts.error(validationDetail(error, `Could not save “${item.name}”.`));
        this.list.reload();
      },
    });
  }
}
