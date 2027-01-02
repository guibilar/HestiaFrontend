import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { GoalInputDto } from '../../core/models/inputs/goal-input-dto';
import { GoalOutputDto } from '../../core/models/outputs/goal-output-dto';
import { TEXT_LIMITS } from '../../core/models/text-limits';
import { cents } from '../../shared/utils/cents';
import { isoDay } from '../../shared/utils/date-presets';

const NOT_BLANK = Validators.pattern(/\S/);

/** The longest time from the first deposit to the purchase. */
export const MAX_GOAL_YEARS = 30;

function datesOfTheGoal(group: AbstractControl): ValidationErrors | null {
  const first = group.get('firstDepositDate')?.value as string;
  const purchase = group.get('purchaseDate')?.value as string;
  if (!first || !purchase) return null;
  if (purchase <= first) return { order: true };
  const last = `${Number(first.slice(0, 4)) + MAX_GOAL_YEARS}${first.slice(4)}`;
  return purchase > last ? { tooLong: true } : null;
}

function someMoney(group: AbstractControl): ValidationErrors | null {
  return group.get('monthlyDeposit')?.value === 0 && !group.get('startAmount')?.value
    ? { noMoney: true }
    : null;
}

/** Adds a savings goal, or edits one. */
@Component({
  selector: 'app-goal-form',
  imports: [ReactiveFormsModule],
  template: `
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      <div class="mb-3">
        <label for="goal-name" class="form-label">Name *</label>
        <input
          type="text"
          id="goal-name"
          class="form-control"
          formControlName="name"
          placeholder="First home"
          autocomplete="off"
          [maxlength]="maxName"
          [class.is-invalid]="invalid('name')"
        />
        <div class="invalid-feedback">Enter a name.</div>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-sm-6">
          <label for="goal-target" class="form-label">Target amount *</label>
          <div class="input-group">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="goal-target"
              class="form-control"
              formControlName="targetAmount"
              min="0.01"
              step="0.01"
              inputmode="decimal"
              [class.is-invalid]="invalid('targetAmount')"
            />
            <div class="invalid-feedback">An amount from $0.01, in whole cents.</div>
          </div>
        </div>
        <div class="col-sm-6">
          <label for="goal-purchase" class="form-label">Purchase date *</label>
          <input
            type="date"
            id="goal-purchase"
            class="form-control"
            formControlName="purchaseDate"
            [class.is-invalid]="
              invalid('purchaseDate') ||
              (form.controls.purchaseDate.touched && dateError() !== null)
            "
          />
          <div class="invalid-feedback">{{ dateError() ?? 'Choose a date.' }}</div>
        </div>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-sm-6">
          <label for="goal-monthly" class="form-label">Monthly deposit *</label>
          <div class="input-group">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="goal-monthly"
              class="form-control"
              formControlName="monthlyDeposit"
              min="0"
              step="0.01"
              inputmode="decimal"
              [class.is-invalid]="
                invalid('monthlyDeposit') ||
                (form.controls.monthlyDeposit.touched && form.hasError('noMoney'))
              "
            />
            <div class="invalid-feedback">Enter a deposit, or 0 with money saved already.</div>
          </div>
        </div>
        <div class="col-sm-6">
          <label for="goal-first" class="form-label">First deposit *</label>
          <input
            type="date"
            id="goal-first"
            class="form-control"
            formControlName="firstDepositDate"
            [class.is-invalid]="invalid('firstDepositDate')"
          />
          <div class="invalid-feedback">Choose a date.</div>
        </div>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-sm-6">
          <label for="goal-start" class="form-label">Money saved already</label>
          <div class="input-group">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="goal-start"
              class="form-control"
              formControlName="startAmount"
              min="0"
              step="0.01"
              inputmode="decimal"
              aria-describedby="goal-start-hint"
              [class.is-invalid]="invalid('startAmount')"
            />
          </div>
          <div id="goal-start-hint" class="form-text">It goes in with the first deposit.</div>
        </div>
        <div class="col-sm-6">
          <label for="goal-issuer" class="form-label">Bank *</label>
          <input
            type="text"
            id="goal-issuer"
            class="form-control"
            formControlName="issuer"
            placeholder="EQ Bank"
            list="goal-issuers"
            autocomplete="off"
            aria-describedby="goal-issuer-hint"
            [maxlength]="maxIssuer"
            [class.is-invalid]="invalid('issuer')"
          />
          <datalist id="goal-issuers">
            @for (issuer of issuers(); track issuer) {
              <option [value]="issuer"></option>
            }
          </datalist>
          <div id="goal-issuer-hint" class="form-text">The plan uses the rates of this bank.</div>
        </div>
      </div>

      <div class="mb-3">
        <label for="goal-buffer" class="form-label">Safety buffer</label>
        <div class="input-group" style="max-width: 14rem">
          <input
            type="number"
            id="goal-buffer"
            class="form-control"
            formControlName="bufferDays"
            min="0"
            max="60"
            step="1"
            aria-describedby="goal-buffer-hint"
            [class.is-invalid]="invalid('bufferDays')"
          />
          <span class="input-group-text">business days</span>
        </div>
        <div id="goal-buffer-hint" class="form-text">
          Each GIC matures at least this long before the purchase.
        </div>
      </div>

      <div class="form-check mb-2">
        <input
          type="checkbox"
          id="goal-home"
          class="form-check-input"
          formControlName="firstHome"
        />
        <label for="goal-home" class="form-check-label">This is my first home</label>
        <div class="form-text">Only then the plan uses an FHSA.</div>
      </div>
      @if (goal()) {
        <div class="form-check mb-3">
          <input
            type="checkbox"
            id="goal-archived"
            class="form-check-input"
            formControlName="archived"
          />
          <label for="goal-archived" class="form-check-label">Archived</label>
          <div class="form-text">An archived goal uses no contribution room in the plans.</div>
        </div>
      }

      <div class="d-flex flex-column-reverse flex-sm-row justify-content-end gap-2 border-top pt-3">
        <button type="button" class="btn btn-secondary" (click)="cancelled.emit()">Cancel</button>
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          {{ saving() ? 'Saving…' : goal() ? 'Save' : 'Add goal' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoalFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly goal = input<GoalOutputDto | null>(null);
  /** The banks with rates: suggestions. */
  readonly issuers = input<string[]>([]);
  readonly saving = input(false);
  readonly submitGoal = output<GoalInputDto>();
  readonly cancelled = output<void>();

  readonly maxName = TEXT_LIMITS.goalName;
  readonly maxIssuer = TEXT_LIMITS.gicIssuer;
  private readonly submitted = signal(false);

  readonly form = this.fb.group(
    {
      name: ['', [Validators.required, NOT_BLANK]],
      targetAmount: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0.01),
        Validators.max(100_000_000),
        cents,
      ]),
      purchaseDate: ['', Validators.required],
      monthlyDeposit: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0),
        Validators.max(10_000_000),
        cents,
      ]),
      firstDepositDate: [isoDay(new Date()), Validators.required],
      startAmount: this.fb.control<number | null>(null, [
        Validators.min(0),
        Validators.max(100_000_000),
        cents,
      ]),
      issuer: ['', [Validators.required, NOT_BLANK]],
      bufferDays: this.fb.control<number | null>(5, [
        Validators.required,
        Validators.min(0),
        Validators.max(60),
        Validators.pattern(/^\d+$/),
      ]),
      firstHome: [false],
      archived: [false],
    },
    { validators: [datesOfTheGoal, someMoney] },
  );

  ngOnInit(): void {
    const goal = this.goal();
    if (goal) this.form.patchValue({ ...goal, startAmount: goal.startAmount || null });
    else if (this.issuers().length === 1) this.form.controls.issuer.setValue(this.issuers()[0]);
  }

  invalid(name: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitted());
  }

  dateError(): string | null {
    if (this.form.hasError('order')) return 'The purchase is after the first deposit.';
    if (this.form.hasError('tooLong')) return `At most ${MAX_GOAL_YEARS} years from the start.`;
    return null;
  }

  onSubmit(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.submitGoal.emit({
      ...value,
      name: value.name.trim(),
      issuer: value.issuer.trim(),
      targetAmount: value.targetAmount!,
      monthlyDeposit: value.monthlyDeposit!,
      startAmount: value.startAmount ?? 0,
      bufferDays: value.bufferDays!,
    });
  }
}
