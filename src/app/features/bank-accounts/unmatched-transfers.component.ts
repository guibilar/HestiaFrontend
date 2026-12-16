import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ReportsRepository } from '../../core/api/reports-repository';
import { TransactionRepository } from '../../core/api/transaction-repository';
import { Flow } from '../../core/models/enums/flow';
import { TransactionType } from '../../core/models/enums/transaction-type';
import { UnmatchedTransfer } from '../../core/models/outputs/insights-output-dto';
import { TransactionOutputDto } from '../../core/models/outputs/transaction-output-dto';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { FLOW_LABELS } from '../../shared/utils/flow-helper';
import { conflictDetail } from '../../shared/utils/problem-detail';
import { valueOf } from '../../shared/utils/resource-value';

/** Transfers listed before "Show all". */
const SHOWN = 6;

/**
 * Transfers whose other side is missing: no row of the same amount, the other way, on another account, within a few
 * days. The net worth needs no pairing; the list only helps to find a statement not imported yet, or a row that is no
 * transfer. One whose other side is not in Hestia can be marked as checked, and a possible match (a row that fits but
 * isn't counted as a transfer) can be made a transfer.
 */
@Component({
  selector: 'app-unmatched-transfers',
  imports: [DatePipe, MoneyPipe],
  template: `
    @if (report(); as report) {
      @if (rows().length > 0 || (report.checkedCount ?? 0) > 0) {
        <section id="unmatched" class="card mt-3" aria-labelledby="unmatched-title">
          <div class="card-body">
            <h2 id="unmatched-title" class="h6 mb-1">Transfers with no other side</h2>
            <p class="small text-body-secondary mb-3">
              @if (open().length > 0) {
                {{ open().length }} {{ open().length === 1 ? 'transfer has' : 'transfers have' }} no
                row of the same amount on another account within {{ report.windowDays }} days.
              } @else {
                Every transfer has its other side.
              }
              A statement can be missing, or the row is not a transfer. Your net worth is right once
              both accounts have their rows.
            </p>
            @if (rows().length > 0) {
              <ul class="list-group list-group-flush">
                @for (row of shown(); track row.transaction.id) {
                  <li class="list-group-item px-0 d-flex flex-wrap align-items-center gap-2">
                    <div class="flex-grow-1 unmatched-text">
                      <div class="fw-medium text-truncate" [title]="row.transaction.description">
                        {{ row.transaction.description }}
                      </div>
                      <div class="small text-body-secondary">
                        {{ row.transaction.date | date: 'mediumDate' : 'UTC' }} ·
                        {{ direction(row.transaction) }} {{ row.transaction.accountName }} ·
                        {{ row.transaction.amount | money }}
                        @if (row.recent) {
                          · <span class="badge text-bg-light">The other side can still arrive</span>
                        }
                        @if (row.transaction.transferChecked) {
                          · <span class="badge text-bg-secondary">Checked</span>
                        }
                      </div>
                      @if (row.possibleMatch; as match) {
                        <div class="small mt-1">
                          Maybe “{{ match.description }}” on {{ match.accountName }},
                          {{ match.date | date: 'mediumDate' : 'UTC' }}: it counts as
                          {{ flowLabel(match.flow) }}.
                        </div>
                      }
                    </div>
                    @if (canWrite()) {
                      <div class="d-flex gap-2">
                        @if (row.possibleMatch; as match) {
                          <button
                            type="button"
                            class="btn btn-outline-primary btn-sm"
                            [disabled]="busy() !== null"
                            (click)="makeTransfer(match)"
                          >
                            Make it a transfer
                          </button>
                        }
                        @if (row.transaction.transferChecked) {
                          <button
                            type="button"
                            class="btn btn-outline-secondary btn-sm"
                            [disabled]="busy() !== null"
                            (click)="setChecked(row, false)"
                          >
                            List again
                          </button>
                        } @else {
                          <button
                            type="button"
                            class="btn btn-outline-secondary btn-sm"
                            title="Its other side is not in Hestia, and that is right"
                            [disabled]="busy() !== null"
                            (click)="setChecked(row, true)"
                          >
                            OK
                          </button>
                        }
                      </div>
                    }
                  </li>
                }
              </ul>
            }
            <div class="d-flex flex-wrap gap-3">
              @if (rows().length > shown().length) {
                <button type="button" class="btn btn-link btn-sm px-0" (click)="showAll.set(true)">
                  Show all {{ rows().length }}
                </button>
              }
              @if ((report.checkedCount ?? 0) > 0) {
                <button
                  type="button"
                  class="btn btn-link btn-sm px-0"
                  (click)="includeChecked.set(!includeChecked())"
                >
                  {{ includeChecked() ? 'Hide' : 'Show' }} the {{ report.checkedCount }} checked
                </button>
              }
            </div>
          </div>
        </section>
      }
    }
  `,
  styles: `
    .unmatched-text {
      min-width: 12rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnmatchedTransfersComponent {
  /** A read-only user sees the list without the actions. */
  protected readonly canWrite = inject(AuthService).canWrite;
  private readonly reports = inject(ReportsRepository);
  private readonly transactions = inject(TransactionRepository);
  private readonly toasts = inject(ToastService);

  readonly includeChecked = signal(false);
  readonly unmatched = rxResource({
    params: () => this.includeChecked(),
    stream: ({ params }) => this.reports.getUnmatchedTransfers(params),
  });
  readonly report = computed(() => valueOf(this.unmatched));
  readonly rows = computed(() => this.report()?.transfers ?? []);
  /** The ones not marked as checked. */
  readonly open = computed(() => this.rows().filter((r) => !r.transaction.transferChecked));
  readonly showAll = signal(false);
  readonly shown = computed(() => (this.showAll() ? this.rows() : this.rows().slice(0, SHOWN)));
  /** The transaction being changed. */
  readonly busy = signal<string | null>(null);

  /** Loads the list again: a statement imported or a balance changed elsewhere on the page. */
  refresh(): void {
    this.unmatched.reload();
  }

  direction(transaction: TransactionOutputDto): string {
    return transaction.transactionType === TransactionType.Credit ? 'into' : 'out of';
  }

  flowLabel(flow: Flow): string {
    return FLOW_LABELS[flow].toLowerCase();
  }

  setChecked(row: UnmatchedTransfer, checked: boolean): void {
    this.run(
      row.transaction.id,
      this.transactions.setTransferChecked(row.transaction.id, checked),
      checked
        ? `“${row.transaction.description}” is checked: it isn't listed here any more`
        : `“${row.transaction.description}” is listed again`,
      'Could not change the transfer.',
    );
  }

  makeTransfer(match: TransactionOutputDto): void {
    this.run(
      match.id,
      this.transactions.bulkUpdate({ transactionIds: [match.id], flow: Flow.Transfer }),
      `“${match.description}” now counts as a transfer`,
      `Could not make “${match.description}” a transfer.`,
    );
  }

  private run(id: string, call: Observable<unknown>, success: string, failure: string): void {
    if (this.busy()) return;
    this.busy.set(id);
    call.subscribe({
      next: () => {
        this.busy.set(null);
        this.toasts.success(success);
        this.unmatched.reload();
      },
      error: (error: unknown) => {
        this.busy.set(null);
        this.toasts.error(conflictDetail(error, failure));
        this.unmatched.reload();
      },
    });
  }
}
