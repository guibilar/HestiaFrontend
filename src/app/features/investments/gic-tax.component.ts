import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { GicRepository } from '../../core/api/gic-repository';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { PLAN_LABELS } from '../../shared/utils/account-labels';
import { keptValueOf } from '../../shared/utils/resource-value';

/**
 * The GIC interest that is income of a calendar year, by the Canadian rules: interest that is paid out in the year
 * it is paid, other interest on each anniversary of the start and at maturity. Interest in a TFSA, RRSP or FHSA
 * shows apart: it is not taxed in the year.
 */
@Component({
  selector: 'app-gic-tax',
  imports: [MoneyPipe, ErrorStateComponent, SkeletonComponent],
  template: `
    <div class="card mb-3">
      <div class="card-body">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <h2 class="h6 mb-0">Interest for your tax return</h2>
          <select
            class="form-select form-select-sm w-auto"
            aria-label="Tax year"
            [value]="shown()"
            (change)="year.set(+$any($event.target).value)"
          >
            @for (choice of years(); track choice) {
              <option [value]="choice" [selected]="choice === shown()">{{ choice }}</option>
            }
          </select>
        </div>
        @if (tax.error()) {
          <app-error-state
            message="Could not load the interest of the year."
            (retry)="tax.reload()"
          />
        } @else if (report(); as report) {
          <div class="row g-2 mb-2" [class.is-reloading]="tax.isLoading()">
            <div class="col-6">
              <div class="small text-body-secondary">Taxable</div>
              <div class="fw-semibold" data-testid="taxable">
                {{ report.taxableInterest | money }}
              </div>
            </div>
            <div class="col-6">
              <div class="small text-body-secondary">In a TFSA, RRSP or FHSA</div>
              <div class="fw-semibold" data-testid="sheltered">
                {{ report.shelteredInterest | money }}
              </div>
            </div>
          </div>
          @if (report.gics.length === 0) {
            <p class="small text-body-secondary mb-0">No GIC interest in {{ report.year }}.</p>
          } @else {
            <ul
              class="list-unstyled small mb-2"
              [attr.aria-label]="'GIC interest of ' + report.year"
            >
              @for (line of report.gics; track line.gicId) {
                <li class="d-flex align-items-center gap-2 py-1">
                  <span class="flex-grow-1 min-w-0 text-truncate">
                    {{ line.issuer }} · {{ line.accountName }}
                    @if (!line.taxable) {
                      <span class="badge rounded-pill bg-primary-subtle text-primary-emphasis">{{
                        planLabels[line.plan]
                      }}</span>
                    }
                  </span>
                  <span class="text-nowrap" [class.text-body-secondary]="!line.taxable">{{
                    line.amount | money
                  }}</span>
                </li>
              }
            </ul>
          }
          <p class="small text-body-secondary mb-0">
            Interest that is not paid out counts each year on the anniversary of the GIC, not only
            at maturity. An estimate: the T5 slips of the issuers are the true amounts.
          </p>
        } @else {
          <app-skeleton [lines]="3" />
        }
      </div>
    </div>
  `,
  styles: `
    .is-reloading {
      opacity: 0.55;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GicTaxComponent {
  private readonly repository = inject(GicRepository);

  /** The first and the last year of the GICs: the years that can have interest. */
  readonly firstYear = input.required<number>();
  readonly lastYear = input.required<number>();
  /** A new value loads the report again: the page changes it when a GIC changes. */
  readonly version = input(0);

  /** This year by default. */
  readonly year = signal(new Date().getFullYear());
  /** The chosen year, or this year when the GICs changed and the list has the chosen year no more. */
  readonly shown = computed(() =>
    this.years().includes(this.year()) ? this.year() : new Date().getFullYear(),
  );
  readonly tax = rxResource({
    params: () => ({ year: this.shown(), version: this.version() }),
    stream: ({ params }) => this.repository.getTax(params.year),
  });
  readonly report = keptValueOf(this.tax);
  /** The newest first, with this year always one of them. */
  readonly years = computed(() => {
    const now = new Date().getFullYear();
    const first = Math.min(this.firstYear(), now);
    const last = Math.max(this.lastYear(), now);
    return Array.from({ length: last - first + 1 }, (_, i) => last - i);
  });

  protected readonly planLabels = PLAN_LABELS;
  protected readonly Plan = RegisteredPlan;
}
