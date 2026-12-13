import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GicStatus } from '../../core/models/enums/gic';
import { GicReturnsReport } from '../../core/models/outputs/gic-output-dto';
import { GicReturnsComponent, formatReturn } from './gic-returns.component';

const report: GicReturnsReport = {
  asOf: '2026-12-13',
  inflationTo: '2026-10-01',
  total: { from: '2025-05-01', to: '2026-12-13', nominal: 3.71, inflation: 2.25, real: 1.43 },
  gics: [
    {
      gicId: 'g1',
      issuer: 'EQ Bank',
      accountName: 'Brokerage',
      status: GicStatus.Matured,
      principal: 900,
      from: '2025-12-13',
      to: '2026-12-13',
      nominal: 3,
      inflation: 3.27,
      real: -0.26,
    },
    {
      gicId: 'g2',
      issuer: 'Oaken',
      accountName: 'TFSA',
      status: GicStatus.Active,
      principal: 5000,
      from: '2026-12-13',
      to: '2026-12-13',
      nominal: null,
      inflation: null,
      real: null,
    },
  ],
};

describe('GicReturnsComponent', () => {
  let fixture: ComponentFixture<GicReturnsComponent>;
  let http: HttpTestingController;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = (id: string) => root().querySelector(`[data-testid="${id}"]`)!.textContent!.trim();
  const expectReturns = () => http.expectOne('/api/Reports/gic-returns');

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GicReturnsComponent);
  });

  afterEach(() => http.verify());

  it('shows the return before and after inflation, in total and for each GIC', async () => {
    fixture.detectChanges();
    expectReturns().flush(report);
    await fixture.whenStable();

    expect([text('nominal'), text('inflation'), text('real')]).toEqual(['3.71%', '2.25%', '1.43%']);
    expect(root().querySelector('[data-testid="real"]')!.classList).toContain(
      'text-success-emphasis',
    );
    const items = root().querySelectorAll('[aria-label="Return of each GIC"] li');
    expect(items.length).toBe(2);
    expect(items[0].textContent).toContain('EQ Bank · Brokerage');
    expect(items[0].textContent).toContain('Matured');
    expect(items[0].textContent).toContain('3.00%');
    expect(items[0].textContent).toContain('-0.26%');
    // A GIC that started today has no return yet.
    expect(items[1].textContent).toContain('Too new');
    expect(root().textContent).toContain('to October 2026');
  });

  it('says when there is no inflation data, or no GIC that has started', async () => {
    fixture.detectChanges();
    expectReturns().flush({
      ...report,
      inflationTo: null,
      total: { ...report.total!, inflation: null, real: null },
    });
    await fixture.whenStable();
    expect(root().textContent).toContain('No inflation data yet');
    expect(text('real')).toBe('–');

    fixture.componentRef.setInput('version', 1);
    fixture.detectChanges();
    expectReturns().flush({ ...report, total: null, gics: [] });
    await fixture.whenStable();
    expect(root().textContent).toContain('The return shows when a GIC has started.');
  });

  it('shows an error with a retry', async () => {
    fixture.detectChanges();
    expectReturns().flush('boom', { status: 500, statusText: 'Server Error' });
    await fixture.whenStable();

    expect(root().textContent).toContain('Could not load the returns.');
  });

  it('opens the inflation data', async () => {
    fixture.detectChanges();
    expectReturns().flush(report);
    await fixture.whenStable();

    root().querySelector<HTMLButtonElement>('.btn-link')!.click();
    fixture.detectChanges();
    TestBed.tick();

    http.expectOne('/api/Inflation').flush({
      source: 'Bank of Canada',
      series: 'V41690973',
      lastMonth: '2026-10-01',
      annualRate: 3.1,
      lastRefresh: null,
      lastError: null,
      months: [],
    });
    await fixture.whenStable();
    expect(document.body.textContent).toContain('Inflation data');
  });

  it('formats a rate with 2 decimals', () => {
    expect([formatReturn(4.5), formatReturn(-0.256), formatReturn(null)]).toEqual([
      '4.50%',
      '-0.26%',
      '–',
    ]);
  });
});
