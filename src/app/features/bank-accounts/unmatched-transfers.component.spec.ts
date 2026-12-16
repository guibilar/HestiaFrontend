import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UnmatchedTransfersComponent } from './unmatched-transfers.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { UnmatchedTransfersReport } from '../../core/models/outputs/insights-output-dto';
import { TransactionOutputDto } from '../../core/models/outputs/transaction-output-dto';
import { AccountType } from '../../core/models/enums/account-type';
import { Flow } from '../../core/models/enums/flow';
import { TransactionType } from '../../core/models/enums/transaction-type';

function row(id: string, extra: Partial<TransactionOutputDto> = {}): TransactionOutputDto {
  return {
    id,
    date: '2026-09-10T00:00:00Z',
    amount: 500,
    description: 'INTERNET TRANSFER',
    category: { id: 'c0', name: 'Other', color: '#888' },
    categoryLocked: false,
    transactionType: TransactionType.Debit,
    accountId: 'a1',
    accountName: 'CIBC chequing',
    accountType: AccountType.Chequing,
    flow: Flow.Transfer,
    flowLocked: false,
    budgetId: '',
    ...extra,
  } as TransactionOutputDto;
}

const REPORT: UnmatchedTransfersReport = {
  windowDays: 5,
  checkedCount: 1,
  transfers: [
    {
      transaction: row('t1'),
      recent: false,
      possibleMatch: null,
    },
    {
      transaction: row('t2', {
        amount: 320,
        description: 'PAYMENT CARD',
        date: '2026-09-28T00:00:00Z',
      }),
      recent: true,
      possibleMatch: row('m2', {
        amount: 320,
        description: 'PAYMENT RECEIVED',
        accountName: 'Neo card',
        transactionType: TransactionType.Credit,
        flow: Flow.Refund,
      }),
    },
  ],
};

describe('UnmatchedTransfersComponent', () => {
  let fixture: ComponentFixture<UnmatchedTransfersComponent>;
  let http: HttpTestingController;
  let toasts: ToastService;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent!.replace(/\s+/g, ' ');
  const button = (label: string, index = 0) =>
    Array.from(root().querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => b.textContent!.trim() === label,
    )[index];

  async function flush(report: UnmatchedTransfersReport, includeChecked = false): Promise<void> {
    TestBed.tick();
    http
      .expectOne(`/api/Reports/unmatched-transfers?includeChecked=${includeChecked}`)
      .flush(report);
    await fixture.whenStable();
  }

  async function reloaded(report: UnmatchedTransfersReport, includeChecked = false): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await flush(report, includeChecked);
  }

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [UnmatchedTransfersComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    fixture = TestBed.createComponent(UnmatchedTransfersComponent);
    http = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    await flush(REPORT);
  });

  afterEach(() => http.verify());

  it('lists each transfer with its account, a recent one, and a possible match', () => {
    expect(text()).toContain(
      '2 transfers have no row of the same amount on another account within 5 days',
    );
    expect(text()).toContain('out of CIBC chequing');
    expect(text()).toContain('The other side can still arrive');
    expect(text()).toContain('Maybe “PAYMENT RECEIVED” on Neo card');
    expect(text()).toContain('it counts as refund');
    expect(button('Show the 1 checked')).toBeTruthy();
  });

  it('marks a transfer as checked, and loads the list again', async () => {
    button('OK').click();

    const put = http.expectOne({ method: 'PUT', url: '/api/Transaction/t1/TransferChecked' });
    expect(put.request.body).toEqual({ checked: true });
    put.flush(row('t1', { transferChecked: true }));
    await reloaded({ ...REPORT, checkedCount: 2, transfers: REPORT.transfers!.slice(1) });

    expect(toasts.toasts().map((t) => t.message)).toContain(
      "“INTERNET TRANSFER” is checked: it isn't listed here any more",
    );
    expect(text()).toContain('1 transfer has no row');
  });

  it('makes the possible match a transfer', async () => {
    button('Make it a transfer').click();

    const bulk = http.expectOne({ method: 'POST', url: '/api/Transaction/Bulk' });
    expect(bulk.request.body).toEqual({ transactionIds: ['m2'], flow: Flow.Transfer });
    bulk.flush({ updated: 1, skipped: 0, notes: [] });
    await reloaded({ ...REPORT, transfers: REPORT.transfers!.slice(0, 1) });

    expect(toasts.toasts().map((t) => t.message)).toContain(
      '“PAYMENT RECEIVED” now counts as a transfer',
    );
  });

  it('shows the checked ones on request, each with a way to list it again', async () => {
    button('Show the 1 checked').click();
    await flush(
      {
        ...REPORT,
        transfers: [{ transaction: row('t9', { transferChecked: true }), recent: false }],
      },
      true,
    );

    expect(text()).toContain('Checked');
    button('List again').click();
    const put = http.expectOne({ method: 'PUT', url: '/api/Transaction/t9/TransferChecked' });
    expect(put.request.body).toEqual({ checked: false });
    put.flush(row('t9'));
    await reloaded({ ...REPORT }, true);
  });

  it('hides itself when nothing is unmatched or checked', async () => {
    fixture.componentInstance.refresh();
    await reloaded({ windowDays: 5, transfers: [], checkedCount: 0 });

    expect(root().querySelector('#unmatched')).toBeNull();
  });
});
