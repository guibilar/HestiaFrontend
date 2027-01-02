import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GoalPlan, GoalPlanStep } from '../../core/models/outputs/goal-output-dto';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { StatCardComponent } from '../../shared/ui/stat-card/stat-card.component';
import { PLAN_LABELS } from '../../shared/utils/account-labels';
import { formatCurrency, formatDay } from '../../shared/utils/format';
import { formatRate } from '../../shared/utils/gic-labels';
import { termLabel } from './goal-terms';

/** The GIC plan of a goal: the next purchase, the totals, the gap, and each GIC by year. Also for a kept version. */
@Component({
  selector: 'app-goal-plan',
  imports: [MoneyPipe, IconComponent, StatCardComponent],
  template: `
    @if (plan().goal.missing.length > 0) {
      <div class="alert alert-info mb-3" role="status">
        <div class="fw-semibold mb-1">
          {{ stopped() ? 'The plan needs more information' : 'One figure is missing' }}
        </div>
        <ul class="mb-0 ps-3" aria-label="Missing values">
          @for (value of plan().goal.missing; track value.field) {
            <li>{{ value.message }}</li>
          }
        </ul>
        <ng-content select="[missing]" />
      </div>
    }
    @if (!stopped()) {
      @for (warning of plan().warnings; track $index) {
        <div class="alert alert-warning d-flex gap-2 py-2 mb-2" role="status">
          <app-icon name="alert-circle" [size]="18" class="flex-shrink-0 mt-1" />
          <span class="min-w-0">{{ warning.message }}</span>
        </div>
      }

      @if (!version() && plan().nextSteps.length > 0) {
        <section class="card mb-3" aria-labelledby="next-heading">
          <div class="card-body">
            <h2 class="h6 mb-2" id="next-heading">
              Next: {{ day(plan().nextSteps[0].date) }}
              @if (plan().nextSteps.length > 1) {
                · in {{ plan().nextSteps.length }} accounts
              }
            </h2>
            <ul class="list-unstyled mb-0">
              @for (step of plan().nextSteps; track $index) {
                <li class="d-flex flex-wrap align-items-center gap-2 py-1">
                  <span class="flex-grow-1 min-w-0">
                    <strong>{{ step.amount | money }}</strong>
                    {{ step.termMonths === 0 ? 'in the notice account' : 'in a GIC of ' }}
                    @if (step.termMonths) {
                      <strong>{{ term(step.termMonths) }}</strong>
                    }
                    at {{ rate(step.rate) }}, {{ where(step) }}.
                    @if (step.maturityDate) {
                      It matures on {{ day(step.maturityDate) }}.
                    }
                  </span>
                  @if (canWrite() && step.termMonths) {
                    <button
                      type="button"
                      class="btn btn-outline-primary btn-sm"
                      (click)="bought.emit(step)"
                    >
                      I bought it
                    </button>
                  }
                </li>
              }
            </ul>
          </div>
        </section>
      }

      <div class="row row-cols-1 row-cols-sm-2 row-cols-xl-4 g-3 mb-3">
        <div class="col">
          <app-stat-card
            compact
            label="After tax"
            icon="banknote"
            [value]="amount(plan().goal.totalAfterTax)"
            [hint]="'of ' + amount(plan().goal.targetAmount)"
            [tone]="plan().goal.gap === 0 ? 'good' : 'neutral'"
          />
        </div>
        <div class="col">
          <app-stat-card
            compact
            label="Before tax"
            icon="trending-up"
            [value]="amount(plan().goal.totalBeforeTax)"
            [hint]="amount(plan().totalDeposited) + ' paid in'"
          />
        </div>
        <div class="col">
          <app-stat-card
            compact
            label="Interest"
            icon="hash"
            [value]="amount(plan().totalInterest)"
            [hint]="'Tax: ' + amount(plan().tax)"
          />
        </div>
        <div class="col">
          <app-stat-card
            compact
            label="Gap"
            [icon]="plan().goal.gap === 0 ? 'check-circle' : 'alert-circle'"
            [value]="amount(plan().goal.gap)"
            [hint]="plan().goal.gap === 0 ? 'The plan reaches the target' : 'to the target'"
            [tone]="plan().goal.gap === 0 ? 'good' : plan().goal.gap === null ? 'neutral' : 'bad'"
          />
        </div>
      </div>

      @if (plan().goal.gap) {
        <p class="mb-3" data-testid="close-the-gap">
          @let extra = plan().extraMonthlyDeposit;
          @let later = plan().laterPurchaseDate;
          @if (extra && later) {
            To close the gap: deposit <strong>{{ extra | money }}</strong> more each month, or buy
            on <strong>{{ day(later) }}</strong>.
          } @else if (extra) {
            To close the gap: deposit <strong>{{ extra | money }}</strong> more each month.
          } @else if (later) {
            To close the gap: buy on <strong>{{ day(later) }}</strong>.
          } @else {
            No larger deposit and no date in the next 10 years closes the gap.
          }
        </p>
      }

      <section class="card mb-3" aria-labelledby="steps-heading">
        <div class="card-body">
          <h2 class="h6 mb-2" id="steps-heading">The GICs by year</h2>
          @for (year of years(); track year.year) {
            <div class="border-top py-2">
              <button
                type="button"
                class="btn btn-link link-body-emphasis text-decoration-none p-0 w-100 d-flex gap-2"
                [attr.aria-expanded]="openYear() === year.year"
                (click)="openYear.set(openYear() === year.year ? null : year.year)"
              >
                <span class="fw-medium">{{ year.year }}</span>
                <span class="text-body-secondary flex-grow-1 text-start">
                  {{ year.steps.length }} {{ year.steps.length === 1 ? 'purchase' : 'purchases' }} ·
                  {{ year.amount | money }}
                </span>
                <span>{{ year.value | money }}</span>
              </button>
              @if (openYear() === year.year) {
                <div class="table-responsive mt-2">
                  <table class="table table-sm small align-middle mb-0">
                    <thead>
                      <tr>
                        <th scope="col">Buy</th>
                        <th scope="col" class="text-end">Amount</th>
                        <th scope="col">Account</th>
                        <th scope="col">Term</th>
                        <th scope="col">Matures</th>
                        <th scope="col" class="text-end">At purchase</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (step of year.steps; track $index) {
                        <tr>
                          <td class="text-nowrap">{{ day(step.date) }}</td>
                          <td class="text-end">{{ step.amount | money }}</td>
                          <td>{{ step.accountName ?? planLabels[step.plan] }}</td>
                          <td class="text-nowrap">
                            {{ step.termMonths === null ? 'Bought' : term(step.termMonths) }} ·
                            {{ rate(step.rate) }}
                            @if (step.gicId && canWrite() && !version()) {
                              <button
                                type="button"
                                class="btn btn-link btn-sm p-0 ms-1"
                                [attr.aria-label]="
                                  'Take the GIC of ' + day(step.date) + ' off the goal'
                                "
                                (click)="takenOff.emit(step.gicId)"
                              >
                                Take off
                              </button>
                            }
                          </td>
                          <td class="text-nowrap">
                            {{ step.maturityDate ? day(step.maturityDate) : '–' }}
                          </td>
                          <td class="text-end">{{ step.valueAtPurchase | money }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          }
        </div>
      </section>

      <div class="small text-body-secondary">
        <p class="mb-1">This is an estimate, not advice. Hestia buys nothing.</p>
        <ul class="ps-3 mb-1" aria-label="Assumptions">
          @for (text of plan().assumptions; track $index) {
            <li>{{ text }}</li>
          }
        </ul>
        <p class="mb-0">Calculation {{ plan().calculationId }} of {{ day(plan().asOf) }}</p>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalPlanComponent {
  readonly plan = input.required<GoalPlan>();
  readonly canWrite = input(true);
  /** A kept version: what it was, without a next purchase and changes. */
  readonly version = input(false);
  /** A planned GIC that the user bought. */
  readonly bought = output<GoalPlanStep>();
  /** The id of a real GIC that does not count for the goal any more. */
  readonly takenOff = output<string>();

  readonly openYear = signal<number | null>(null);
  readonly stopped = computed(() => this.plan().goal.missing.some((value) => value.stopsThePlan));
  readonly years = computed(() => {
    const byYear = new Map<number, GoalPlanStep[]>();
    for (const step of this.plan().steps) {
      const year = Number(step.date.slice(0, 4));
      byYear.set(year, [...(byYear.get(year) ?? []), step]);
    }
    const sum = (steps: GoalPlanStep[], value: (step: GoalPlanStep) => number) =>
      Math.round(steps.reduce((total, step) => total + value(step) * 100, 0)) / 100;
    return [...byYear].map(([year, steps]) => ({
      year,
      steps,
      amount: sum(steps, (step) => step.amount),
      value: sum(steps, (step) => step.valueAtPurchase),
    }));
  });

  protected readonly planLabels = PLAN_LABELS;
  protected readonly term = termLabel;
  protected readonly rate = formatRate;
  protected readonly day = (iso: string) => formatDay(iso);

  amount(value: number | null): string {
    return value === null ? '–' : formatCurrency(value);
  }

  /** "in EQ TFSA (TFSA)", "in Savings", "outside a registered plan". */
  where(step: GoalPlanStep): string {
    const plan = step.plan === RegisteredPlan.None ? '' : PLAN_LABELS[step.plan];
    if (!step.accountName) return plan ? `in a ${plan}` : 'outside a registered plan';
    return plan ? `in ${step.accountName} (${plan})` : `in ${step.accountName}`;
  }
}
