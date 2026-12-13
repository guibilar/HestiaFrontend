import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { GicRepository } from '../../core/api/gic-repository';
import { GicStatus } from '../../core/models/enums/gic';
import { ErrorStateComponent } from '../../shared/ui/error-state/error-state.component';
import { ModalComponent } from '../../shared/ui/modal/modal.component';
import { SkeletonComponent } from '../../shared/ui/skeleton/skeleton.component';
import { keptValueOf } from '../../shared/utils/resource-value';
import { InflationDataComponent, formatMonth } from './inflation-data.component';

/** "4.25%", "-0.26%"; "–" without a value. */
export function formatReturn(rate: number | null): string {
  return rate === null ? '–' : `${rate.toFixed(2)}%`;
}

/**
 * What the GICs earned a year (XIRR), before and after inflation: all together, then each GIC. The inflation is the
 * CPI of Canada from the Bank of Canada; a dialog shows its months and takes a month that the bank has not published.
 */
@Component({
  selector: 'app-gic-returns',
  imports: [ErrorStateComponent, InflationDataComponent, ModalComponent, SkeletonComponent],
  template: `
    <div class="card mb-3">
      <div class="card-body">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
          <h2 class="h6 mb-0">Return after inflation</h2>
          <button type="button" class="btn btn-link btn-sm p-0" (click)="showData.set(true)">
            Inflation data
          </button>
        </div>
        @if (returns.error()) {
          <app-error-state message="Could not load the returns." (retry)="returns.reload()" />
        } @else if (report(); as report) {
          @if (report.total; as total) {
            <div class="row g-2 mb-2" [class.is-reloading]="returns.isLoading()">
              <div class="col-4">
                <div class="small text-body-secondary">Return a year</div>
                <div class="fw-semibold" data-testid="nominal">{{ rate(total.nominal) }}</div>
              </div>
              <div class="col-4">
                <div class="small text-body-secondary">Inflation</div>
                <div class="fw-semibold" data-testid="inflation">{{ rate(total.inflation) }}</div>
              </div>
              <div class="col-4">
                <div class="small text-body-secondary">After inflation</div>
                <div
                  class="fw-semibold"
                  data-testid="real"
                  [class.text-danger-emphasis]="(total.real ?? 0) < 0"
                  [class.text-success-emphasis]="(total.real ?? 0) > 0"
                >
                  {{ rate(total.real) }}
                </div>
              </div>
            </div>
            <ul class="list-unstyled small mb-2" aria-label="Return of each GIC">
              @for (line of report.gics; track line.gicId) {
                <li class="d-flex align-items-center gap-2 py-1">
                  <span class="flex-grow-1 min-w-0 text-truncate">
                    {{ line.issuer }} · {{ line.accountName }}
                    @if (line.status === Status.Matured) {
                      <span class="badge rounded-pill bg-secondary-subtle text-secondary-emphasis"
                        >Matured</span
                      >
                    }
                  </span>
                  @if (line.nominal === null) {
                    <span class="text-nowrap text-body-secondary">Too new</span>
                  } @else {
                    <span
                      class="text-nowrap"
                      [attr.aria-label]="
                        rate(line.nominal) + ' a year, ' + rate(line.real) + ' after inflation'
                      "
                    >
                      {{ rate(line.nominal) }}
                      <span class="text-body-secondary">→ {{ rate(line.real) }}</span>
                    </span>
                  }
                </li>
              }
            </ul>
            <p class="small text-body-secondary mb-0">
              The return a year of the money in and out, and what it buys after inflation.
              @if (report.inflationTo; as last) {
                Inflation: the CPI of Canada from the Bank of Canada, to {{ month(last) }}. Later
                months use that value.
              } @else {
                No inflation data yet: open "Inflation data" to read it from the Bank of Canada.
              }
            </p>
          } @else {
            <p class="small text-body-secondary mb-0">The return shows when a GIC has started.</p>
          }
        } @else {
          <app-skeleton [lines]="3" />
        }
      </div>
    </div>

    @if (showData()) {
      <app-modal title="Inflation data" (closed)="showData.set(false)">
        <app-inflation-data [canWrite]="canWrite()" (changed)="returns.reload()" />
      </app-modal>
    }
  `,
  styles: `
    .is-reloading {
      opacity: 0.55;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GicReturnsComponent {
  private readonly repository = inject(GicRepository);

  /** A new value loads the returns again: the page changes it when a GIC changes. */
  readonly version = input(0);
  /** False for the read-only user: the dialog then only shows the data. */
  readonly canWrite = input(true);

  readonly showData = signal(false);
  readonly returns = rxResource({
    params: () => ({ version: this.version() }),
    stream: () => this.repository.getReturns(),
  });
  readonly report = keptValueOf(this.returns);

  protected readonly Status = GicStatus;
  protected readonly rate = formatReturn;
  protected readonly month = formatMonth;
}
