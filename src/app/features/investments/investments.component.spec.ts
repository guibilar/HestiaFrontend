import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { GicInterest, GicStatus } from '../../core/models/enums/gic';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GicEvent, GicLadderReport, GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { GicEventKind } from '../../core/models/enums/gic';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { gic } from './gic.fixture';
import { InvestmentsComponent } from './investments.component';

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
    fixture = TestBed.createComponent(InvestmentsComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/Reports/gic-ladder').flush(report);
    http.expectOne('/api/Gics').flush(gics);
    http.expectOne('/api/Accounts').flush([]);
    http.expectOne(EVENTS).flush(events);
    await fixture.whenStable();
  }

  beforeEach(() => (canWrite = true));
  afterEach(() => http.verify());

  it('shows the totals, the next maturity, and each GIC, the matured ones last', async () => {
    await load(ladder, [matured, upcoming, active]);

    expect(Array.from(root().querySelectorAll('app-stat-card')).map(text)).toEqual([
      'Worth today $12,393.15 $12,000.00 invested',
      'At maturity $13,661.25 $1,661.25 of interest in total',
      'Average rate 4.875% 2 years to maturity on average',
      'Next maturity Nov 1, 2027 Oaken · $2,085.00',
    ]);
    expect(Array.from(root().querySelectorAll('[aria-label="GICs"] li')).map(text)).toEqual([
      'Oaken · 4.25% Not started Brokerage · Simple, paid at maturity · Nov 1, 2026 to Nov 1, 2027 · Cashable $2,000.00 $2,085.00 in 1 year',
      'EQ Bank · 5% TFSA EQ TFSA · Compounded yearly · Jan 1, 2026 to Jan 1, 2029 $10,393.15 $11,576.25 in 2 years 3 months',
      'Old Bank · 2% TFSAMatured EQ TFSA · Compounded yearly · Jan 1, 2025 to Jan 1, 2026 $1,020.00 Paid $20.00 of interest',
    ]);
    // 287 of 1,096 days are over.
    expect(root().querySelector('.gic-progress')!.getAttribute('aria-valuenow')).toBe('26');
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
    const list = http.expectOne('/api/Gics');
    // Not whenStable: the list request is still open. A turn of the event loop lets the report arrive.
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    fixture.detectChanges();

    expect(root().textContent).not.toContain('No GICs yet.');
    expect(root().querySelector('app-skeleton')).not.toBeNull();

    list.flush([active]);
    await fixture.whenStable();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('shows only the list when every GIC is matured', async () => {
    await load(empty, [matured]);

    expect(root().querySelector('app-stat-card')).toBeNull();
    expect(root().querySelectorAll('[aria-label="GICs"] li').length).toBe(1);
  });

  it('gives a read-only user the ladder planner, and no add, edit, or delete', async () => {
    canWrite = false;
    await load(ladder, [upcoming, active]);

    const buttons = Array.from(root().querySelectorAll('button')).map(text);
    expect(buttons).toEqual(['Plan a ladder']);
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
    await fixture.whenStable();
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
    await fixture.whenStable();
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
    await fixture.whenStable();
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
    await fixture.whenStable();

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
    await fixture.whenStable();
    expect(rows()).toHaveLength(6);
    expect(rows()[5]).toBe('Oaken Matures · Mar 15, 2027 · EQ TFSA $12,050.10');
    expect(text(more)).toBe('Show fewer');
    expect(more.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows no payments card when nothing is paid in the next twelve months', async () => {
    await load(ladder, [active]);

    expect(root().querySelector('app-gic-payments')).toBeNull();
  });
});
