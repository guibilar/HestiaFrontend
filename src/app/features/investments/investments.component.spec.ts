import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { GicInterest, GicKind, GicStatus } from '../../core/models/enums/gic';
import { isoDay } from '../../shared/utils/date-presets';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import {
  GicEvent,
  GicInsuranceReport,
  GicLadderReport,
  GicOutputDto,
  GicReturnsReport,
  GicTaxReport,
} from '../../core/models/outputs/gic-output-dto';
import { GicEventKind } from '../../core/models/enums/gic';
import { TaskSummaryDto } from '../../core/models/outputs/task-output-dto';
import { testTaskSummary } from '../../testing/test-tasks';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { gic } from './gic.fixture';
import { InvestmentsComponent, cashOutDays, reminderDay } from './investments.component';

const active = gic();
const upcoming = gic({
  id: 'g2',
  accountName: 'Brokerage',
  plan: RegisteredPlan.None,
  issuer: 'Oaken',
  rate: 4.25,
  principal: 2000,
  startDate: '2026-11-01',
  maturityDate: '2027-11-01',
  interest: GicInterest.Simple,
  cashable: true,
  status: GicStatus.Upcoming,
  termDays: 365,
  daysToMaturity: 365,
  value: 2000,
  interestEarned: 0,
  maturityValue: 2085,
  totalInterest: 85,
});
const matured = gic({
  id: 'g3',
  issuer: 'Old Bank',
  rate: 2,
  principal: 1000,
  startDate: '2025-01-01',
  maturityDate: '2026-01-01',
  status: GicStatus.Matured,
  termDays: 365,
  daysToMaturity: 0,
  value: 1020,
  maturityValue: 1020,
  totalInterest: 20,
});

const ladder: GicLadderReport = {
  asOf: '2026-10-15',
  count: 2,
  totalPrincipal: 12000,
  totalValue: 12393.15,
  totalMaturityValue: 13661.25,
  totalInterest: 1661.25,
  averageRate: 4.875,
  averageDaysToMaturity: 735,
  nextMaturity: upcoming,
  rungs: [upcoming, active],
  years: [
    { year: 2027, count: 1, principal: 2000, maturityValue: 2085 },
    { year: 2028, count: 0, principal: 0, maturityValue: 0 },
    { year: 2029, count: 1, principal: 10000, maturityValue: 11576.25 },
  ],
};

const empty: GicLadderReport = {
  asOf: '2026-10-15',
  count: 0,
  totalPrincipal: 0,
  totalValue: 0,
  totalMaturityValue: 0,
  totalInterest: 0,
  averageRate: null,
  averageDaysToMaturity: null,
  nextMaturity: null,
  rungs: [],
  years: [],
};

const EVENTS = '/api/Reports/gic-events';
const INSURANCE = '/api/Reports/gic-insurance';
const noInsurance: GicInsuranceReport = { limit: 100000, groups: [] };
/** The tax card: one request each time it loads. */
const isTax = (request: HttpRequest<unknown>) => request.url === '/api/Reports/gic-tax';
/** The returns card: one request each time it loads. */
const isReturns = (request: HttpRequest<unknown>) => request.url === '/api/Reports/gic-returns';
const noReturns: GicReturnsReport = {
  asOf: '2026-10-15',
  inflationTo: null,
  total: null,
  gics: [],
};
const noTax = (year: number): GicTaxReport => ({
  year,
  taxableInterest: 0,
  shelteredInterest: 0,
  gics: [],
});
/** The open tasks about GICs. */
const isTasks = (request: HttpRequest<unknown>) =>
  request.url === '/api/tasks/open-with-link' && request.params.get('kind') === 'Money.Gic';

describe('InvestmentsComponent', () => {
  let fixture: ComponentFixture<InvestmentsComponent>;
  let http: HttpTestingController;
  let canWrite: boolean;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = (el: Element) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim();

  async function load(
    report: GicLadderReport,
    gics: GicOutputDto[],
    events: GicEvent[] = [],
    tasks: TaskSummaryDto[] = [],
    insurance: GicInsuranceReport = noInsurance,
  ): Promise<void> {
    TestBed.configureTestingModule({
      imports: [InvestmentsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AuthService, useValue: { canWrite: () => canWrite, user: signal(null) } },
      ],
    });
    if (startUrl) await TestBed.inject(Router).navigateByUrl(startUrl);
    fixture = TestBed.createComponent(InvestmentsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/Reports/gic-ladder').flush(report);
    http.expectOne('/api/Gics').flush(gics);
    http.expectOne('/api/Accounts').flush([]);
    http.expectOne(EVENTS).flush(events);
    http.expectOne(isTasks).flush(tasks);
    http.expectOne(INSURANCE).flush(insurance);
    await stable();
  }

  /** Opens a report below the GICs, and answers its request. */
  async function openReport(id: string): Promise<void> {
    root().querySelector<HTMLButtonElement>(`[data-report="${id}"]`)!.click();
    TestBed.tick();
    await stable();
  }

  /** The address of the page, with its query. */
  let startUrl = '';
  beforeEach(() => {
    canWrite = true;
    startUrl = '';
  });

  /** Answers the requests of a reload of the page. */
  async function flushReload(gics: GicOutputDto[]): Promise<void> {
    TestBed.tick();
    const live = (url: string | ((r: HttpRequest<unknown>) => boolean)) =>
      http.match(url).filter((r) => !r.cancelled);
    live('/api/Reports/gic-ladder').forEach((r) => r.flush(ladder));
    live('/api/Gics').forEach((r) => r.flush(gics));
    live(EVENTS).forEach((r) => r.flush([]));
    live(isTasks).forEach((r) => r.flush([]));
    live(INSURANCE).forEach((r) => r.flush(noInsurance));
    await stable();
  }
  /** Answers the tax card (it asks once the list is there), then waits for the page. */
  async function stable(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      TestBed.tick();
      flushTax();
      await new Promise((resolve) => setTimeout(resolve));
    }
    await fixture.whenStable();
  }

  /** Answers each request of the tax card and of the returns card that is open. */
  function flushTax(): void {
    for (const request of http.match(isTax).filter((r) => !r.cancelled)) {
      request.flush(noTax(Number(request.request.params.get('year'))));
    }
    for (const request of http.match(isReturns).filter((r) => !r.cancelled)) {
      request.flush(noReturns);
    }
  }

  afterEach(() => {
    TestBed.tick();
    flushTax();
    http.verify();
  });

  it('shows the totals, the next maturity, and each GIC, the matured ones last', async () => {
    await load(ladder, [matured, upcoming, active]);

    expect(Array.from(root().querySelectorAll('app-stat-card')).map(text)).toEqual([
      'Worth today $12,393.15 $12,000.00 invested',
      'At maturity $13,661.25 $1,661.25 of interest in total',
      'Average rate 4.875% 2 years to maturity on average',
      'Next maturity Nov 1, 2027 Oaken · $2,085.00',
    ]);
    expect(Array.from(root().querySelectorAll('[aria-label="GICs"] li')).map(text)).toEqual([
      'Oaken · 4.25% Not started Brokerage · Simple, paid at maturity · Nov 1, 2026 to Nov 1, 2027 · Cashable Documents $2,000.00 $2,085.00 in 1 year',
      'EQ Bank · 5% TFSA EQ TFSA · Compounded yearly · Jan 1, 2026 to Jan 1, 2029 Remind me Documents $10,393.15 $11,576.25 in 2 years 3 months',
      'Old Bank · 2% TFSAMatured EQ TFSA · Compounded yearly · Jan 1, 2025 to Jan 1, 2026 Renew Documents $1,020.00 Paid $20.00 of interest',
    ]);
    // 287 of 1,096 days are over.
    expect(root().querySelector('.gic-progress')!.getAttribute('aria-valuenow')).toBe('26');
    // The reports are closed at first.
    expect(root().querySelectorAll('canvas').length).toBe(1);
    await openReport('years');
    expect(root().textContent).toContain('Nothing matures in 2028.');
    expect(root().querySelectorAll('canvas').length).toBe(2);
  });

  it('shows a note on its own line, with all of it in the tooltip', async () => {
    const note = 'Renews by itself; call 30 days before. '.repeat(10).trim();
    await load(ladder, [gic({ note })]);

    const line = root().querySelector<HTMLElement>('.gic-note')!;
    expect(line.textContent?.trim()).toBe(note);
    expect(line.title).toBe(note);
    expect(text(root().querySelector('[aria-label="GICs"] li .text-body-secondary')!)).toBe(
      'EQ TFSA · Compounded yearly · Jan 1, 2026 to Jan 1, 2029',
    );
  });

  it('says where to start when there are no GICs', async () => {
    await load(empty, []);

    expect(root().textContent).toContain('No GICs yet.');
    expect(root().querySelector('app-stat-card')).toBeNull();
    expect(root().querySelector('canvas')).toBeNull();
  });

  it('does not say "No GICs yet." while the list is still on its way', async () => {
    TestBed.configureTestingModule({
      imports: [InvestmentsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    fixture = TestBed.createComponent(InvestmentsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/Reports/gic-ladder').flush(ladder);
    http.expectOne('/api/Accounts').flush([]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    const list = http.expectOne('/api/Gics');
    // Not whenStable: the list request is still open. A turn of the event loop lets the report arrive.
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();

    expect(root().textContent).not.toContain('No GICs yet.');
    expect(root().querySelector('app-skeleton')).not.toBeNull();

    list.flush([active]);
    await stable();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('shows only the list when every GIC is matured', async () => {
    await load(empty, [matured]);

    expect(root().querySelector('app-stat-card')).toBeNull();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('gives a read-only user the ladder planner and the inflation data, and no add, edit, or delete', async () => {
    canWrite = false;
    await load(ladder, [upcoming, active]);

    await openReport('returns');
    const buttons = Array.from(root().querySelectorAll('button:not([data-report])')).map(text);
    // The documents of each GIC can be read.
    expect(buttons).toEqual(['Plan a ladder', 'Documents', 'Documents', 'Inflation data']);
  });

  it('adds a GIC and loads the page again', async () => {
    await load(empty, []);
    const component = fixture.componentInstance;
    component.editing.set(null);

    component.onFormSubmit({
      accountId: 'a1',
      issuer: 'EQ Bank',
      principal: 10000,
      rate: 5,
      startDate: '2026-01-01',
      maturityDate: '2029-01-01',
      interest: GicInterest.CompoundAnnually,
      cashable: false,
    });
    http.expectOne({ method: 'POST', url: '/api/Gics' }).flush(active);
    TestBed.tick();

    expect(component.editing()).toBeUndefined();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Added the GIC of EQ Bank');
    http.expectOne('/api/Reports/gic-ladder').flush(ladder);
    http.expectOne('/api/Gics').flush([active]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    await stable();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('closes the form and loads again when the GIC that it edits is gone', async () => {
    await load(ladder, [upcoming, active]);
    const component = fixture.componentInstance;
    component.editing.set(upcoming);

    component.onFormSubmit({
      accountId: 'a1',
      issuer: 'Oaken',
      principal: 2000,
      rate: 5,
      startDate: '2026-11-01',
      maturityDate: '2027-11-01',
      interest: GicInterest.Simple,
      cashable: true,
    });
    http
      .expectOne({ method: 'PUT', url: '/api/Gics/g2' })
      .flush(null, { status: 404, statusText: 'Not Found' });
    TestBed.tick();

    expect(component.editing()).toBeUndefined();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe(
      'The GIC of Oaken does not exist any more.',
    );
    http.expectOne('/api/Reports/gic-ladder').flush(ladder);
    http.expectOne('/api/Gics').flush([active]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    await stable();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('deletes a GIC after the confirmation', async () => {
    await load(ladder, [upcoming, active]);
    const component = fixture.componentInstance;

    component.deleting.set(upcoming);
    component.confirmDelete();
    http.expectOne({ method: 'DELETE', url: '/api/Gics/g2' }).flush(null);
    TestBed.tick();

    http.expectOne('/api/Reports/gic-ladder').flush(ladder);
    http.expectOne('/api/Gics').flush([active]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    await stable();
    expect(component.deleting()).toBeNull();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe('Deleted the GIC of Oaken');
  });

  it('says so when the GICs cannot be loaded', async () => {
    TestBed.configureTestingModule({
      imports: [InvestmentsComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    fixture = TestBed.createComponent(InvestmentsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/Reports/gic-ladder').flush(null, { status: 500, statusText: 'Error' });
    http.expectOne('/api/Gics').flush([]);
    http.expectOne('/api/Accounts').flush([]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    await stable();

    expect(root().textContent).toContain('Could not load your GICs.');
  });

  it('lists the coming payments with their amounts, and hides the card without one', async () => {
    const event = (
      date: string,
      kind: GicEventKind,
      amount: number,
      issuer = 'Oaken',
    ): GicEvent => ({
      gicId: 'g1',
      issuer,
      accountId: 'a1',
      accountName: 'EQ TFSA',
      date,
      kind,
      amount,
    });
    await load(
      ladder,
      [active],
      [
        event('2026-11-15', GicEventKind.InterestPayment, 50),
        event('2026-11-20', GicEventKind.Maturity, 11576.25, 'EQ Bank'),
        event('2026-12-15', GicEventKind.InterestPayment, 50),
        event('2027-01-15', GicEventKind.InterestPayment, 50),
        event('2027-02-15', GicEventKind.InterestPayment, 50),
        event('2027-03-15', GicEventKind.Maturity, 12050.1),
      ],
    );

    expect(root().querySelector('app-gic-payments')).toBeNull();
    await openReport('payments');
    const card = root().querySelector('app-gic-payments')!;
    expect(text(card.querySelector('p')!)).toBe('$23,826.35 comes back in the next twelve months');
    const rows = () =>
      Array.from(card.querySelectorAll('[aria-label="Coming payments"] li')).map(text);
    expect(rows()).toEqual([
      'Oaken Interest · Nov 15, 2026 · EQ TFSA $50.00',
      'EQ Bank Matures · Nov 20, 2026 · EQ TFSA $11,576.25',
      'Oaken Interest · Dec 15, 2026 · EQ TFSA $50.00',
      'Oaken Interest · Jan 15, 2027 · EQ TFSA $50.00',
      'Oaken Interest · Feb 15, 2027 · EQ TFSA $50.00',
    ]);

    const more = card.querySelector<HTMLButtonElement>('button')!;
    expect(text(more)).toBe('Show all 6');
    more.click();
    await stable();
    expect(rows()).toHaveLength(6);
    expect(rows()[5]).toBe('Oaken Matures · Mar 15, 2027 · EQ TFSA $12,050.10');
    expect(text(more)).toBe('Show fewer');
    expect(more.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows no payments card when nothing is paid in the next twelve months', async () => {
    await load(ladder, [active]);

    expect(root().querySelector('[data-report="payments"]')).toBeNull();
  });

  it('offers a renewal and a reminder, and shows the ones that exist', async () => {
    const renewed = gic({ id: 'g4', issuer: 'Tangerine', renewedToId: 'g2' });
    const reminder = testTaskSummary({
      id: 't1',
      dueOn: '2028-12-25',
      links: [{ id: 'l1', kind: 'Money.Gic', targetId: 'g1', createdAt: '2026-10-10T15:00:00Z' }],
    });
    const renewal = { ...upcoming, renewedFromId: 'g4' };
    const stale = testTaskSummary({
      id: 't2',
      dueOn: '2028-12-20',
      links: [{ id: 'l2', kind: 'Money.Gic', targetId: 'g4', createdAt: '2026-10-10T15:00:00Z' }],
    });
    const soon = gic({ id: 'g5', issuer: 'Soon', daysToMaturity: 90 });
    const notYet = gic({ id: 'g6', issuer: 'Not yet', daysToMaturity: 91 });
    await load(ladder, [renewal, active, renewed, soon, notYet, matured], [], [stale, reminder]);
    const rows = [...root().querySelectorAll('[aria-label="GICs"] li')];
    // Each GIC has "Documents" last: the other actions come first.
    const actions = (row: Element) =>
      [...row.querySelectorAll('.gic-actions button, .gic-actions a')]
        .map(text)
        .filter((action) => action !== 'Documents');

    // Not bought yet: nothing to decide.
    expect(actions(rows[0])).toEqual([]);
    // Active with a reminder: the link to its task takes the place of "Remind me". Its maturity is years away,
    // so it cannot be renewed yet.
    expect(actions(rows[1])).toEqual(['Reminder on Dec 25, 2028']);
    expect(rows[1].querySelector('.gic-actions a')?.getAttribute('href')).toBe('/tasks/t1');
    // Renewed: the decision is made. Its renewal has a badge.
    expect(text(rows[0])).toContain('Oaken · 4.25% RenewalNot started');
    // A reminder that is still open stays in view, so it can be closed.
    expect(actions(rows[2])).toEqual(['Reminder on Dec 20, 2028']);
    expect(rows[1].querySelector('.gic-actions a')!.getAttribute('aria-label')).toBe(
      'Reminder on Dec 25, 2028 for the GIC of EQ Bank',
    );
    expect(text(rows[2].querySelector('[data-testid="renewed-to"]')!)).toBe(
      'Renewed: Oaken at 4.25% from Nov 1, 2026',
    );
    // Matured without a renewal: the decision is due now, so no reminder.
    expect(actions(rows[5])).toEqual(['Renew']);
    // From 90 days before the maturity a GIC can be renewed.
    expect(actions(rows[3])).toEqual(['Renew', 'Remind me']);
    expect(actions(rows[4])).toEqual(['Remind me']);
  });

  it('hides the reminders when the tasks do not load, and all actions from a read-only user', async () => {
    canWrite = false;
    const reminder = testTaskSummary({
      id: 't1',
      links: [{ id: 'l1', kind: 'Money.Gic', targetId: 'g1', createdAt: '2026-10-10T15:00:00Z' }],
    });
    await load(ladder, [active, matured], [], [reminder]);

    // A read-only user sees the reminder that exists, and nothing to click but its link and the documents.
    expect([...root().querySelectorAll('.gic-actions button')].map(text)).toEqual([
      'Documents',
      'Documents',
    ]);
    expect([...root().querySelectorAll('.gic-actions a')].map(text)).toEqual([
      `Reminder on ${fixture.componentInstance.day(reminder.dueOn!)}`,
    ]);
  });

  it('adds a reminder task a week before the maturity, linked to the GIC', async () => {
    await load(ladder, [active]);
    const button = [...root().querySelectorAll<HTMLButtonElement>('.gic-actions button')].find(
      (b) => text(b) === 'Remind me',
    )!;

    button.click();
    const request = http.expectOne({ method: 'POST', url: '/api/tasks' });
    expect(request.request.body).toEqual({
      title: 'Renew or cash out the EQ Bank GIC',
      notes:
        'It matures on Jan 1, 2029 in EQ TFSA. Compare rates, then renew it or take the money.',
      dueOn: '2028-12-25',
      tags: [],
      repeat: null,
      links: [{ kind: 'Money.Gic', targetId: 'g1' }],
    });
    request.flush({});
    TestBed.tick();

    expect(TestBed.inject(ToastService).toasts()[0].message).toBe(
      'Added a reminder for Dec 25, 2028 to Tasks',
    );
    // Only the tasks load again.
    http.expectOne(isTasks).flush([]);
    await stable();
  });

  it('renews a GIC and loads the page again', async () => {
    const active = gic({ daysToMaturity: 30 });
    await load(ladder, [active]);
    const component = fixture.componentInstance;
    [...root().querySelectorAll<HTMLButtonElement>('.gic-actions button')]
      .find((b) => text(b) === 'Renew')!
      .click();
    expect(component.renewing()).toBe(active);

    component.onRenewSubmit({
      accountId: 'a1',
      issuer: 'Oaken',
      principal: 11576.25,
      rate: 4,
      startDate: '2029-01-01',
      maturityDate: '2030-01-01',
      interest: GicInterest.CompoundAnnually,
      cashable: false,
    });
    http
      .expectOne({ method: 'POST', url: '/api/Gics/g1/renew' })
      .flush(gic({ id: 'g9', issuer: 'Oaken', renewedFromId: 'g1' }));
    TestBed.tick();

    expect(component.renewing()).toBeNull();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe(
      'Renewed the GIC of EQ Bank with Oaken',
    );
    // The same issuer is not named twice.
    component.renewing.set(active);
    component.onRenewSubmit({
      accountId: 'a1',
      issuer: 'EQ Bank',
      principal: 11576.25,
      rate: 4,
      startDate: '2029-01-01',
      maturityDate: '2030-01-01',
      interest: GicInterest.CompoundAnnually,
      cashable: false,
    });
    http.expectOne({ method: 'POST', url: '/api/Gics/g1/renew' }).flush(gic({ id: 'g10' }));
    expect(TestBed.inject(ToastService).toasts()[1].message).toBe('Renewed the GIC of EQ Bank');
    TestBed.tick();
    // Each renewal loads the page again.
    const live = (url: string | ((r: HttpRequest<unknown>) => boolean)) =>
      http.match(url).filter((r) => !r.cancelled);
    live('/api/Reports/gic-ladder').forEach((r) => r.flush(ladder));
    live('/api/Gics').forEach((r) => r.flush([active]));
    live(EVENTS).forEach((r) => r.flush([]));
    live(isTasks).forEach((r) => r.flush([]));
    live(INSURANCE).forEach((r) => r.flush(noInsurance));
    await stable();
  });

  it('cashes out a cashable GIC on a day inside its term, and takes the cash out back', async () => {
    const cashable = gic({ cashable: true });
    await load(ladder, [cashable]);
    const component = fixture.componentInstance;
    const today = isoDay(new Date());
    const actionButton = (label: string) =>
      [...root().querySelectorAll<HTMLButtonElement>('.gic-actions button')].find(
        (b) => text(b) === label,
      );

    actionButton('Cash out')!.click();
    await stable();
    // Today by default; the days before the start and after today are refused.
    expect(component.cashOutDay()).toBe(today);
    const input = document.querySelector<HTMLInputElement>('#cash-out-date')!;
    expect(input.max).toBe(today);
    expect(input.min).toBe('2026-01-02');
    component.cashOutDay.set('2026-01-01');
    expect(component.cashOutError()).toBe('The day must be after the start (Jan 1, 2026).');
    component.cashOutDay.set('2999-01-01');
    expect(component.cashOutError()).toBe('The day must not be after today.');
    component.cashOutDay.set('');
    expect(component.cashOutError()).toBe('Enter the day it was cashed.');
    component.confirmCashOut(cashable);
    http.expectNone('/api/Gics/g1/cash-out');

    component.cashOutDay.set('2026-07-01');
    component.confirmCashOut(cashable);
    const request = http.expectOne({ method: 'POST', url: '/api/Gics/g1/cash-out' });
    expect(request.request.body).toEqual({ date: '2026-07-01' });
    const cashed = gic({
      cashable: true,
      cashedOn: '2026-07-01',
      status: GicStatus.Matured,
      daysToMaturity: 0,
      totalInterest: 248.63,
    });
    request.flush(cashed);
    expect(component.cashingOut()).toBeNull();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe(
      'Cashed out the GIC of EQ Bank on Jul 1, 2026',
    );
    await flushReload([cashed]);

    // A cashed GIC says so, keeps its maturity date, and can be renewed or taken back.
    const row = root().querySelector('[aria-label="GICs"] li')!;
    expect(text(row)).toContain('EQ Bank · 5% TFSACashed early');
    expect(text(row)).toContain('Jan 1, 2026 to Jan 1, 2029 · Cashed on Jul 1, 2026');
    expect(actionButton('Cash out')).toBeUndefined();
    actionButton('Undo cash out')!.click();
    http
      .expectOne({ method: 'DELETE', url: '/api/Gics/g1/cash-out' })
      .flush(gic({ cashable: true }));
    expect(TestBed.inject(ToastService).toasts()[1].message).toBe(
      'The GIC of EQ Bank runs to Jan 1, 2029 again',
    );
    await flushReload([cashable]);
  });

  it('offers no cash out for a GIC that is not cashable, not started, or renewed', async () => {
    const renewed = gic({ id: 'g4', cashable: true, renewedToId: 'g2' });
    await load(ladder, [upcoming, active, renewed]);

    expect(root().textContent).not.toContain('Cash out');
    const today = '2026-10-15';
    expect(cashOutDays(gic({ startDate: '2026-10-15' }), today)).toBeNull();
    expect(cashOutDays(gic(), today)).toEqual({ min: '2026-01-02', max: '2026-10-15' });
    expect(cashOutDays(gic({ maturityDate: '2026-06-01' }), today)).toEqual({
      min: '2026-01-02',
      max: '2026-05-31',
    });
  });

  it('names the kind of a term deposit or a bond, and opens the documents of a GIC', async () => {
    const bond = gic({ id: 'g7', issuer: 'Canada', kind: GicKind.Bond });
    await load(ladder, [bond]);

    expect(root().querySelector('[data-testid="gic-kind"]')!.textContent!.trim()).toBe('Bond');
    [...root().querySelectorAll<HTMLButtonElement>('.gic-actions button')]
      .find((b) => text(b) === 'Documents')!
      .click();
    fixture.detectChanges();
    TestBed.tick();
    expect(document.querySelector('.modal-dialog-box h2')!.textContent!.trim()).toBe(
      'Documents of the bond of Canada',
    );
    const request = http.expectOne((r) => r.url === '/api/documents/by-link');
    expect(request.request.params.get('kind')).toBe('Money.Gic');
    expect(request.request.params.get('id')).toBe('g7');
    request.flush([]);
    await stable();
  });

  it('marks the GIC of the address (?gic=)', async () => {
    startUrl = '/?gic=g3';
    await load(ladder, [active, matured]);

    const marked = root().querySelector('[aria-label="GICs"] li.is-highlighted')!;
    expect(marked.id).toBe('gic-g3');
    expect(marked.getAttribute('aria-current')).toBe('true');
    expect(root().querySelectorAll('[aria-label="GICs"] li.is-highlighted').length).toBe(1);
  });

  it('names the cash account of a GIC, and what deleting it changes', async () => {
    const paid = gic({ cashAccountId: 'c1', cashAccountName: 'Chequing' });
    await load(ladder, [paid]);
    const component = fixture.componentInstance;

    expect(root().querySelector('[aria-label="GICs"]')!.textContent).toContain(
      'Cash account: Chequing',
    );
    expect(component.deleteMessage(paid)).toBe(
      'Its transactions in Chequing go too, and the statement lines that they replaced come back.',
    );
    expect(component.deleteMessage(gic())).toBe(
      'Only this record goes. Your accounts and transactions do not change.',
    );
  });

  it('closes the renewal when the GIC has one already', async () => {
    await load(ladder, [active]);
    const component = fixture.componentInstance;
    component.renewing.set(active);

    component.onRenewSubmit({
      accountId: 'a1',
      issuer: 'Oaken',
      principal: 11576.25,
      rate: 4,
      startDate: '2029-01-01',
      maturityDate: '2030-01-01',
      interest: GicInterest.CompoundAnnually,
      cashable: false,
    });
    http
      .expectOne({ method: 'POST', url: '/api/Gics/g1/renew' })
      .flush(
        { detail: 'This GIC has a renewal already. Delete that renewal to renew the GIC again.' },
        { status: 409, statusText: 'Conflict' },
      );
    TestBed.tick();

    expect(component.renewing()).toBeNull();
    expect(TestBed.inject(ToastService).toasts()[0].message).toBe(
      'This GIC has a renewal already. Delete that renewal to renew the GIC again.',
    );
    http.expectOne('/api/Reports/gic-ladder').flush(ladder);
    http.expectOne('/api/Gics').flush([active]);
    http.expectOne(EVENTS).flush([]);
    http.expectOne(isTasks).flush([]);
    http.expectOne(INSURANCE).flush(noInsurance);
    await stable();
  });

  it('warns about each issuer and plan above the CDIC limit', async () => {
    await load(ladder, [active], [], [], {
      limit: 100000,
      groups: [
        {
          issuer: 'EQ Bank',
          plan: RegisteredPlan.Tfsa,
          count: 2,
          value: 101000,
          maturityValue: 104500.5,
          overLimit: 4500.5,
          gicIds: ['g1', 'g7'],
        },
        {
          issuer: 'Oaken',
          plan: RegisteredPlan.None,
          count: 1,
          value: 2000,
          maturityValue: 2085,
          overLimit: 0,
          gicIds: ['g2'],
        },
      ],
    });

    expect([...root().querySelectorAll('[aria-label="Over the CDIC limit"] li')].map(text)).toEqual(
      ['EQ Bank in a TFSA: $104,500.50 at maturity, $4,500.50 above the limit'],
    );
  });

  it('shows no warning when every group is within the limit', async () => {
    await load(ladder, [active]);
    expect(root().querySelector('app-gic-insurance .alert')).toBeNull();
  });

  it('lists the interest of the year for the tax return, from the first to the last year', async () => {
    await load(ladder, [upcoming, active]);
    await openReport('tax');
    const select = root().querySelector<HTMLSelectElement>('app-gic-tax select')!;
    const thisYear = new Date().getFullYear();
    // From 2026 (the first start) to 2029 (the last maturity), newest first, with this year in it.
    const years = [...select.options].map((option) => Number(option.value));
    expect(years[0]).toBe(Math.max(2029, thisYear));
    expect(years.at(-1)).toBe(Math.min(2026, thisYear));
    expect(Number(select.value)).toBe(thisYear);

    select.value = '2028';
    select.dispatchEvent(new Event('change'));
    TestBed.tick();
    http
      .expectOne((r) => isTax(r) && r.params.get('year') === '2028')
      .flush({
        year: 2028,
        taxableInterest: 85,
        shelteredInterest: 551.25,
        gics: [
          {
            gicId: 'g2',
            issuer: 'Oaken',
            accountName: 'Brokerage',
            plan: RegisteredPlan.None,
            interest: GicInterest.Simple,
            maturityDate: '2027-11-01',
            amount: 85,
            taxable: true,
          },
          {
            gicId: 'g1',
            issuer: 'EQ Bank',
            accountName: 'EQ TFSA',
            plan: RegisteredPlan.Tfsa,
            interest: GicInterest.CompoundAnnually,
            maturityDate: '2029-01-01',
            amount: 551.25,
            taxable: false,
          },
        ],
      });
    await stable();

    expect(text(root().querySelector('[data-testid="taxable"]')!)).toBe('$85.00');
    expect(text(root().querySelector('[data-testid="sheltered"]')!)).toBe('$551.25');
    expect(
      [...root().querySelectorAll('[aria-label="GIC interest of 2028"] li')].map(text),
    ).toEqual(['Oaken · Brokerage $85.00', 'EQ Bank · EQ TFSA TFSA $551.25']);
  });
});

describe('reminderDay', () => {
  it('is a week before the maturity, across months and years', () => {
    expect(reminderDay('2029-01-01', '2026-10-15')).toBe('2028-12-25');
    expect(reminderDay('2028-03-05', '2026-10-15')).toBe('2028-02-27');
  });

  it('is today when that day is over', () => {
    expect(reminderDay('2026-10-18', '2026-10-15')).toBe('2026-10-15');
    expect(reminderDay('2026-10-22', '2026-10-15')).toBe('2026-10-15');
    expect(reminderDay('2026-10-23', '2026-10-15')).toBe('2026-10-16');
  });
});
