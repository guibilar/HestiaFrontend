import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  signal,
  inject,
  input,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { GicInterest, GicKind } from '../../core/models/enums/gic';
import { GicInputDto } from '../../core/models/inputs/gic-input-dto';
import { AccountOutputDto } from '../../core/models/outputs/account-output-dto';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { TEXT_LIMITS } from '../../core/models/text-limits';
import { PLAN_LABELS } from '../../shared/utils/account-labels';
import { cents } from '../../shared/utils/cents';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { isoDay } from '../../shared/utils/date-presets';
import { formatDay } from '../../shared/utils/format';
import {
  GIC_INTERESTS,
  GIC_INTEREST_LABELS,
  GIC_KINDS,
  GIC_KIND_LABELS,
} from '../../shared/utils/gic-labels';

const NOT_BLANK = Validators.pattern(/\S/);

/** The longest term the API takes. */
export const MAX_TERM_YEARS = 10;

/** "2026-10-15" plus whole years, as a calendar day ("2028-02-29" plus one year is "2029-02-28"). */
export function addYears(day: string, years: number): string {
  const [year, month, date] = day.split('-').map(Number);
  const result = new Date(Date.UTC(year + years, month - 1, date));
  // February 29 in a year without one: the last day of February.
  if (result.getUTCMonth() !== month - 1) result.setUTCDate(0);
  return result.toISOString().slice(0, 10);
}

/** The start dates the API takes. */
const FIRST_START = '1900-01-01';
const LAST_START = '2200-12-31';

function startOfAGic(control: AbstractControl<string>): ValidationErrors | null {
  const value = control.value;
  return !value || (value >= FIRST_START && value <= LAST_START) ? null : { range: true };
}

/** The maturity is after the start, at most ten years later (the API refuses the others). */
function termOfTheGic(group: AbstractControl): ValidationErrors | null {
  const start = group.get('startDate')?.value as string;
  const maturity = group.get('maturityDate')?.value as string;
  if (!start || !maturity) return null;
  if (maturity <= start) return { termOrder: true };
  return maturity > addYears(start, MAX_TERM_YEARS) ? { termTooLong: true } : null;
}

/** The money comes from another account than the one that holds the GIC. */
function otherCashAccount(group: AbstractControl): ValidationErrors | null {
  const cash = group.get('cashAccountId')?.value as string;
  return cash && cash === group.get('accountId')?.value ? { sameCash: true } : null;
}

/** At most three decimal places, as the API takes a rate. */
function threeDecimals(control: AbstractControl<number | null>): ValidationErrors | null {
  const value = control.value;
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.abs(Math.round(value * 1000) - value * 1000) < 1e-6 ? null : { decimals: true };
}

/** The term of a GIC in whole years (1 to 10), or null when its dates do not make whole years. */
export function wholeYears(start: string, maturity: string): number | null {
  for (let years = 1; years <= MAX_TERM_YEARS; years++) {
    if (addYears(start, years) === maturity) return years;
  }
  return null;
}

/** The terms that a new GIC starts with, for example from the plan of a goal. */
export type GicPrefill = Pick<
  GicInputDto,
  'accountId' | 'issuer' | 'principal' | 'rate' | 'startDate' | 'maturityDate'
>;

/**
 * Adds a GIC, edits one, or renews one: the form of a new GIC that starts with the money and the terms of the GIC
 * that matures, without its rate. The account is a savings or investment account: its plan is the plan of the GIC.
 */
@Component({
  selector: 'app-gic-form',
  imports: [ReactiveFormsModule, MoneyPipe],
  template: `
    <form [formGroup]="form" (ngSubmit)="onSubmit()">
      @if (renews(); as old) {
        <p class="small text-body-secondary" data-testid="renewal-hint">
          {{ old.issuer }} pays {{ old.maturityValue | money }} on
          {{ day(old.cashedOn ?? old.maturityDate) }}. Say where that money goes. Change the
          principal if you add money or take some out.
        </p>
      }
      <div class="mb-3">
        <label for="gic-kind" class="form-label">Kind</label>
        <select
          id="gic-kind"
          class="form-select"
          formControlName="kind"
          aria-describedby="gic-kind-hint"
        >
          @for (kind of kinds; track kind) {
            <option [value]="kind">{{ kindLabels[kind] }}</option>
          }
        </select>
        <div id="gic-kind-hint" class="form-text">
          A term deposit or a bond has a fixed rate to a maturity date too. CDIC does not insure
          bonds.
        </div>
      </div>

      <div class="mb-3">
        <label for="gic-issuer" class="form-label">Issuer *</label>
        <input
          type="text"
          id="gic-issuer"
          class="form-control"
          formControlName="issuer"
          placeholder="EQ Bank"
          autocomplete="off"
          [maxlength]="maxIssuer"
          [class.is-invalid]="form.controls.issuer.invalid && form.controls.issuer.touched"
        />
        <div class="invalid-feedback">Say who issued it.</div>
      </div>

      <div class="mb-3">
        <label for="gic-account" class="form-label">Held in *</label>
        <select
          id="gic-account"
          class="form-select"
          formControlName="accountId"
          aria-describedby="gic-account-hint"
          [class.is-invalid]="form.controls.accountId.invalid && form.controls.accountId.touched"
        >
          <option value="" disabled>Choose an account</option>
          @for (account of accounts(); track account.id) {
            <option [value]="account.id">{{ accountLabel(account) }}</option>
          }
        </select>
        <div id="gic-account-hint" class="form-text">
          @if (accounts().length === 0) {
            Add a savings or investment account on Accounts first.
          } @else {
            A savings or investment account. A TFSA, RRSP or FHSA account makes it a registered GIC.
          }
        </div>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-7">
          <label for="gic-principal" class="form-label">Principal *</label>
          <div class="input-group">
            <span class="input-group-text">$</span>
            <input
              type="number"
              id="gic-principal"
              class="form-control"
              formControlName="principal"
              min="0.01"
              step="0.01"
              inputmode="decimal"
              [class.is-invalid]="
                form.controls.principal.invalid && form.controls.principal.touched
              "
            />
            <div class="invalid-feedback">An amount from $0.01, in whole cents.</div>
          </div>
        </div>
        <div class="col-5">
          <label for="gic-rate" class="form-label">Rate a year *</label>
          <div class="input-group">
            <input
              type="number"
              id="gic-rate"
              class="form-control"
              formControlName="rate"
              min="0"
              max="30"
              step="0.01"
              inputmode="decimal"
              [class.is-invalid]="form.controls.rate.invalid && form.controls.rate.touched"
            />
            <span class="input-group-text">%</span>
            <div class="invalid-feedback">
              @if (form.controls.rate.hasError('required')) {
                Enter the rate.
              } @else {
                From 0 to 30, at most 3 decimals.
              }
            </div>
          </div>
        </div>
      </div>

      <div class="row g-2 mb-1">
        <div class="col-6">
          <label for="gic-start" class="form-label">Starts *</label>
          <input
            type="date"
            id="gic-start"
            class="form-control"
            formControlName="startDate"
            [min]="renews()?.maturityDate ?? firstStart"
            [max]="lastStart"
            [class.is-invalid]="form.controls.startDate.invalid && form.controls.startDate.touched"
          />
          <div class="invalid-feedback">
            @if (form.controls.startDate.hasError('beforeMaturity')) {
              @if (renews()!.cashedOn; as cashed) {
                A renewal starts when the GIC was cashed ({{ day(cashed) }}) or later.
              } @else {
                A renewal starts when the GIC matures ({{ day(renews()!.maturityDate) }}) or later.
              }
            } @else {
              A date from 1900 to 2200.
            }
          </div>
        </div>
        <div class="col-6">
          <label for="gic-maturity" class="form-label">Matures *</label>
          <input
            type="date"
            id="gic-maturity"
            class="form-control"
            formControlName="maturityDate"
            [class.is-invalid]="
              (termError() !== null || form.controls.maturityDate.invalid) &&
              form.controls.maturityDate.touched
            "
          />
          <div class="invalid-feedback">
            @if (termError() === null) {
              Choose a maturity date, or a term.
            }
          </div>
        </div>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-1 mb-3">
        <span class="small text-body-secondary me-1">Term:</span>
        @for (years of termChoices; track years) {
          <button
            type="button"
            class="btn btn-outline-secondary btn-sm"
            [class.active]="term() === years"
            [attr.aria-pressed]="term() === years"
            (click)="setTerm(years)"
          >
            {{ years }} {{ years === 1 ? 'year' : 'years' }}
          </button>
        }
      </div>
      @if (termError(); as message) {
        <div class="text-danger small mb-3" role="alert">{{ message }}</div>
      }

      <div class="mb-3">
        <label for="gic-interest" class="form-label">Interest *</label>
        <select id="gic-interest" class="form-select" formControlName="interest">
          @for (interest of interests; track interest) {
            <option [ngValue]="interest">{{ interestLabels[interest] }}</option>
          }
        </select>
      </div>

      <div class="mb-3">
        <label for="gic-cash" class="form-label">Paid from and back to</label>
        <select
          id="gic-cash"
          class="form-select"
          formControlName="cashAccountId"
          [attr.aria-describedby]="
            form.hasError('sameCash') ? 'gic-cash-error gic-cash-hint' : 'gic-cash-hint'
          "
          [attr.aria-invalid]="form.hasError('sameCash')"
          [class.is-invalid]="form.hasError('sameCash')"
        >
          <option value="">No account: no transactions</option>
          @for (account of cashAccounts(); track account.id) {
            <option [value]="account.id">{{ account.name }}</option>
          }
        </select>
        @if (form.hasError('sameCash')) {
          <div id="gic-cash-error" class="invalid-feedback">
            Choose another account than the one that holds the GIC.
          </div>
        }
        <div id="gic-cash-hint" class="form-text">
          Money adds the purchase, the interest and the maturity to this chequing or savings
          account. A statement line for the same amount within 5 days does not count twice.
        </div>
      </div>

      <div class="form-check mb-3">
        <input
          type="checkbox"
          id="gic-cashable"
          class="form-check-input"
          formControlName="cashable"
        />
        <label for="gic-cashable" class="form-check-label">It can be cashed before maturity</label>
        @if (gic()?.cashedOn; as cashed) {
          <div class="form-text" data-testid="cashed-hint">
            It was cashed on {{ day(cashed) }}. Undo the cash out to change this.
          </div>
        }
      </div>

      <div class="mb-3">
        <label for="gic-note" class="form-label">Note</label>
        <textarea
          id="gic-note"
          class="form-control"
          formControlName="note"
          rows="2"
          [maxlength]="maxNote"
        ></textarea>
      </div>

      <div class="d-flex flex-column-reverse flex-sm-row justify-content-end gap-2 border-top pt-3">
        <button type="button" class="btn btn-secondary" (click)="cancelled.emit()">Cancel</button>
        <!-- Not disabled for an invalid form: a click then shows what is missing. -->
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          {{ saving() ? 'Saving…' : isEditing() ? 'Save' : renews() ? 'Renew' : 'Add GIC' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GicFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly gic = input<GicOutputDto | null>(null);
  /** The GIC that the new one renews. Not with [gic]. */
  readonly renews = input<GicOutputDto | null>(null);
  /** The first values of a new GIC. Not with [gic] or [renews]. */
  readonly prefill = input<GicPrefill | null>(null);
  /** The savings and investment accounts. */
  readonly accounts = input.required<AccountOutputDto[]>();
  /** The chequing and savings accounts: where the money can come from and go back to. */
  readonly cashAccounts = input<AccountOutputDto[]>([]);
  readonly saving = input(false);
  readonly submitGic = output<GicInputDto>();
  readonly cancelled = output<void>();

  readonly isEditing = computed(() => this.gic() !== null);
  readonly interests = GIC_INTERESTS;
  readonly interestLabels = GIC_INTEREST_LABELS;
  readonly kinds = GIC_KINDS;
  readonly kindLabels = GIC_KIND_LABELS;
  readonly firstStart = FIRST_START;
  readonly lastStart = LAST_START;
  readonly termChoices = [1, 2, 3, 4, 5];
  readonly maxIssuer = TEXT_LIMITS.gicIssuer;
  readonly maxNote = TEXT_LIMITS.gicNote;

  readonly form = this.fb.group(
    {
      issuer: ['', [Validators.required, NOT_BLANK, Validators.maxLength(this.maxIssuer)]],
      accountId: ['', Validators.required],
      principal: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0.01),
        Validators.max(100_000_000),
        cents,
      ]),
      rate: this.fb.control<number | null>(null, [
        Validators.required,
        Validators.min(0),
        Validators.max(30),
        threeDecimals,
      ]),
      startDate: [isoDay(new Date()), [Validators.required, startOfAGic]],
      maturityDate: ['', Validators.required],
      interest: [GicInterest.CompoundAnnually, Validators.required],
      cashable: [false],
      note: ['', Validators.maxLength(this.maxNote)],
      cashAccountId: [''],
      kind: [GicKind.Gic],
    },
    { validators: [termOfTheGic, otherCashAccount] },
  );

  /** The term in whole years that the two dates make, if they make one of the choices. */
  readonly term = signal<number | null>(null);

  constructor() {
    const { startDate, maturityDate } = this.form.controls;
    // A term that was chosen stays the term: a new start date moves the maturity with it.
    startDate.valueChanges.pipe(takeUntilDestroyed()).subscribe((start) => {
      const term = this.term();
      if (term !== null && start) maturityDate.setValue(addYears(start, term));
    });
    // A maturity that was typed is not a chosen term, unless it is the same day.
    maturityDate.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((maturity) => this.term.set(this.termOf(startDate.value, maturity)));
  }

  ngOnInit(): void {
    const gic = this.gic();
    const old = this.renews();
    if (gic) {
      this.form.patchValue({
        ...gic,
        note: gic.note ?? '',
        cashAccountId: this.cashChoice(gic),
        kind: gic.kind ?? GicKind.Gic,
      });
      // A cashed GIC stays cashable (the API refuses the change).
      if (gic.cashedOn) this.form.controls.cashable.disable();
    } else if (old) {
      const { startDate } = this.form.controls;
      // The money is free on the maturity date, or on the day the GIC was cashed.
      const free = old.cashedOn ?? old.maturityDate;
      startDate.addValidators((control) =>
        control.value && control.value < free ? { beforeMaturity: true } : null,
      );
      // The money of the old GIC, from the day that it is free. The rate is new: it stays empty.
      this.form.patchValue({
        issuer: old.issuer,
        // An account that was deleted or changed its type is not a choice.
        accountId: this.accounts().some((account) => account.id === old.accountId)
          ? old.accountId
          : '',
        principal: old.maturityValue,
        startDate: free,
        interest: old.interest,
        cashable: old.cashable,
        cashAccountId: this.cashChoice(old),
        kind: old.kind ?? GicKind.Gic,
      });
      const years = wholeYears(old.startDate, old.maturityDate);
      if (years !== null) this.setTerm(years);
    } else if (this.prefill()) {
      // An account that is missing stays empty: the plan says which kind of account it must be.
      this.form.patchValue(this.prefill()!);
    } else if (this.accounts().length === 1) {
      this.form.controls.accountId.setValue(this.accounts()[0].id);
    }
  }

  /** The cash account of the GIC when it is still a choice, or none. */
  private cashChoice(gic: GicOutputDto): string {
    const id = gic.cashAccountId;
    return id && this.cashAccounts().some((account) => account.id === id) ? id : '';
  }

  day(value: string): string {
    return formatDay(value);
  }

  /** What is wrong with the two dates, or null. */
  termError(): string | null {
    if (this.form.hasError('termOrder')) return 'The maturity date must be after the start date.';
    if (this.form.hasError('termTooLong'))
      return `The term can be at most ${MAX_TERM_YEARS} years.`;
    return null;
  }

  /** Sets the maturity a number of whole years after the start. */
  setTerm(years: number): void {
    const start = this.form.controls.startDate.value;
    if (start) this.form.controls.maturityDate.setValue(addYears(start, years));
  }

  private termOf(start: string, maturity: string): number | null {
    if (!start || !maturity) return null;
    return this.termChoices.find((years) => addYears(start, years) === maturity) ?? null;
  }

  accountLabel(account: AccountOutputDto): string {
    return account.plan && account.plan !== RegisteredPlan.None
      ? `${account.name} · ${PLAN_LABELS[account.plan]}`
      : account.name;
  }

  onSubmit(): void {
    if (this.saving()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const note = value.note.trim();
    this.submitGic.emit({
      accountId: value.accountId,
      issuer: value.issuer.trim(),
      principal: value.principal!,
      rate: value.rate!,
      startDate: value.startDate,
      maturityDate: value.maturityDate,
      interest: value.interest,
      cashable: value.cashable,
      note: note === '' ? null : note,
      kind: value.kind,
      // Left out: no cash account (an edit then removes it).
      ...(value.cashAccountId ? { cashAccountId: value.cashAccountId } : {}),
    });
  }
}
