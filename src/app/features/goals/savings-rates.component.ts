import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoalRepository } from '../../core/api/goal-repository';
import { SavingsRateOutputDto } from '../../core/models/outputs/goal-output-dto';
import { TEXT_LIMITS } from '../../core/models/text-limits';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { isoDay } from '../../shared/utils/date-presets';
import { formatDay } from '../../shared/utils/format';
import { formatRate } from '../../shared/utils/gic-labels';
import { validationDetail } from '../../shared/utils/problem-detail';
import { GOAL_TERMS, termLabel } from './goal-terms';

/** The rates of the banks: the newest ones, and a form to enter the rates of a bank on a day. */
@Component({
  selector: 'app-savings-rates',
  imports: [FormsModule],
  template: `
    @for (bank of banks(); track bank.issuer) {
      <section class="mb-3">
        <h3 class="h6 mb-1">{{ bank.issuer }}</h3>
        <ul class="list-unstyled small mb-0" [attr.aria-label]="'Rates of ' + bank.issuer">
          @for (rate of bank.rates; track rate.id) {
            <li class="d-flex align-items-center gap-2 py-1">
              <span class="flex-grow-1">{{ term(rate.termMonths) }}</span>
              <span class="fw-medium">{{ percent(rate.rate) }}</span>
              <span
                class="text-nowrap"
                [class.text-warning-emphasis]="rate.stale"
                [class.text-body-secondary]="!rate.stale"
                [title]="rate.source ?? ''"
              >
                {{ day(rate.effectiveDate) }}{{ rate.stale ? ' · old' : '' }}
              </span>
              @if (canWrite()) {
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0 text-danger"
                  [attr.aria-label]="'Delete ' + term(rate.termMonths) + ' of ' + bank.issuer"
                  [disabled]="saving()"
                  (click)="remove(rate)"
                >
                  Delete
                </button>
              }
            </li>
          }
        </ul>
      </section>
    } @empty {
      <p class="small text-body-secondary">No rates yet.</p>
    }

    @if (canWrite()) {
      <form class="border-top pt-3" (ngSubmit)="save()" aria-labelledby="rates-form-title">
        <h3 class="h6" id="rates-form-title">Enter rates</h3>
        <p class="small text-body-secondary mb-2">
          Copy the rates a year from the page of the bank. A term without a rate is left out.
        </p>
        <div class="row g-2 mb-2">
          <div class="col-sm-7">
            <label class="form-label small mb-1" for="rates-issuer">Bank *</label>
            <input
              id="rates-issuer"
              class="form-control form-control-sm"
              name="issuer"
              placeholder="EQ Bank"
              autocomplete="off"
              [maxlength]="maxIssuer"
              [ngModel]="bankName()"
              (ngModelChange)="bankName.set($event)"
            />
          </div>
          <div class="col-sm-5">
            <label class="form-label small mb-1" for="rates-date">On *</label>
            <input
              id="rates-date"
              class="form-control form-control-sm"
              type="date"
              name="date"
              [max]="today"
              [ngModel]="date()"
              (ngModelChange)="date.set($event)"
            />
          </div>
        </div>
        <div class="row row-cols-2 row-cols-sm-3 g-2 mb-2">
          @for (months of terms; track months) {
            <div class="col">
              <label class="form-label small mb-1" [attr.for]="'rate-' + months">{{
                term(months)
              }}</label>
              <div class="input-group input-group-sm">
                <input
                  class="form-control"
                  type="number"
                  min="0"
                  max="30"
                  step="0.001"
                  inputmode="decimal"
                  [id]="'rate-' + months"
                  [name]="'rate-' + months"
                  [ngModel]="values()[months]"
                  (ngModelChange)="set(months, $event)"
                />
                <span class="input-group-text">%</span>
              </div>
            </div>
          }
        </div>
        <div class="mb-3">
          <label class="form-label small mb-1" for="rates-source">Source</label>
          <input
            id="rates-source"
            class="form-control form-control-sm"
            name="source"
            placeholder="The address of the page"
            autocomplete="off"
            [maxlength]="maxSource"
            [ngModel]="source()"
            (ngModelChange)="source.set($event)"
          />
        </div>
        <button type="submit" class="btn btn-primary btn-sm" [disabled]="saving() || !canSave()">
          {{ saving() ? 'Saving…' : 'Save rates' }}
        </button>
      </form>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SavingsRatesComponent implements OnInit {
  private readonly repository = inject(GoalRepository);
  private readonly toasts = inject(ToastService);

  readonly rates = input.required<SavingsRateOutputDto[]>();
  /** The bank to fill in first. */
  readonly issuer = input('');
  readonly canWrite = input(true);
  readonly changed = output<void>();

  readonly terms = GOAL_TERMS;
  readonly maxIssuer = TEXT_LIMITS.gicIssuer;
  readonly maxSource = TEXT_LIMITS.rateSource;
  readonly today = isoDay(new Date());
  readonly bankName = signal('');
  readonly date = signal(this.today);
  readonly source = signal('');
  readonly values = signal<Record<number, number | null>>({});
  readonly saving = signal(false);

  readonly banks = computed(() => {
    const byBank = new Map<string, SavingsRateOutputDto[]>();
    for (const rate of this.rates()) {
      byBank.set(rate.issuer, [...(byBank.get(rate.issuer) ?? []), rate]);
    }
    return [...byBank].map(([issuer, rates]) => ({ issuer, rates }));
  });
  private readonly entered = computed(() =>
    this.terms.flatMap((termMonths) => {
      const rate = this.values()[termMonths];
      return rate === null || rate === undefined ? [] : [{ termMonths, rate }];
    }),
  );
  readonly canSave = computed(
    () =>
      this.bankName().trim() !== '' &&
      this.date() !== '' &&
      this.date() <= this.today &&
      this.entered().length > 0 &&
      this.entered().every(({ rate }) => rate >= 0 && rate <= 30),
  );

  protected readonly term = termLabel;
  protected readonly percent = formatRate;
  protected readonly day = (iso: string) => formatDay(iso);

  ngOnInit(): void {
    this.bankName.set(this.issuer() || (this.rates()[0]?.issuer ?? ''));
  }

  set(months: number, rate: number | null): void {
    this.values.update((values) => ({ ...values, [months]: rate }));
  }

  save(): void {
    if (this.saving() || !this.canSave()) return;
    this.saving.set(true);
    this.repository
      .saveRates({
        issuer: this.bankName().trim(),
        effectiveDate: this.date(),
        source: this.source().trim() || null,
        rates: this.entered(),
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.values.set({});
          this.toasts.success(`Saved the rates of ${this.bankName().trim()}`);
          this.changed.emit();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.toasts.error(validationDetail(error, 'Could not save the rates.'));
        },
      });
  }

  remove(rate: SavingsRateOutputDto): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.repository.deleteRate(rate.id).subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.success(`Deleted a rate of ${rate.issuer}`);
        this.changed.emit();
      },
      error: () => {
        this.saving.set(false);
        this.toasts.error('Could not delete the rate.');
        this.changed.emit();
      },
    });
  }
}
