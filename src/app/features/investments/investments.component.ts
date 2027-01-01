import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { AccountRepository } from '../../core/api/account-repository';
import { GicRepository } from '../../core/api/gic-repository';
import { TaskRepository } from '../../core/api/task-repository';
import { AuthService } from '../../core/auth/auth.service';
import { AccountType } from '../../core/models/enums/account-type';
import { GicKind, GicStatus } from '../../core/models/enums/gic';
import { MONEY_GIC_LINK } from '../../core/models/outputs/document-output-dto';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GicInputDto } from '../../core/models/inputs/gic-input-dto';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { GIC_LINK, TaskSummaryDto } from '../../core/models/outputs/task-output-dto';
import { ThemeService } from '../../core/theme/theme.service';
import { chartTheme } from '../../shared/charts/chart-theme';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ConfirmDialogComponent } from '../../shared/ui/confirm-dialog/confirm-dialog.component';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../shared/ui/modal/modal.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { StatCardComponent } from '../../shared/ui/stat-card/stat-card.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { PLAN_LABELS, holdsSavings } from '../../shared/utils/account-labels';
import { isoDay } from '../../shared/utils/date-presets';
import { formatCurrency, formatDay } from '../../shared/utils/format';
import {
  GIC_INTEREST_LABELS,
  formatRate,
  formatTimeLeft,
  kindLabel,
} from '../../shared/utils/gic-labels';
import { conflictDetail, validationDetail } from '../../shared/utils/problem-detail';
import { keptValueOf } from '../../shared/utils/resource-value';
import { TransactionDocumentsComponent } from '../documents/transaction-documents/transaction-documents.component';
import { gicLadderChart, gicYearsChart } from './gic-charts';
import { GicFormComponent } from './gic-form.component';
import { GicInsuranceComponent } from './gic-insurance.component';
import { GicPaymentsComponent } from './gic-payments.component';
import { GicReturnsComponent } from './gic-returns.component';
import { GicTaxComponent } from './gic-tax.component';
import { LadderPlannerComponent } from './ladder-planner.component';

/** A report on the GICs, closed until you open it. */
export type GicReport = 'years' | 'payments' | 'tax' | 'returns';

/** From how many days before its maturity a GIC can be renewed. */
export const RENEW_DAYS = 90;

/** How many days before the maturity a reminder is due. */
export const REMINDER_DAYS = 7;

/** "2026-10-15" plus some days. */
function addDays(day: string, days: number): string {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** The days a GIC can be cashed on: after its start, before its maturity, and not after today. Null when none. */
export function cashOutDays(gic: GicOutputDto, today: string): { min: string; max: string } | null {
  const min = addDays(gic.startDate, 1);
  const lastDay = addDays(gic.maturityDate, -1);
  const max = today < lastDay ? today : lastDay;
  return min <= max ? { min, max } : null;
}

/** The day of a reminder: a week before the maturity, or today when that day is over. Both are "2026-10-15". */
export function reminderDay(maturity: string, today: string): string {
  const [year, month, date] = maturity.split('-').map(Number);
  const day = new Date(Date.UTC(year, month - 1, date - REMINDER_DAYS)).toISOString().slice(0, 10);
  return day < today ? today : day;
}

Chart.register(CategoryScale, LinearScale, BarElement, BarController, Tooltip);

/**
 * The GICs: what they are worth today and at maturity, the ladder that they make (one bar per GIC, and what comes
 * back in each year), and each GIC with its terms. A ladder can be tried before buying.
 */
@Component({
  selector: 'app-investments',
  imports: [
    MoneyPipe,
    RouterLink,
    BaseChartDirective,
    ConfirmDialogComponent,
    ErrorStateComponent,
    GicFormComponent,
    GicInsuranceComponent,
    GicPaymentsComponent,
    GicReturnsComponent,
    GicTaxComponent,
    IconComponent,
    LadderPlannerComponent,
    ModalComponent,
    SkeletonComponent,
    StatCardComponent,
    TransactionDocumentsComponent,
  ],
  styleUrl: './investments.component.scss',
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h1 class="h3 mb-1">Investments</h1>
        <p class="text-body-secondary mb-0">
          Your GICs: what they are worth, and when each one comes back
        </p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline-secondary" (click)="planning.set(true)">
          Plan a ladder
        </button>
        @if (canWrite()) {
          <button
            type="button"
            class="btn btn-primary d-inline-flex align-items-center gap-2"
            (click)="editing.set(null)"
          >
            <app-icon name="plus" [size]="16" /> New GIC
          </button>
        }
      </div>
    </div>

    @if (ladder.error() || gics.error()) {
      <div class="card">
        <div class="card-body">
          <app-error-state message="Could not load your GICs." (retry)="reload()" />
        </div>
      </div>
    } @else if (ready(); as report) {
      @if ((all() ?? []).length === 0) {
        <div class="card">
          <div class="card-body text-center text-body-secondary py-5">
            <p class="mb-1">No GICs yet.</p>
            <p class="small mb-3">
              Add each GIC with its rate and its dates. The page then shows its value on each day,
              and the ladder that your GICs make. To compare rates first, plan a ladder.
            </p>
            <div class="d-flex justify-content-center gap-2">
              <button
                type="button"
                class="btn btn-outline-secondary btn-sm"
                (click)="planning.set(true)"
              >
                Plan a ladder
              </button>
              @if (canWrite()) {
                <button type="button" class="btn btn-primary btn-sm" (click)="editing.set(null)">
                  New GIC
                </button>
              }
            </div>
          </div>
        </div>
      } @else {
        @if (insurance(); as insurance) {
          <app-gic-insurance [report]="insurance" />
        }
        @if (report.count > 0) {
          <div class="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3 mb-3">
            <div class="col">
              <app-stat-card
                compact
                label="Worth today"
                icon="banknote"
                [value]="format(report.totalValue)"
                [hint]="format(report.totalPrincipal) + ' invested'"
              />
            </div>
            <div class="col">
              <app-stat-card
                compact
                label="At maturity"
                icon="trending-up"
                [value]="format(report.totalMaturityValue)"
                [hint]="format(report.totalInterest) + ' of interest in total'"
                tone="good"
              />
            </div>
            <div class="col">
              <app-stat-card
                compact
                label="Average rate"
                icon="hash"
                [value]="rate(report.averageRate ?? 0)"
                [hint]="timeLeft(report.averageDaysToMaturity ?? 0) + ' to maturity on average'"
              />
            </div>
            <div class="col">
              @if (report.nextMaturity; as next) {
                <app-stat-card
                  compact
                  label="Next maturity"
                  icon="calendar"
                  [value]="day(next.maturityDate)"
                  [hint]="next.issuer + ' · ' + format(next.maturityValue)"
                />
              }
            </div>
          </div>

          <div class="card mb-3">
            <div class="card-body">
              <h2 class="h6 mb-3">The ladder</h2>
              <div style="position: relative; width: 100%" [style.height.rem]="ladderHeight()">
                <canvas
                  baseChart
                  [data]="ladderChart().data"
                  [options]="ladderChart().options"
                  type="bar"
                >
                </canvas>
              </div>
            </div>
          </div>
        }

        <div class="card">
          <ul class="gic-list" aria-label="GICs" [class.is-reloading]="gics.isLoading()">
            @for (gic of all(); track gic.id) {
              <li
                class="gic-row d-flex align-items-center gap-2 gap-sm-3"
                [id]="'gic-' + gic.id"
                [class.is-matured]="gic.status === Status.Matured"
                [class.is-highlighted]="gic.id === highlighted()"
                [attr.aria-current]="gic.id === highlighted() ? 'true' : null"
              >
                <div class="gic-main flex-grow-1 min-w-0">
                  <div class="fw-medium text-truncate">
                    {{ gic.issuer }} · {{ rate(gic.rate) }}
                    @if (gic.kind && gic.kind !== Kind.Gic) {
                      <span
                        class="badge rounded-pill bg-info-subtle text-info-emphasis me-1"
                        data-testid="gic-kind"
                        >{{ kindBadge(gic) }}</span
                      >
                    }
                    @if (gic.plan !== Plan.None) {
                      <span class="badge rounded-pill bg-primary-subtle text-primary-emphasis">{{
                        planLabels[gic.plan]
                      }}</span>
                    }
                    @if (gic.renewedFromId) {
                      <span
                        class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis ms-1"
                        >Renewal</span
                      >
                    }
                    @if (gic.status !== Status.Active) {
                      <span
                        class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis ms-1"
                        >{{
                          gic.cashedOn
                            ? 'Cashed early'
                            : gic.status === Status.Matured
                              ? 'Matured'
                              : 'Not started'
                        }}</span
                      >
                    }
                  </div>
                  <div class="small text-body-secondary">{{ describe(gic) }}</div>
                  @if (gic.note) {
                    <div class="gic-note small text-body-secondary" [title]="gic.note">
                      {{ gic.note }}
                    </div>
                  }
                  @let reminder = reminderOf(gic);
                  @if (renewalOf(gic); as renewal) {
                    <div class="small text-body-secondary" data-testid="renewed-to">
                      Renewed: {{ renewal.issuer }} at {{ rate(renewal.rate) }} from
                      {{ day(renewal.startDate) }}
                    </div>
                  }
                  <!-- With a renewal the decision is made: only a reminder that is still open shows. -->
                  <div class="gic-actions small d-flex flex-wrap align-items-center">
                    @if (canRenew(gic)) {
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0"
                        [attr.aria-label]="'Renew the GIC of ' + gic.issuer"
                        (click)="renewing.set(gic)"
                      >
                        Renew
                      </button>
                    }
                    @if (canCashOut(gic)) {
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0"
                        [attr.aria-label]="'Cash out the GIC of ' + gic.issuer"
                        (click)="startCashOut(gic)"
                      >
                        Cash out
                      </button>
                    }
                    @if (canUndoCashOut(gic)) {
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0"
                        [attr.aria-label]="'Undo the cash out of the GIC of ' + gic.issuer"
                        [disabled]="cashing()"
                        (click)="undoCashOut(gic)"
                      >
                        Undo cash out
                      </button>
                    }
                    @if (reminder) {
                      <a
                        class="d-inline-flex align-items-center gap-1"
                        [routerLink]="['/tasks', reminder.id]"
                        [attr.aria-label]="reminderLabel(reminder, gic)"
                      >
                        <app-icon name="bell" [size]="14" /> {{ reminderText(reminder) }}
                      </a>
                    } @else if (canRemind(gic)) {
                      <button
                        type="button"
                        class="btn btn-link btn-sm p-0"
                        [attr.aria-label]="'Remind me about the GIC of ' + gic.issuer"
                        [disabled]="reminding() === gic.id"
                        (click)="remind(gic)"
                      >
                        Remind me
                      </button>
                    }
                    <button
                      type="button"
                      class="btn btn-link btn-sm p-0"
                      [attr.aria-label]="'Documents of the GIC of ' + gic.issuer"
                      (click)="documentsOf.set(gic)"
                    >
                      Documents
                    </button>
                  </div>
                  @if (gic.status === Status.Active) {
                    <div
                      class="progress gic-progress mt-1"
                      role="progressbar"
                      [attr.aria-valuenow]="elapsed(gic)"
                      aria-valuemin="0"
                      aria-valuemax="100"
                      [attr.aria-label]="'Part of the term of ' + gic.issuer + ' that is over'"
                    >
                      <div class="progress-bar" [style.width.%]="elapsed(gic)"></div>
                    </div>
                  }
                </div>
                <div class="gic-amounts text-end flex-shrink-0">
                  <div class="fw-semibold">{{ gic.value | money }}</div>
                  <div class="small text-body-secondary">{{ outcome(gic) }}</div>
                </div>
                @if (canWrite()) {
                  <span class="d-inline-flex">
                    <button
                      type="button"
                      class="btn btn-icon"
                      [attr.aria-label]="'Edit the GIC of ' + gic.issuer"
                      (click)="editing.set(gic)"
                    >
                      <app-icon name="pencil" [size]="16" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-icon"
                      [attr.aria-label]="'Delete the GIC of ' + gic.issuer"
                      (click)="deleting.set(gic)"
                    >
                      <app-icon name="trash" [size]="16" />
                    </button>
                  </span>
                }
              </li>
            }
          </ul>
        </div>

        @if (reports().length > 0) {
          <section class="mt-4" aria-labelledby="reports-heading">
            <h2 id="reports-heading" class="h6 mb-2">Reports</h2>
            <div class="d-flex flex-wrap gap-2 mb-3">
              @for (choice of reports(); track choice.id) {
                <button
                  type="button"
                  class="btn btn-sm rounded-pill"
                  [class.btn-primary]="openReport() === choice.id"
                  [class.btn-outline-secondary]="openReport() !== choice.id"
                  [attr.aria-expanded]="openReport() === choice.id"
                  [attr.data-report]="choice.id"
                  (click)="openReport.set(openReport() === choice.id ? null : choice.id)"
                >
                  {{ choice.label }}
                </button>
              }
            </div>
            @switch (openReport()) {
              @case ('years') {
                <div class="card mb-3">
                  <div class="card-body">
                    <h2 class="h6 mb-3">What comes back each year</h2>
                    <div style="position: relative; width: 100%; height: 13rem">
                      <canvas
                        baseChart
                        [data]="yearsChart().data"
                        [options]="yearsChart().options"
                        type="bar"
                      >
                      </canvas>
                    </div>
                    @if (gapYears().length > 0) {
                      <p class="small text-body-secondary mt-2 mb-0">
                        Nothing matures in {{ gapYears().join(', ') }}.
                      </p>
                    }
                    <!-- The chart's numbers, for screen readers (on a wrapper: see the net worth page). -->
                    <div class="visually-hidden">
                      <table>
                        <caption>
                          What matures in each year
                        </caption>
                        <tr>
                          <th scope="col">Year</th>
                          <th scope="col">GICs</th>
                          <th scope="col">Principal</th>
                          <th scope="col">At maturity</th>
                        </tr>
                        @for (year of report.years; track year.year) {
                          <tr>
                            <th scope="row">{{ year.year }}</th>
                            <td>{{ year.count }}</td>
                            <td>{{ year.principal | money }}</td>
                            <td>{{ year.maturityValue | money }}</td>
                          </tr>
                        }
                      </table>
                    </div>
                  </div>
                </div>
              }
              @case ('payments') {
                <app-gic-payments [events]="events() ?? []" />
              }
              @case ('tax') {
                @if (taxYears(); as years) {
                  <app-gic-tax
                    [firstYear]="years.first"
                    [lastYear]="years.last"
                    [version]="version()"
                  />
                }
              }
              @case ('returns') {
                <app-gic-returns [version]="version()" [canWrite]="canWrite()" />
              }
            }
          </section>
        }
        <p class="small text-body-secondary mt-2 mb-0">
          The values follow the rate and the dates of each GIC. An issuer can count days in another
          way, so a value can differ from its statement by some cents. A GIC counts in
          <a routerLink="/money/net-worth">Net worth</a> from its start to the day before its
          maturity. Renew it on its maturity date, and the net worth keeps the money.
        </p>
      }
    } @else {
      <app-skeleton [lines]="6" height="2rem" />
    }

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit GIC' : 'New GIC'" (closed)="editing.set(undefined)">
        @if (accounts.hasValue()) {
          <app-gic-form
            [gic]="editing() ?? null"
            [accounts]="holdingAccounts()"
            [cashAccounts]="cashAccounts()"
            [saving]="saving()"
            (submitGic)="onFormSubmit($event)"
            (cancelled)="editing.set(undefined)"
          />
        } @else if (accounts.error()) {
          <app-error-state message="Could not load the accounts." (retry)="accounts.reload()" />
        } @else {
          <app-skeleton [lines]="4" height="2rem" />
        }
      </app-modal>
    }

    @if (renewing(); as old) {
      <app-modal [title]="'Renew the GIC of ' + old.issuer" (closed)="renewing.set(null)">
        @if (accounts.hasValue()) {
          <app-gic-form
            [renews]="old"
            [accounts]="holdingAccounts()"
            [cashAccounts]="cashAccounts()"
            [saving]="saving()"
            (submitGic)="onRenewSubmit($event)"
            (cancelled)="renewing.set(null)"
          />
        } @else if (accounts.error()) {
          <app-error-state message="Could not load the accounts." (retry)="accounts.reload()" />
        } @else {
          <app-skeleton [lines]="4" height="2rem" />
        }
      </app-modal>
    }

    @if (cashingOut(); as gic) {
      <app-modal
        [title]="'Cash out the ' + kind(gic) + ' of ' + gic.issuer"
        (closed)="cashingOut.set(null)"
      >
        @let days = cashOutRange(gic);
        <form (submit)="$event.preventDefault(); confirmCashOut(gic)" novalidate>
          <div class="mb-3">
            <label for="cash-out-date" class="form-label">Cashed on *</label>
            <input
              type="date"
              id="cash-out-date"
              class="form-control"
              aria-describedby="cash-out-hint"
              [min]="days?.min ?? ''"
              [max]="days?.max ?? ''"
              [value]="cashOutDay()"
              [class.is-invalid]="cashOutError()"
              (input)="cashOutDay.set($any($event.target).value)"
            />
            @if (cashOutError(); as error) {
              <div class="invalid-feedback">{{ error }}</div>
            }
            <div id="cash-out-hint" class="form-text">
              The term then ends on that day. Money counts the interest at
              {{ rate(gic.rate) }} up to it. If the issuer paid less, edit the rate.
            </div>
          </div>
          <div
            class="d-flex flex-column-reverse flex-sm-row justify-content-end gap-2 border-top pt-3"
          >
            <button type="button" class="btn btn-secondary" (click)="cashingOut.set(null)">
              Cancel
            </button>
            <button type="submit" class="btn btn-primary" [disabled]="cashing()">
              {{ cashing() ? 'Saving…' : 'Cash out' }}
            </button>
          </div>
        </form>
      </app-modal>
    }

    @if (documentsOf(); as gic) {
      <app-modal
        [title]="'Documents of the ' + kind(gic) + ' of ' + gic.issuer"
        (closed)="documentsOf.set(null)"
      >
        <app-transaction-documents [targetId]="gic.id" [linkKind]="gicLink" />
      </app-modal>
    }

    @if (planning()) {
      <app-modal title="Plan a ladder" (closed)="planning.set(false)">
        <app-ladder-planner />
      </app-modal>
    }

    @if (deleting(); as gic) {
      <app-confirm-dialog
        [title]="'Delete the GIC of ' + gic.issuer + '?'"
        [message]="deleteMessage(gic)"
        confirmLabel="Delete"
        [danger]="true"
        (confirmed)="confirmDelete()"
        (cancelled)="deleting.set(null)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvestmentsComponent {
  /** A read-only user sees the page without add, edit, and delete. The ladder planner stores nothing: it stays. */
  protected readonly canWrite = inject(AuthService).canWrite;
  private readonly gicRepository = inject(GicRepository);
  private readonly accountRepository = inject(AccountRepository);
  private readonly taskRepository = inject(TaskRepository);
  private readonly theme = inject(ThemeService);
  private readonly toasts = inject(ToastService);
  private readonly injector = inject(Injector);

  /** The GIC of `?gic=<id>` (from the search, the timeline, or a document): marked, and scrolled to once. */
  readonly highlighted = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get('gic'))),
    { initialValue: null },
  );
  private scrolledTo: string | null = null;

  readonly ladder = rxResource({ stream: () => this.gicRepository.getLadder() });
  readonly gics = rxResource({ stream: () => this.gicRepository.getAll() });
  readonly accounts = rxResource({ stream: () => this.accountRepository.getAll() });
  /** What the issuers pay in the next twelve months. When it does not load, its card does not show. */
  private readonly coming = rxResource({ stream: () => this.gicRepository.getComingEvents() });
  readonly events = keptValueOf(this.coming);
  /** The GICs against the CDIC limit. When it does not load, no warning shows. */
  private readonly insuranceResource = rxResource({
    stream: () => this.gicRepository.getInsurance(),
  });
  readonly insurance = keptValueOf(this.insuranceResource);
  /** The report that is open below the GICs: none at first, and one at a time. */
  readonly openReport = signal<GicReport | null>(null);
  /** The reports that have something to show. */
  readonly reports = computed(() => {
    const choices: { id: GicReport; label: string }[] = [];
    if ((this.ready()?.years.length ?? 0) > 1) {
      choices.push({ id: 'years', label: 'What comes back each year' });
    }
    if ((this.events()?.length ?? 0) > 0) {
      choices.push({ id: 'payments', label: 'Coming payments' });
    }
    if (this.taxYears()) choices.push({ id: 'tax', label: 'Interest for your tax return' });
    choices.push({ id: 'returns', label: 'Return after inflation' });
    return choices;
  });
  /** The years from the first start to the last maturity: the years that can have interest. */
  readonly taxYears = computed(() => {
    const gics = this.loaded();
    if (!gics || gics.length === 0) return undefined;
    const year = (day: string) => Number(day.slice(0, 4));
    return {
      first: Math.min(...gics.map((gic) => year(gic.startDate))),
      last: Math.max(...gics.map((gic) => year(gic.maturityDate))),
    };
  });
  /** The open tasks about GICs. When they do not load, the page shows no reminders and does not offer one. */
  private readonly tasks = rxResource({
    stream: () => this.taskRepository.listOpenWithLink(GIC_LINK),
  });
  private readonly openTasks = keptValueOf(this.tasks);
  /** The first reminder (by due date) of each GIC, by GIC id. Undefined while the tasks are not there. */
  private readonly reminders = computed(() => {
    const tasks = this.openTasks();
    if (!tasks) return undefined;
    const byGic = new Map<string, TaskSummaryDto>();
    for (const task of tasks) {
      for (const link of task.links) {
        if (link.kind === GIC_LINK && !byGic.has(link.targetId)) byGic.set(link.targetId, task);
      }
    }
    return byGic;
  });
  readonly report = keptValueOf(this.ladder);
  private readonly loaded = keptValueOf(this.gics);
  /**
   * The GICs that still run first, the next maturity at the top (the order of the API). The matured ones come last,
   * the latest first: after some years they would otherwise fill the top of the list.
   */
  readonly all = computed(() => {
    const gics = this.loaded();
    if (!gics) return undefined;
    const matured = gics.filter((gic) => gic.status === GicStatus.Matured).reverse();
    return [...gics.filter((gic) => gic.status !== GicStatus.Matured), ...matured];
  });
  /** The report, when the list is there too: a list that is still on its way is not "no GICs". */
  readonly ready = computed(() => (this.all() ? this.report() : undefined));
  /** A GIC is held in a savings or investment account. */
  readonly holdingAccounts = computed(() =>
    (this.accounts.value() ?? []).filter((account) => holdsSavings(account.type)),
  );
  /** Where the money of a GIC can come from and go back to. */
  readonly cashAccounts = computed(() =>
    (this.accounts.value() ?? []).filter(
      (account) => account.type === AccountType.Chequing || account.type === AccountType.Savings,
    ),
  );

  /** undefined: dialog closed; null: adding; a GIC: editing it. */
  readonly editing = signal<GicOutputDto | null | undefined>(undefined);
  /** The GIC whose renewal is in the dialog. */
  readonly renewing = signal<GicOutputDto | null>(null);
  /** The id of the GIC whose reminder is on its way to the server. */
  readonly reminding = signal<string | null>(null);
  readonly deleting = signal<GicOutputDto | null>(null);
  readonly planning = signal(false);
  readonly saving = signal(false);
  /** The GIC whose cash out is in the dialog, and the day in it. */
  readonly cashingOut = signal<GicOutputDto | null>(null);
  readonly cashOutDay = signal('');
  readonly cashing = signal(false);
  /** The GIC whose documents are in the dialog. */
  readonly documentsOf = signal<GicOutputDto | null>(null);
  protected readonly gicLink = MONEY_GIC_LINK;

  constructor() {
    // The list shows once the report is there too (ready). Content that loads later above it does not move it out
    // of view: the browser keeps the scroll anchored to it.
    effect(() => {
      const id = this.highlighted();
      const list = this.all();
      if (!this.ready() || !id || id === this.scrolledTo || !list?.some((gic) => gic.id === id)) {
        return;
      }
      afterNextRender(
        () => {
          const row = document.getElementById(`gic-${id}`);
          if (!row) return;
          this.scrolledTo = id;
          // Instant: a smooth scroll (Bootstrap) aims at where the row was when the cards above were still loading.
          row.scrollIntoView?.({ block: 'center', behavior: 'instant' });
        },
        { injector: this.injector },
      );
    });
  }

  readonly ladderChart = computed(() => {
    const report = this.report()!;
    return gicLadderChart(report.rungs, report.asOf, chartTheme(this.theme.theme()));
  });
  readonly yearsChart = computed(() =>
    gicYearsChart(this.report()?.years ?? [], chartTheme(this.theme.theme())),
  );
  /** Room for each bar of the ladder, and for the axis. */
  readonly ladderHeight = computed(() => 3 + (this.report()?.rungs.length ?? 0) * 2.25);
  /** The years inside the ladder in which nothing matures. */
  readonly gapYears = computed(() =>
    (this.report()?.years ?? []).filter((year) => year.count === 0).map((year) => year.year),
  );

  protected readonly Status = GicStatus;
  protected readonly Kind = GicKind;
  protected readonly Plan = RegisteredPlan;
  protected readonly planLabels = PLAN_LABELS;

  /** Counts the reloads, so the tax card loads again too. */
  readonly version = signal(0);

  reload(): void {
    this.version.update((v) => v + 1);
    this.ladder.reload();
    this.gics.reload();
    this.coming.reload();
    this.tasks.reload();
    this.insuranceResource.reload();
  }

  /** The GIC that renews this one, when the list has it. */
  renewalOf(gic: GicOutputDto): GicOutputDto | undefined {
    return gic.renewedToId
      ? this.loaded()?.find((other) => other.id === gic.renewedToId)
      : undefined;
  }

  reminderOf(gic: GicOutputDto): TaskSummaryDto | undefined {
    return this.reminders()?.get(gic.id);
  }

  /**
   * A renewal is for a GIC whose money comes back soon (in RENEW_DAYS days or fewer) or is back, and that has none.
   * Years before the maturity the new rate is not known.
   */
  canRenew(gic: GicOutputDto): boolean {
    if (!this.canWrite() || gic.renewedToId) return false;
    return (
      gic.status === GicStatus.Matured ||
      (gic.status === GicStatus.Active && gic.daysToMaturity <= RENEW_DAYS)
    );
  }

  /** A cashable GIC that runs, without a renewal, can be cashed: from the day after its start. */
  canCashOut(gic: GicOutputDto): boolean {
    return (
      this.canWrite() &&
      gic.cashable &&
      !gic.cashedOn &&
      !gic.renewedToId &&
      gic.status === GicStatus.Active &&
      cashOutDays(gic, isoDay(new Date())) !== null
    );
  }

  canUndoCashOut(gic: GicOutputDto): boolean {
    return this.canWrite() && !!gic.cashedOn;
  }

  /** "GIC", "Term deposit", or "Bond", in a sentence: "GIC", "term deposit", "bond". */
  kind(gic: GicOutputDto): string {
    const label = kindLabel(gic.kind);
    return label === 'GIC' ? label : label.toLowerCase();
  }

  /** "Term deposit" or "Bond": the badge of a product that is not a GIC. */
  kindBadge(gic: GicOutputDto): string {
    return kindLabel(gic.kind);
  }

  cashOutRange(gic: GicOutputDto): { min: string; max: string } | null {
    return cashOutDays(gic, isoDay(new Date()));
  }

  /** What is wrong with the day in the cash-out dialog, or null. */
  readonly cashOutError = computed(() => {
    const gic = this.cashingOut();
    const day = this.cashOutDay();
    const days = gic ? this.cashOutRange(gic) : null;
    if (!gic || !days) return null;
    if (!day) return 'Enter the day it was cashed.';
    if (day < days.min) return `The day must be after the start (${formatDay(gic.startDate)}).`;
    if (day > days.max)
      return days.max < isoDay(new Date())
        ? `The day must be before the maturity (${formatDay(gic.maturityDate)}).`
        : 'The day must not be after today.';
    return null;
  });

  startCashOut(gic: GicOutputDto): void {
    this.cashOutDay.set(this.cashOutRange(gic)?.max ?? '');
    this.cashingOut.set(gic);
  }

  confirmCashOut(gic: GicOutputDto): void {
    if (this.cashing() || this.cashOutError()) return;
    this.cashing.set(true);
    this.gicRepository.cashOut(gic.id, { date: this.cashOutDay() }).subscribe({
      next: (cashed) => {
        this.cashing.set(false);
        this.cashingOut.set(null);
        this.reload();
        this.toasts.success(
          `Cashed out the ${this.kind(cashed)} of ${cashed.issuer} on ${formatDay(cashed.cashedOn ?? this.cashOutDay())}`,
        );
      },
      error: (error: unknown) => {
        this.cashing.set(false);
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 409)) {
          // Deleted, cashed, or renewed in another tab: the list shows what is true now.
          this.cashingOut.set(null);
          this.reload();
          this.toasts.error(
            error.status === 404
              ? `The GIC of ${gic.issuer} does not exist any more.`
              : conflictDetail(error, `Could not cash out the GIC of ${gic.issuer}.`),
          );
          return;
        }
        this.toasts.error(validationDetail(error, 'Could not cash out the GIC.'));
      },
    });
  }

  undoCashOut(gic: GicOutputDto): void {
    if (this.cashing()) return;
    this.cashing.set(true);
    this.gicRepository.undoCashOut(gic.id).subscribe({
      next: (undone) => {
        this.cashing.set(false);
        this.reload();
        this.toasts.success(
          `The ${this.kind(undone)} of ${undone.issuer} runs to ${formatDay(undone.maturityDate)} again`,
        );
      },
      error: (error: unknown) => {
        this.cashing.set(false);
        this.reload();
        this.toasts.error(conflictDetail(error, 'Could not undo the cash out.'));
      },
    });
  }

  /** A reminder is for a GIC that runs and has no renewal: a matured one needs the decision now. */
  canRemind(gic: GicOutputDto): boolean {
    return (
      this.canWrite() &&
      !gic.renewedToId &&
      gic.status === GicStatus.Active &&
      this.reminders() !== undefined
    );
  }

  /** "Reminder on Dec 25, 2028", or "Reminder" for a task without a due date. */
  reminderText(task: TaskSummaryDto): string {
    return task.dueOn ? `Reminder ${this.due(task)}` : 'Reminder';
  }

  /** The visible text first, so that voice control finds the link by it. */
  reminderLabel(task: TaskSummaryDto, gic: GicOutputDto): string {
    return `${this.reminderText(task)} for the GIC of ${gic.issuer}`;
  }

  /** "on Dec 25, 2028", or nothing for a task without a due date. */
  due(task: TaskSummaryDto): string {
    return task.dueOn ? `on ${formatDay(task.dueOn)}` : '';
  }

  /** Adds a task a week before the maturity (today, when that day is over), linked to the GIC. */
  remind(gic: GicOutputDto): void {
    if (this.reminding()) return;
    const dueOn = reminderDay(gic.maturityDate, isoDay(new Date()));
    this.reminding.set(gic.id);
    this.taskRepository
      .create({
        title: `Renew or cash out the ${gic.issuer} ${this.kind(gic)}`,
        notes: `It matures on ${formatDay(gic.maturityDate)} in ${gic.accountName}. Compare rates, then renew it or take the money.`,
        dueOn,
        tags: [],
        repeat: null,
        links: [{ kind: GIC_LINK, targetId: gic.id }],
      })
      .subscribe({
        next: () => {
          this.reminding.set(null);
          this.tasks.reload();
          this.toasts.success(`Added a reminder for ${formatDay(dueOn)} to Tasks`);
        },
        error: (error: unknown) => {
          this.reminding.set(null);
          this.reload();
          this.toasts.error(validationDetail(error, 'Could not add the reminder.'));
        },
      });
  }

  onRenewSubmit(input: GicInputDto): void {
    const old = this.renewing();
    if (this.saving() || !old) return;
    this.saving.set(true);
    this.gicRepository.renew(old.id, input).subscribe({
      next: (gic) => {
        this.saving.set(false);
        this.renewing.set(null);
        this.reload();
        this.toasts.success(
          gic.issuer === old.issuer
            ? `Renewed the GIC of ${old.issuer}`
            : `Renewed the GIC of ${old.issuer} with ${gic.issuer}`,
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (error instanceof HttpErrorResponse && (error.status === 404 || error.status === 409)) {
          // Deleted or renewed in another tab or on another device: the list shows what is true now.
          this.renewing.set(null);
          this.reload();
          this.toasts.error(
            error.status === 404
              ? `The GIC of ${old.issuer} does not exist any more.`
              : conflictDetail(error, `The GIC of ${old.issuer} has a renewal already.`),
          );
          return;
        }
        this.toasts.error(validationDetail(error, 'Could not renew the GIC.'));
      },
    });
  }

  format(amount: number): string {
    return formatCurrency(amount);
  }

  rate(value: number): string {
    return formatRate(value);
  }

  day(value: string): string {
    return formatDay(value);
  }

  timeLeft(days: number): string {
    return formatTimeLeft(days);
  }

  /** What deleting the GIC changes: with a cash account, its transactions go too. */
  deleteMessage(gic: GicOutputDto): string {
    return gic.cashAccountName
      ? `Its transactions in ${gic.cashAccountName} go too, and the statement lines that they replaced come back.`
      : 'Only this record goes. Your accounts and transactions do not change.';
  }

  /**
   * "EQ TFSA · Compounded yearly · Jan 1, 2026 to Jan 1, 2029 · Cashable · Cash account: Chequing". The note has its own
   * line.
   */
  describe(gic: GicOutputDto): string {
    return [
      gic.accountName,
      GIC_INTEREST_LABELS[gic.interest],
      `${formatDay(gic.startDate)} to ${formatDay(gic.maturityDate)}`,
      ...(gic.cashedOn
        ? [`Cashed on ${formatDay(gic.cashedOn)}`]
        : gic.cashable
          ? ['Cashable']
          : []),
      ...(gic.cashAccountName ? [`Cash account: ${gic.cashAccountName}`] : []),
    ].join(' · ');
  }

  /** Under the value: what the GIC returns, and when. */
  outcome(gic: GicOutputDto): string {
    if (gic.status === GicStatus.Matured) {
      return `Paid ${formatCurrency(gic.totalInterest)} of interest`;
    }
    return `${formatCurrency(gic.maturityValue)} in ${formatTimeLeft(gic.daysToMaturity)}`;
  }

  /** How much of the term is over, 0 to 100. */
  elapsed(gic: GicOutputDto): number {
    if (gic.termDays <= 0) return 100;
    return Math.max(0, Math.min(100, Math.round((1 - gic.daysToMaturity / gic.termDays) * 100)));
  }

  onFormSubmit(input: GicInputDto): void {
    if (this.saving()) return;
    const editing = this.editing();
    const request = editing
      ? this.gicRepository.update(editing.id, input)
      : this.gicRepository.create(input);

    this.saving.set(true);
    request.subscribe({
      next: (gic) => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.reload();
        this.toasts.success(
          editing ? `Saved the GIC of ${gic.issuer}` : `Added the GIC of ${gic.issuer}`,
        );
      },
      error: (error: unknown) => {
        this.saving.set(false);
        if (editing && error instanceof HttpErrorResponse && error.status === 404) {
          // Deleted in another tab or on another device: the form has nothing left to save.
          this.editing.set(undefined);
          this.reload();
          this.toasts.error(`The GIC of ${editing.issuer} does not exist any more.`);
          return;
        }
        this.toasts.error(
          validationDetail(error, editing ? 'Could not save the GIC.' : 'Could not add the GIC.'),
        );
      },
    });
  }

  confirmDelete(): void {
    const gic = this.deleting();
    if (!gic) return;
    this.deleting.set(null);
    this.gicRepository.delete(gic.id).subscribe({
      next: () => {
        this.reload();
        this.toasts.success(`Deleted the GIC of ${gic.issuer}`);
      },
      error: (error: unknown) => {
        this.reload();
        this.toasts.error(conflictDetail(error, 'Could not delete the GIC.'));
      },
    });
  }
}
