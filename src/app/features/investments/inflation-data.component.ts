import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { InflationRepository } from '../../core/api/inflation-repository';
import { InflationReport, PriceIndexMonth } from '../../core/models/outputs/inflation-output-dto';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { conflictDetail, validationDetail } from '../../shared/utils/problem-detail';

/** "2026-10-01" as "October 2026". */
export function formatMonth(iso: string): string {
  const [year, month] = iso.split('-').map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

/** The month of a local day: "2026-12". Not by UTC: on the evening of the last day, UTC is next month. */
export function localMonth(day: Date): string {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}`;
}

/** "170.0": the CPI with 1 decimal, as Statistics Canada shows it. */
export function formatIndex(value: number): string {
  return value.toFixed(1);
}

/** "3.0%"; "–" without a value. */
export function formatAnnualRate(rate: number | null): string {
  return rate === null ? '–' : `${rate.toFixed(1)}%`;
}

/** How many months of the bank show: the last two years. */
const SHOWN_MONTHS = 24;

/**
 * The CPI of Canada that the real returns use: the last read of the Bank of Canada, a read now, the months entered by
 * hand (for a month that the bank has not published, or before 1995), and the last months.
 */
@Component({
  selector: 'app-inflation-data',
  imports: [FormsModule, ErrorStateComponent, SkeletonComponent],
  template: `
    @if (inflation.error() && !report()) {
      <app-error-state message="Could not load the inflation data." (retry)="inflation.reload()" />
    } @else if (report(); as report) {
      <p class="small mb-2">
        The total Consumer Price Index of Canada (Statistics Canada, 2002 = 100), from the
        {{ report.source }} (series {{ report.series }}). The server reads it each day.
      </p>
      <dl class="row small mb-2">
        <dt class="col-6 fw-normal text-body-secondary">Last month</dt>
        <dd class="col-6 mb-1" data-testid="last-month">
          {{ report.lastMonth ? month(report.lastMonth) : 'None' }}
        </dd>
        <dt class="col-6 fw-normal text-body-secondary">Inflation of 12 months</dt>
        <dd class="col-6 mb-1" data-testid="annual-rate">
          {{ rate(report.annualRate) }}
        </dd>
        <dt class="col-6 fw-normal text-body-secondary">Last read</dt>
        <dd class="col-6 mb-1" data-testid="last-read">
          {{ report.lastRefresh ? time(report.lastRefresh) : 'Not since the server started' }}
        </dd>
      </dl>
      @if (report.lastError) {
        <div class="alert alert-warning small py-2" role="alert" data-testid="read-error">
          The last read failed: {{ report.lastError }} The months below stay.
        </div>
      }
      @if (canWrite()) {
        <button
          type="button"
          class="btn btn-outline-secondary btn-sm mb-3"
          [disabled]="busy()"
          (click)="refresh()"
        >
          {{ refreshing() ? 'Reading…' : 'Read the Bank of Canada now' }}
        </button>

        <form class="mb-3" (ngSubmit)="add()" aria-labelledby="inflation-add-title">
          <h3 class="h6" id="inflation-add-title">Add a month by hand</h3>
          <p class="small text-body-secondary mb-2">
            For a month that the bank has not published yet, or a month before 1995. The value of
            the bank replaces it when the bank publishes the month.
          </p>
          <div class="d-flex flex-wrap align-items-end gap-2">
            <div>
              <label class="form-label small mb-1" for="inflation-month">Month</label>
              <input
                id="inflation-month"
                class="form-control form-control-sm"
                type="month"
                name="month"
                min="1900-01"
                [max]="thisMonth"
                required
                [(ngModel)]="newMonth"
              />
            </div>
            <div>
              <label class="form-label small mb-1" for="inflation-value">CPI (2002 = 100)</label>
              <input
                id="inflation-value"
                class="form-control form-control-sm"
                type="number"
                name="value"
                min="1"
                max="10000"
                step="0.1"
                required
                [(ngModel)]="newValue"
              />
            </div>
            <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy() || !canAdd()">
              Add
            </button>
          </div>
        </form>
      }

      @if (manual().length > 0) {
        <h3 class="h6">Entered by hand</h3>
        <ul class="list-unstyled small mb-3" aria-label="Months entered by hand">
          @for (row of manual(); track row.month) {
            <li class="d-flex align-items-center gap-2 py-1">
              <span class="flex-grow-1">{{ month(row.month) }}</span>
              <span>{{ index(row.value) }}</span>
              @if (canWrite()) {
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0 text-danger"
                  [attr.aria-label]="'Delete the CPI of ' + month(row.month)"
                  [disabled]="busy()"
                  (click)="remove(row)"
                >
                  Delete
                </button>
              }
            </li>
          }
        </ul>
      }

      @if (recent().length > 0) {
        <table class="table table-sm small mb-0">
          <caption class="caption-top">
            The last months
          </caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col" class="text-end">CPI</th>
              <th scope="col" class="text-end">12 months</th>
            </tr>
          </thead>
          <tbody>
            @for (row of recent(); track row.month) {
              <tr>
                <th scope="row" class="fw-normal">
                  {{ month(row.month) }}
                  @if (row.manual) {
                    <span class="text-body-secondary">(by hand)</span>
                  }
                </th>
                <td class="text-end">{{ index(row.value) }}</td>
                <td class="text-end">{{ rate(row.annualRate) }}</td>
              </tr>
            }
          </tbody>
        </table>
      } @else {
        <p class="small text-body-secondary mb-0">No months yet.</p>
      }
    } @else {
      <app-skeleton [lines]="4" />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InflationDataComponent {
  private readonly repository = inject(InflationRepository);
  private readonly toasts = inject(ToastService);

  /** False for the read-only user: no read, no changes. */
  readonly canWrite = input(true);
  /** The months changed: the returns are to load again. */
  readonly changed = output<void>();

  readonly inflation = rxResource({ stream: () => this.repository.get() });
  /** The report of the last read, when it is newer than the one that was loaded. */
  private readonly fresh = signal<InflationReport | null>(null);
  readonly report = computed(() => this.fresh() ?? this.inflation.value() ?? null);
  readonly manual = computed(() => (this.report()?.months ?? []).filter((m) => m.manual));
  readonly recent = computed(() => (this.report()?.months ?? []).slice(0, SHOWN_MONTHS));

  readonly refreshing = signal(false);
  readonly saving = signal(false);
  readonly busy = computed(() => this.refreshing() || this.saving());
  /** The last month that can be entered: this month, "2026-12". */
  readonly thisMonth = localMonth(new Date());
  /** "2026-11", from the month field. */
  newMonth = '';
  newValue: number | null = null;

  protected readonly month = formatMonth;
  protected readonly index = formatIndex;
  protected readonly rate = formatAnnualRate;

  canAdd(): boolean {
    return (
      /^\d{4}-\d{2}$/.test(this.newMonth) &&
      this.newMonth >= '1900-01' &&
      this.newMonth <= this.thisMonth &&
      this.newValue !== null &&
      this.newValue >= 1 &&
      this.newValue <= 10000
    );
  }

  refresh(): void {
    this.refreshing.set(true);
    this.repository.refresh().subscribe({
      next: (report) => {
        this.refreshing.set(false);
        this.fresh.set(report);
        if (report.lastError) {
          this.toasts.error('Could not read the Bank of Canada.');
        } else {
          this.toasts.success(`The CPI is up to date, to ${formatMonth(report.lastMonth ?? '')}.`);
          this.changed.emit();
        }
      },
      error: () => {
        this.refreshing.set(false);
        this.toasts.error('Could not read the Bank of Canada.');
      },
    });
  }

  add(): void {
    if (!this.canAdd() || this.busy()) return;
    const month = `${this.newMonth}-01`;
    this.saving.set(true);
    this.repository.set(month, this.newValue!).subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.success(`Added the CPI of ${formatMonth(month)}.`);
        this.newMonth = '';
        this.newValue = null;
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toasts.error(
          conflictDetail(error, validationDetail(error, 'Could not add the CPI of the month.')),
        );
      },
    });
  }

  remove(row: PriceIndexMonth): void {
    this.saving.set(true);
    this.repository.delete(row.month).subscribe({
      next: () => {
        this.saving.set(false);
        this.toasts.success(`Deleted the CPI of ${formatMonth(row.month)}.`);
        this.reload();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toasts.error(conflictDetail(error, 'Could not delete the CPI of the month.'));
        this.reload();
      },
    });
  }

  protected time(iso: string): string {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  }

  private reload(): void {
    this.fresh.set(null);
    this.inflation.reload();
    this.changed.emit();
  }
}
