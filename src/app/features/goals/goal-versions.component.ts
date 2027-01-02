import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { GoalRepository } from '../../core/api/goal-repository';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { formatCurrency, formatDay } from '../../shared/utils/format';
import { keptValueOf } from '../../shared/utils/resource-value';
import { GoalPlanComponent } from './goal-plan.component';

/** The kept plans of a goal: what each one gave, against the version before it, and one of them in full. */
@Component({
  selector: 'app-goal-versions',
  imports: [ErrorStateComponent, GoalPlanComponent, SkeletonComponent],
  template: `
    @if (versions.error()) {
      <app-error-state message="Could not load the versions." (retry)="versions.reload()" />
    } @else if (rows(); as rows) {
      @if (rows.length === 0) {
        <p class="text-body-secondary mb-0">
          No version yet. Hestia keeps one when the plan is complete.
        </p>
      } @else {
        <p class="small text-body-secondary">
          Hestia keeps the plan after each change that gives another result.
        </p>
        <ul class="list-unstyled mb-3" aria-label="Versions of the plan">
          @for (row of rows; track row.id) {
            <li class="border-top py-2">
              <button
                type="button"
                class="btn btn-link link-body-emphasis text-decoration-none text-start p-0 w-100"
                [attr.aria-expanded]="open() === row.id"
                (click)="open.set(open() === row.id ? null : row.id)"
              >
                <span class="d-flex gap-2">
                  <span class="fw-medium flex-grow-1">{{ day(row.createdAt) }}</span>
                  <span>{{ amount(row.totalAfterTax ?? row.totalBeforeTax) }}</span>
                </span>
                <span class="d-flex gap-2 small text-body-secondary">
                  <span class="flex-grow-1">
                    {{ amount(row.monthlyDeposit) }} a month to {{ day(row.purchaseDate) }}
                  </span>
                  <span>{{ row.change }}</span>
                </span>
              </button>
              @if (open() === row.id) {
                <div class="mt-3">
                  @if (shown.error()) {
                    <app-error-state
                      message="Could not load the version."
                      (retry)="shown.reload()"
                    />
                  } @else if (shown.hasValue()) {
                    <app-goal-plan [plan]="shown.value()" [version]="true" />
                  } @else {
                    <app-skeleton [lines]="4" />
                  }
                </div>
              }
            </li>
          }
        </ul>
      }
    } @else {
      <app-skeleton [lines]="4" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalVersionsComponent {
  private readonly repository = inject(GoalRepository);
  readonly goalId = input.required<string>();
  readonly open = signal<string | null>(null);

  readonly versions = rxResource({
    params: () => this.goalId(),
    stream: ({ params }) => this.repository.getVersions(params),
  });
  readonly shown = rxResource({
    params: () => this.open() ?? undefined,
    stream: ({ params }) => this.repository.getVersion(this.goalId(), params),
  });
  private readonly loaded = keptValueOf(this.versions);
  /** Each version with its difference to the one before. */
  readonly rows = computed(() =>
    this.loaded()?.map((row, i, all) => {
      const before = all.at(i + 1);
      const [now, then] =
        row.totalAfterTax !== null && before && before.totalAfterTax !== null
          ? [row.totalAfterTax, before.totalAfterTax]
          : [row.totalBeforeTax, before?.totalBeforeTax ?? null];
      if (!before || i === all.length - 1) return { ...row, change: 'The first plan' };
      if (now === null || then === null) return { ...row, change: '' };
      const change = now - then;
      return { ...row, change: `${change >= 0 ? '+' : ''}${formatCurrency(change)}` };
    }),
  );

  amount(value: number | null): string {
    return value === null ? '–' : formatCurrency(value);
  }

  protected readonly day = (iso: string) => formatDay(iso);
}
