import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { AccountRepository } from '../../core/api/account-repository';
import { GicRepository } from '../../core/api/gic-repository';
import { GoalRepository } from '../../core/api/goal-repository';
import { AuthService } from '../../core/auth/auth.service';
import { AccountType } from '../../core/models/enums/account-type';
import { GicInputDto } from '../../core/models/inputs/gic-input-dto';
import { GoalInputDto } from '../../core/models/inputs/goal-input-dto';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { GoalOutputDto, GoalPlanStep } from '../../core/models/outputs/goal-output-dto';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../shared/ui/modal/modal.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { holdsSavings } from '../../shared/utils/account-labels';
import { formatCurrency, formatDay } from '../../shared/utils/format';
import { formatRate } from '../../shared/utils/gic-labels';
import { conflictDetail, validationDetail } from '../../shared/utils/problem-detail';
import { keptValueOf } from '../../shared/utils/resource-value';
import { GicFormComponent, GicPrefill } from '../investments/gic-form.component';
import { GoalFormComponent } from './goal-form.component';
import { GoalPlanComponent } from './goal-plan.component';
import { GoalVersionsComponent } from './goal-versions.component';
import { SavingsRatesComponent } from './savings-rates.component';
import { SavingsSettingsComponent } from './savings-settings.component';

type GoalDialog = 'rates' | 'settings' | 'versions' | 'link';

/** The savings goals: an amount to have on a date, and the GIC plan that gets there. */
@Component({
  selector: 'app-goals',
  imports: [
    ErrorStateComponent,
    GicFormComponent,
    GoalFormComponent,
    GoalPlanComponent,
    GoalVersionsComponent,
    IconComponent,
    ModalComponent,
    RouterLink,
    SavingsRatesComponent,
    SavingsSettingsComponent,
    SkeletonComponent,
  ],
  template: `
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h1 class="h3 mb-1">Goals</h1>
        <p class="text-body-secondary mb-0">What to buy each month to have an amount on a date</p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <button type="button" class="btn btn-outline-secondary" (click)="dialog.set('rates')">
          Rates
        </button>
        <button type="button" class="btn btn-outline-secondary" (click)="dialog.set('settings')">
          Tax and limits
        </button>
        @if (canWrite()) {
          <button
            type="button"
            class="btn btn-primary d-inline-flex align-items-center gap-2"
            (click)="editing.set(null)"
          >
            <app-icon name="plus" [size]="16" /> New goal
          </button>
        }
      </div>
    </div>

    @if (goals.error()) {
      <div class="card">
        <div class="card-body">
          <app-error-state message="Could not load your goals." (retry)="reload()" />
        </div>
      </div>
    } @else if (all(); as all) {
      @if (all.length === 0) {
        <div class="card">
          <div class="card-body text-center text-body-secondary py-5">
            <p class="mb-1">No goals yet.</p>
            <p class="small mb-3">
              Add a goal with its amount and its date. Enter the rates of your bank, and the page
              shows the GIC to buy with each monthly deposit.
            </p>
            @if (canWrite()) {
              <button type="button" class="btn btn-primary btn-sm" (click)="editing.set(null)">
                New goal
              </button>
            }
          </div>
        </div>
      } @else {
        <ul class="list-unstyled row row-cols-1 row-cols-md-2 row-cols-xl-3 g-2 mb-4">
          @for (goal of all; track goal.id) {
            <li class="col">
              <button
                type="button"
                class="card card-body w-100 h-100 text-start"
                [class.border-primary]="goal.id === selected()?.id"
                [class.opacity-75]="goal.archived"
                [attr.aria-pressed]="goal.id === selected()?.id"
                (click)="chosen.set(goal.id)"
              >
                <span class="fw-medium">
                  {{ goal.name }}
                  @if (goal.archived) {
                    <span class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis"
                      >Archived</span
                    >
                  }
                </span>
                <span class="small text-body-secondary d-block">
                  {{ money(goal.targetAmount) }} on {{ day(goal.purchaseDate) }}
                </span>
                <span
                  class="small d-block"
                  [class.text-success]="goal.gap === 0"
                  [class.text-danger]="!!goal.gap"
                  >{{ state(goal) }}</span
                >
              </button>
            </li>
          }
        </ul>

        @if (selected(); as goal) {
          <div class="d-flex flex-wrap align-items-center gap-3 mb-3">
            <h2 class="h5 mb-0 flex-grow-1">{{ goal.name }}</h2>
            @if (canWrite()) {
              <button type="button" class="btn btn-link btn-sm p-0" (click)="editing.set(goal)">
                Edit
              </button>
              @if (freeGics().length > 0) {
                <button type="button" class="btn btn-link btn-sm p-0" (click)="dialog.set('link')">
                  Add a GIC that you have
                </button>
              }
            }
            <button type="button" class="btn btn-link btn-sm p-0" (click)="dialog.set('versions')">
              Versions
            </button>
          </div>
          @if (planResource.error()) {
            <app-error-state message="Could not load the plan." (retry)="planResource.reload()" />
          } @else if (planOfSelected(); as plan) {
            <app-goal-plan
              [plan]="plan"
              [canWrite]="canWrite()"
              (bought)="buying.set($event)"
              (takenOff)="setGoal($event, null)"
            >
              <p missing class="mb-0 mt-2">
                @if (plan.goal.missing.some(isRate)) {
                  <button
                    type="button"
                    class="btn btn-link btn-sm p-0 me-3"
                    (click)="dialog.set('rates')"
                  >
                    Enter rates
                  </button>
                }
                @if (plan.goal.missing.some(isProfile)) {
                  <button
                    type="button"
                    class="btn btn-link btn-sm p-0 me-3"
                    (click)="dialog.set('settings')"
                  >
                    Open tax and limits
                  </button>
                }
                @if (plan.goal.missing.some(isRoom)) {
                  <a class="small" routerLink="/money/accounts">Open accounts</a>
                }
              </p>
            </app-goal-plan>
          } @else {
            <app-skeleton [lines]="6" height="2rem" />
          }
        }
      }
    } @else {
      <app-skeleton [lines]="6" height="2rem" />
    }

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit goal' : 'New goal'" (closed)="editing.set(undefined)">
        <app-goal-form
          [goal]="editing() ?? null"
          [issuers]="issuers()"
          [saving]="saving()"
          (submitGoal)="save($event)"
          (cancelled)="editing.set(undefined)"
        />
      </app-modal>
    }

    @if (buying(); as step) {
      <app-modal title="Record the GIC" (closed)="buying.set(null)">
        @if (accounts.hasValue()) {
          <app-gic-form
            [prefill]="prefill(step)"
            [accounts]="holdingAccounts()"
            [cashAccounts]="cashAccounts()"
            [saving]="saving()"
            (submitGic)="record($event)"
            (cancelled)="buying.set(null)"
          />
        } @else if (accounts.error()) {
          <app-error-state message="Could not load the accounts." (retry)="accounts.reload()" />
        } @else {
          <app-skeleton [lines]="4" height="2rem" />
        }
      </app-modal>
    }

    @switch (dialog()) {
      @case ('rates') {
        <app-modal title="Rates" (closed)="dialog.set(null)">
          @if (rates.error()) {
            <app-error-state message="Could not load the rates." (retry)="rates.reload()" />
          } @else if (allRates(); as allRates) {
            <app-savings-rates
              [rates]="allRates"
              [issuer]="selected()?.issuer ?? ''"
              [canWrite]="canWrite()"
              (changed)="reload()"
            />
          } @else {
            <app-skeleton [lines]="4" />
          }
        </app-modal>
      }
      @case ('settings') {
        <app-modal title="Tax and limits" (closed)="dialog.set(null)">
          @if (profile.error() || limits.error()) {
            <app-error-state message="Could not load the settings." (retry)="reload()" />
          } @else if (theProfile() && theLimits()) {
            <app-savings-settings
              [profile]="theProfile()!"
              [limits]="theLimits()!"
              [canWrite]="canWrite()"
              (changed)="reload()"
            />
          } @else {
            <app-skeleton [lines]="4" />
          }
        </app-modal>
      }
      @case ('versions') {
        <app-modal title="Versions of the plan" (closed)="dialog.set(null)">
          <app-goal-versions [goalId]="selected()!.id" />
        </app-modal>
      }
      @case ('link') {
        <app-modal title="Add a GIC that you have" (closed)="dialog.set(null)">
          <p class="small text-body-secondary">
            The GICs without a goal that mature before the purchase. The plan then uses a GIC in
            place of the oldest deposits up to its start.
          </p>
          <ul class="list-unstyled mb-0" aria-label="GICs without a goal">
            @for (gic of freeGics(); track gic.id) {
              <li class="d-flex align-items-center gap-2 border-top py-2">
                <span class="flex-grow-1 min-w-0">
                  {{ gic.issuer }} · {{ rate(gic.rate) }} · {{ gic.accountName }}
                  <span class="small text-body-secondary d-block">
                    {{ money(gic.principal) }}, {{ day(gic.startDate) }} to
                    {{ day(gic.maturityDate) }}
                  </span>
                </span>
                <button
                  type="button"
                  class="btn btn-outline-primary btn-sm"
                  [attr.aria-label]="'Add the GIC of ' + gic.issuer + ' from ' + day(gic.startDate)"
                  [disabled]="saving()"
                  (click)="setGoal(gic.id, selected()!.id)"
                >
                  Add
                </button>
              </li>
            }
          </ul>
        </app-modal>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalsComponent {
  /** A read-only user sees the goals and the plans without the changes. */
  protected readonly canWrite = inject(AuthService).canWrite;
  private readonly repository = inject(GoalRepository);
  private readonly gicRepository = inject(GicRepository);
  private readonly accountRepository = inject(AccountRepository);
  private readonly toasts = inject(ToastService);

  readonly goals = rxResource({ stream: () => this.repository.getAll() });
  readonly rates = rxResource({ stream: () => this.repository.getRates() });
  readonly profile = rxResource({ stream: () => this.repository.getProfile() });
  readonly limits = rxResource({ stream: () => this.repository.getLimits() });
  readonly accounts = rxResource({ stream: () => this.accountRepository.getAll() });
  private readonly gics = rxResource({ stream: () => this.gicRepository.getAll() });

  private readonly loaded = keptValueOf(this.goals);
  readonly allRates = keptValueOf(this.rates);
  readonly theProfile = keptValueOf(this.profile);
  readonly theLimits = keptValueOf(this.limits);
  private readonly allGics = keptValueOf(this.gics);
  /** The archived goals last. */
  readonly all = computed(() => {
    const goals = this.loaded();
    return goals && [...goals.filter((g) => !g.archived), ...goals.filter((g) => g.archived)];
  });

  readonly chosen = signal<string | null>(null);
  /** The goal that was chosen, or the first one. */
  readonly selected = computed(
    () => this.all()?.find((goal) => goal.id === this.chosen()) ?? this.all()?.[0],
  );
  /** Counts the changes: each one loads the plan again. */
  private readonly version = signal(0);
  readonly planResource = rxResource({
    params: () => {
      const id = this.selected()?.id;
      return id ? { id, version: this.version() } : undefined;
    },
    stream: ({ params }) => this.repository.getPlan(params.id),
  });
  private readonly plan = keptValueOf(this.planResource);
  /** Not the plan of the goal before, while the next one loads. */
  readonly planOfSelected = computed(() => {
    const plan = this.plan();
    return plan?.goal.id === this.selected()?.id ? plan : undefined;
  });

  readonly issuers = computed(() => [...new Set((this.allRates() ?? []).map((r) => r.issuer))]);
  readonly holdingAccounts = computed(() =>
    (this.accounts.hasValue() ? this.accounts.value() : []).filter((a) => holdsSavings(a.type)),
  );
  readonly cashAccounts = computed(() =>
    (this.accounts.hasValue() ? this.accounts.value() : []).filter(
      (a) => a.type === AccountType.Chequing || a.type === AccountType.Savings,
    ),
  );
  readonly freeGics = computed<GicOutputDto[]>(() => {
    const goal = this.selected();
    return goal
      ? (this.allGics() ?? []).filter(
          (gic) => !gic.goalId && (gic.cashedOn ?? gic.maturityDate) <= goal.purchaseDate,
        )
      : [];
  });

  readonly dialog = signal<GoalDialog | null>(null);
  /** undefined: closed; null: adding; a goal: editing it. */
  readonly editing = signal<GoalOutputDto | null | undefined>(undefined);
  readonly buying = signal<GoalPlanStep | null>(null);
  readonly saving = signal(false);

  protected readonly money = formatCurrency;
  protected readonly rate = formatRate;
  protected readonly day = (iso: string) => formatDay(iso);
  protected readonly isRate = (value: { field: string }) => value.field.startsWith('rate.');
  protected readonly isProfile = (value: { field: string }) =>
    value.field === 'marginalTaxRate' || value.field === 'fhsaDeposits';
  protected readonly isRoom = (value: { field: string }) => value.field.endsWith('Room');

  /** What the card of a goal says: "Reached", the gap, or that the plan needs more. */
  state(goal: GoalOutputDto): string {
    if (goal.archived) return '';
    if (goal.missing.some((value) => value.stopsThePlan)) return 'Needs more information';
    if (goal.gap === null) return `${formatCurrency(goal.totalBeforeTax ?? 0)} before tax`;
    return goal.gap === 0
      ? 'The plan reaches the target'
      : `${formatCurrency(goal.gap)} below the target`;
  }

  prefill(step: GoalPlanStep): GicPrefill {
    return {
      accountId: step.accountId ?? '',
      issuer: step.issuer,
      principal: step.amount,
      rate: step.rate,
      startDate: step.date,
      maturityDate: step.maturityDate ?? '',
    };
  }

  reload(): void {
    this.goals.reload();
    this.rates.reload();
    this.profile.reload();
    this.limits.reload();
    this.gics.reload();
    this.version.update((version) => version + 1);
  }

  save(input: GoalInputDto): void {
    const goal = this.editing();
    const request = goal ? this.repository.update(goal.id, input) : this.repository.create(input);
    this.run(request, 'Could not save the goal.', (saved) => {
      this.editing.set(undefined);
      this.chosen.set(saved.id);
      this.toasts.success(goal ? `Saved ${saved.name}` : `Added ${saved.name}`);
    });
  }

  record(gic: GicInputDto): void {
    this.run(
      this.repository.addGic(this.selected()!.id, gic),
      'Could not record the GIC.',
      (saved) => {
        this.buying.set(null);
        this.toasts.success(`Recorded the GIC of ${saved.issuer}`);
      },
    );
  }

  setGoal(gicId: string, goalId: string | null): void {
    this.run(
      this.repository.setGoalOfGic(gicId, goalId),
      'Could not change the goal of the GIC.',
      (gic) => {
        this.dialog.set(null);
        this.toasts.success(
          goalId
            ? `The GIC of ${gic.issuer} counts for the goal`
            : `The GIC of ${gic.issuer} is off the goal`,
        );
      },
    );
  }

  private run<T>(request: Observable<T>, failure: string, done: (result: T) => void): void {
    if (this.saving()) return;
    this.saving.set(true);
    request.subscribe({
      next: (result) => {
        this.saving.set(false);
        done(result);
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toasts.error(conflictDetail(error, validationDetail(error, failure)));
      },
    });
  }
}
