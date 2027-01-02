import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { GoalRepository } from '../../core/api/goal-repository';
import { SavingsLimitsDto, SavingsProfileDto } from '../../core/models/outputs/goal-output-dto';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { cents } from '../../shared/utils/cents';
import { validationDetail } from '../../shared/utils/problem-detail';

/** The tax rate, the earlier FHSA deposits, and the limits of each year. */
@Component({
  selector: 'app-savings-settings',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <form [formGroup]="profileForm" (ngSubmit)="saveProfile()">
      <fieldset [disabled]="!canWrite()">
        <div class="mb-3">
          <label for="tax-rate" class="form-label">Marginal tax rate</label>
          <div class="input-group" style="max-width: 12rem">
            <input
              type="number"
              id="tax-rate"
              class="form-control"
              formControlName="marginalTaxRate"
              min="0"
              max="60"
              step="0.01"
              inputmode="decimal"
              aria-describedby="tax-rate-hint"
              [class.is-invalid]="profileForm.controls.marginalTaxRate.invalid"
            />
            <span class="input-group-text">%</span>
          </div>
          <div id="tax-rate-hint" class="form-text">
            The tax on the last dollar that you earn. Without it, a plan has no total after tax.
          </div>
        </div>
        <div class="mb-3">
          <label for="fhsa-deposits" class="form-label"
            >FHSA deposits before {{ profile().year }}</label
          >
          <div class="input-group" style="max-width: 12rem">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="fhsa-deposits"
              class="form-control"
              formControlName="fhsaDeposits"
              min="0"
              max="40000"
              step="0.01"
              inputmode="decimal"
              aria-describedby="fhsa-deposits-hint"
              [class.is-invalid]="profileForm.controls.fhsaDeposits.invalid"
            />
          </div>
          <div id="fhsa-deposits-hint" class="form-text">
            All of them, in all years. An FHSA takes 40,000 dollars in a lifetime. Enter 0 if there
            are none. The room of this year is on the
            <a routerLink="/money/accounts">account</a>.
          </div>
        </div>
      </fieldset>
      @if (canWrite()) {
        <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving()">Save</button>
      }
    </form>

    <form class="border-top mt-3 pt-3" [formGroup]="limitsForm" (ngSubmit)="saveLimits()">
      <h3 class="h6">Limits by year</h3>
      <div class="table-responsive">
        <table class="table table-sm small align-middle mb-2">
          <thead>
            <tr>
              <th scope="col">Year</th>
              <th scope="col" class="text-end">FHSA</th>
              <th scope="col" class="text-end">TFSA</th>
              <th scope="col" class="text-end">Insurance</th>
            </tr>
          </thead>
          <tbody>
            @for (row of limits(); track row.year) {
              <tr>
                <th scope="row" class="fw-normal">
                  {{ row.year }}
                  @if (row.assumed) {
                    <span class="text-body-secondary">(assumed)</span>
                  }
                </th>
                <td class="text-end">{{ whole(row.fhsa) }}</td>
                <td class="text-end">{{ whole(row.tfsa) }}</td>
                <td class="text-end">{{ whole(row.depositInsurance) }}</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if (canWrite()) {
        <p class="small text-body-secondary mb-2">
          The government says the limits of a year some weeks before it. Enter them then.
        </p>
        <div class="row row-cols-2 row-cols-sm-4 g-2 mb-2">
          @for (field of fields; track field.name) {
            <div class="col">
              <label class="form-label small mb-1" [attr.for]="'limit-' + field.name">{{
                field.label
              }}</label>
              <input
                type="number"
                class="form-control form-control-sm"
                [id]="'limit-' + field.name"
                [formControlName]="field.name"
                [class.is-invalid]="
                  limitsForm.controls[field.name].invalid && limitsForm.controls[field.name].touched
                "
              />
            </div>
          }
        </div>
        <button type="submit" class="btn btn-outline-primary btn-sm" [disabled]="saving()">
          Save the year
        </button>
      }
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavingsSettingsComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly repository = inject(GoalRepository);
  private readonly toasts = inject(ToastService);

  readonly profile = input.required<SavingsProfileDto>();
  readonly limits = input.required<SavingsLimitsDto[]>();
  readonly canWrite = input(true);
  readonly changed = output<void>();
  readonly saving = signal(false);

  readonly fields = [
    { name: 'year', label: 'Year' },
    { name: 'fhsa', label: 'FHSA' },
    { name: 'tfsa', label: 'TFSA' },
    { name: 'depositInsurance', label: 'Insurance' },
  ] as const;

  readonly profileForm = this.fb.group({
    marginalTaxRate: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(60)]),
    fhsaDeposits: this.fb.control<number | null>(null, [
      Validators.min(0),
      Validators.max(40_000),
      cents,
    ]),
  });
  readonly limitsForm = this.fb.group({
    year: this.amount(2023),
    fhsa: this.amount(0),
    tfsa: this.amount(0),
    depositInsurance: this.amount(1),
  });

  ngOnInit(): void {
    this.profileForm.patchValue(this.profile());
    // The first year that is not entered, with the limits that the plans assume for it.
    const next = this.limits().find((row) => row.assumed) ?? this.limits().at(-1);
    if (next) this.limitsForm.patchValue(next);
  }

  whole(amount: number): string {
    return amount.toLocaleString('en-CA');
  }

  saveProfile(): void {
    if (this.saving() || this.profileForm.invalid) return;
    this.saving.set(true);
    this.repository.saveProfile(this.profileForm.getRawValue()).subscribe({
      next: () => this.saved('Saved the tax profile'),
      error: (error: unknown) => this.failed(error, 'Could not save the tax profile.'),
    });
  }

  saveLimits(): void {
    if (this.saving()) return;
    if (this.limitsForm.invalid) {
      this.limitsForm.markAllAsTouched();
      return;
    }
    const { year, fhsa, tfsa, depositInsurance } = this.limitsForm.getRawValue();
    this.saving.set(true);
    this.repository
      .saveLimits(year!, {
        fhsa: fhsa!,
        tfsa: tfsa!,
        depositInsurance: depositInsurance!,
      })
      .subscribe({
        next: () => this.saved(`Saved the limits of ${year}`),
        error: (error: unknown) => this.failed(error, 'Could not save the limits.'),
      });
  }

  private saved(message: string): void {
    this.saving.set(false);
    this.toasts.success(message);
    this.changed.emit();
  }

  private failed(error: unknown, message: string): void {
    this.saving.set(false);
    this.toasts.error(validationDetail(error, message));
  }

  private amount(min: number) {
    return this.fb.control<number | null>(null, [Validators.required, Validators.min(min), cents]);
  }
}
