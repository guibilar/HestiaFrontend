import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormArray, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Tooltip } from 'chart.js';
import { BaseChartDirective } from 'ng2-charts';
import { GicRepository } from '../../core/api/gic-repository';
import { GicInterest } from '../../core/models/enums/gic';
import { GicLadderPreview } from '../../core/models/outputs/gic-output-dto';
import { ThemeService } from '../../core/theme/theme.service';
import { chartTheme } from '../../shared/charts/chart-theme';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { cents } from '../../shared/utils/cents';
import { formatDay } from '../../shared/utils/format';
import { GIC_INTERESTS, GIC_INTEREST_LABELS, formatRate } from '../../shared/utils/gic-labels';
import { validationDetail } from '../../shared/utils/problem-detail';
import { gicYearsChart } from './gic-charts';

Chart.register(CategoryScale, LinearScale, BarElement, BarController, Tooltip);

/** The most rungs the API takes. */
export const MAX_RUNGS = 20;

/**
 * A ladder to try before buying: an amount, and a rate for each term. The server splits the amount equally over the
 * rungs and says what each returns. Nothing is stored.
 */
/** A sum of amounts, without the error of binary fractions. */
function roundCents(amount: number): number {
  return Math.round(amount * 100) / 100;
}

@Component({
  selector: 'app-ladder-planner',
  imports: [ReactiveFormsModule, BaseChartDirective, MoneyPipe],
  template: `
    <form [formGroup]="form" (ngSubmit)="calculate()">
      <div class="row g-2 mb-3">
        <div class="col-sm-6">
          <label for="ladder-amount" class="form-label">Amount to invest *</label>
          <div class="input-group">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="ladder-amount"
              class="form-control"
              formControlName="amount"
              min="0.01"
              step="0.01"
              inputmode="decimal"
              [class.is-invalid]="form.controls.amount.invalid && form.controls.amount.touched"
            />
          </div>
        </div>
        <div class="col-sm-6">
          <label for="ladder-interest" class="form-label">Interest</label>
          <select id="ladder-interest" class="form-select" formControlName="interest">
            @for (interest of interests; track interest) {
              <option [ngValue]="interest">{{ interestLabels[interest] }}</option>
            }
          </select>
        </div>
      </div>

      <fieldset class="mb-3" formArrayName="rungs">
        <legend class="form-label fs-6 mb-1">Rungs: the rate that each term pays</legend>
        @for (rung of rungs.controls; track rung; let i = $index) {
          <div class="d-flex align-items-center gap-2 mb-2" [formGroupName]="i">
            <div class="input-group input-group-sm" style="max-width: 9rem">
              <input
                type="number"
                class="form-control"
                formControlName="years"
                min="1"
                max="10"
                step="1"
                [attr.aria-label]="'Term of rung ' + (i + 1) + ' in years'"
                [class.is-invalid]="rung.controls.years.invalid"
              />
              <span class="input-group-text">yr</span>
            </div>
            <div class="input-group input-group-sm" style="max-width: 9rem">
              <input
                type="number"
                class="form-control"
                formControlName="rate"
                min="0"
                max="30"
                step="0.01"
                placeholder="Rate"
                [attr.aria-label]="'Rate of rung ' + (i + 1) + ' in percent'"
                [class.is-invalid]="rung.controls.rate.invalid && rung.controls.rate.touched"
              />
              <span class="input-group-text">%</span>
            </div>
            <button
              type="button"
              class="btn btn-link btn-sm text-body-secondary"
              [disabled]="rungs.length === 1"
              (click)="removeRung(i)"
            >
              Remove
            </button>
          </div>
        }
        <button
          type="button"
          class="btn btn-outline-secondary btn-sm"
          [disabled]="rungs.length >= maxRungs"
          (click)="addRung()"
        >
          Add a rung
        </button>
      </fieldset>

      <button type="submit" class="btn btn-primary" [disabled]="form.invalid || loading()">
        {{ loading() ? 'Calculating…' : 'Calculate' }}
      </button>
    </form>

    @if (error(); as message) {
      <div class="alert alert-danger mt-3 mb-0" role="alert">{{ message }}</div>
    }

    @if (preview(); as ladder) {
      <div class="border-top mt-3 pt-3" aria-live="polite">
        <p class="mb-2">
          <strong>{{ ladder.amount | money }}</strong> returns
          <strong>{{ ladder.amount + ladder.totalInterest | money }}</strong>:
          {{ ladder.totalInterest | money }} of interest, at {{ rate(ladder.averageRate) }} on
          average.
        </p>
        <div class="table-responsive">
          <table class="table table-sm small align-middle mb-2">
            <thead>
              <tr>
                <th scope="col">Term</th>
                <th scope="col">Rate</th>
                <th scope="col" class="text-end">Principal</th>
                <th scope="col">Matures</th>
                <th scope="col" class="text-end">Returns</th>
              </tr>
            </thead>
            <tbody>
              @for (rung of ladder.rungs; track $index) {
                <tr>
                  <td class="text-nowrap">
                    {{ rung.years }} {{ rung.years === 1 ? 'year' : 'years' }}
                  </td>
                  <td>{{ rate(rung.rate) }}</td>
                  <td class="text-end">{{ rung.principal | money }}</td>
                  <td class="text-nowrap">{{ day(rung.maturityDate) }}</td>
                  <td class="text-end">{{ rung.principal + rung.totalInterest | money }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (ladder.years.length > 1) {
          <div style="position: relative; width: 100%; height: 11rem">
            <canvas baseChart [data]="chart().data" [options]="chart().options" type="bar"></canvas>
          </div>
        }
        <p class="small text-body-secondary mt-2 mb-0">
          @if (paidOut()) {
            "Returns" is the principal and all the interest. The issuer pays the interest during the
            term, not at maturity.
          }
          An estimate from the rates that you entered. It stores nothing.
        </p>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LadderPlannerComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly gics = inject(GicRepository);
  private readonly theme = inject(ThemeService);

  readonly interests = GIC_INTERESTS;
  readonly interestLabels = GIC_INTEREST_LABELS;
  readonly maxRungs = MAX_RUNGS;

  readonly form = this.fb.group({
    amount: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0.01),
      Validators.max(100_000_000),
      cents,
    ]),
    interest: [GicInterest.CompoundAnnually],
    // The classic ladder: one rung a year for five years.
    rungs: this.fb.array([1, 2, 3, 4, 5].map((years) => this.rung(years))),
  });

  private request?: Subscription;
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly preview = signal<GicLadderPreview | null>(null);
  /** With interest that is paid out, the value at maturity leaves out the payments made before. */
  readonly paidOut = computed(() => {
    const interest = this.preview()?.interest;
    return interest === GicInterest.PaidMonthly || interest === GicInterest.PaidAnnually;
  });
  /** What the rungs of each year return in all: the principal and all the interest, as in the table. */
  readonly chart = computed(() => {
    const preview = this.preview();
    const years = (preview?.years ?? []).map((year) => ({
      ...year,
      maturityValue: roundCents(
        (preview?.rungs ?? [])
          .filter((rung) => Number(rung.maturityDate.slice(0, 4)) === year.year)
          .reduce((sum, rung) => sum + rung.principal + rung.totalInterest, 0),
      ),
    }));
    return gicYearsChart(years, chartTheme(this.theme.theme()));
  });

  constructor() {
    // A result beside inputs that changed since is wrong: it goes until the next "Calculate".
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.request?.unsubscribe();
      this.loading.set(false);
      this.preview.set(null);
      this.error.set(null);
    });
  }

  get rungs(): FormArray<ReturnType<LadderPlannerComponent['rung']>> {
    return this.form.controls.rungs;
  }

  addRung(): void {
    const last = this.rungs.at(this.rungs.length - 1)?.controls.years.value ?? 0;
    this.rungs.push(this.rung(Math.min(10, (last ?? 0) + 1)));
  }

  removeRung(index: number): void {
    if (this.rungs.length > 1) this.rungs.removeAt(index);
  }

  calculate(): void {
    if (this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const { amount, interest, rungs } = this.form.getRawValue();
    this.loading.set(true);
    this.error.set(null);
    this.request = this.gics
      .previewLadder({
        amount: amount!,
        interest,
        rungs: rungs.map((r) => ({ years: r.years!, rate: r.rate! })),
      })
      .subscribe({
        next: (preview) => {
          this.loading.set(false);
          this.preview.set(preview);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.preview.set(null);
          this.error.set(validationDetail(error, 'Could not calculate the ladder.'));
        },
      });
  }

  rate(value: number): string {
    return formatRate(value);
  }

  day(value: string): string {
    return formatDay(value);
  }

  private rung(years: number) {
    return this.fb.group({
      years: this.fb.control<number | null>(years, [
        Validators.required,
        Validators.min(1),
        Validators.max(10),
        Validators.pattern(/^\d+$/),
      ]),
      rate: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0),
        Validators.max(30),
      ]),
    });
  }
}
