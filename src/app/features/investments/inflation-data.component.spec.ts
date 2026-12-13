import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { InflationReport } from '../../core/models/outputs/inflation-output-dto';
import { ToastService } from '../../shared/ui/toast/toast.service';
import {
  InflationDataComponent,
  formatAnnualRate,
  formatIndex,
  formatMonth,
  localMonth,
} from './inflation-data.component';

const report = (over: Partial<InflationReport> = {}): InflationReport => ({
  source: 'Bank of Canada',
  series: 'V41690973',
  lastMonth: '2026-11-01',
  annualRate: 3.1,
  lastRefresh: '2026-12-13T22:13:37Z',
  lastError: null,
  months: [
    { month: '2026-11-01', value: 170.6, manual: true, annualRate: 3.2 },
    { month: '2026-10-01', value: 170.4, manual: false, annualRate: 3.1 },
  ],
  ...over,
});

describe('InflationDataComponent', () => {
  let fixture: ComponentFixture<InflationDataComponent>;
  let http: HttpTestingController;
  let toasts: ToastService;
  let changed: number;

  const root = () => fixture.nativeElement as HTMLElement;
  const button = (name: RegExp) =>
    [...root().querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      name.test(b.textContent ?? ''),
    )!;
  const load = async (value: InflationReport = report()) => {
    fixture.detectChanges();
    http.expectOne('/api/Inflation').flush(value);
    await fixture.whenStable();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    toasts = TestBed.inject(ToastService);
    fixture = TestBed.createComponent(InflationDataComponent);
    changed = 0;
    fixture.componentInstance.changed.subscribe(() => changed++);
  });

  afterEach(() => http.verify());

  it('shows the last month, the inflation of 12 months, and the months', async () => {
    await load();

    expect(root().querySelector('[data-testid="last-month"]')!.textContent).toContain(
      'November 2026',
    );
    expect(root().querySelector('[data-testid="annual-rate"]')!.textContent).toContain('3.1%');
    expect(root().querySelectorAll('[aria-label="Months entered by hand"] li').length).toBe(1);
    expect(root().querySelectorAll('tbody tr').length).toBe(2);
    expect(root().querySelector('tbody')!.textContent).toContain('(by hand)');
  });

  it('reads the bank now and tells when the read failed', async () => {
    await load();
    const error = vi.spyOn(toasts, 'error');

    button(/Read the Bank of Canada now/).click();
    http
      .expectOne({ method: 'POST', url: '/api/Inflation/refresh' })
      .flush(report({ lastError: 'The Bank of Canada did not answer.' }));
    await fixture.whenStable();

    expect(root().querySelector('[data-testid="read-error"]')!.textContent).toContain(
      'did not answer',
    );
    expect(error).toHaveBeenCalledWith('Could not read the Bank of Canada.');
    expect(changed).toBe(0);

    button(/Read the Bank of Canada now/).click();
    http.expectOne('/api/Inflation/refresh').flush(report());
    await fixture.whenStable();
    expect(root().querySelector('[data-testid="read-error"]')).toBeNull();
    expect(changed).toBe(1);
  });

  it('adds a month by hand, and deletes it', async () => {
    await load();
    const component = fixture.componentInstance;
    component.newMonth = '2026-12';
    component.newValue = 171.2;

    component.add();
    const put = http.expectOne({ method: 'PUT', url: '/api/Inflation/2026-12-01' });
    expect(put.request.body).toEqual({ value: 171.2 });
    put.flush({ month: '2026-12-01', value: 171.2, manual: true, annualRate: null });
    TestBed.tick();
    http.expectOne('/api/Inflation').flush(report());
    await fixture.whenStable();
    expect(changed).toBe(1);
    expect(component.newMonth).toBe('');

    button(/Delete/).click();
    http.expectOne({ method: 'DELETE', url: '/api/Inflation/2026-11-01' }).flush(null);
    TestBed.tick();
    http.expectOne('/api/Inflation').flush(report({ months: [] }));
    await fixture.whenStable();
    expect(changed).toBe(2);
    expect(root().textContent).toContain('No months yet.');
  });

  it('shows why the server refused a month', async () => {
    await load();
    const error = vi.spyOn(toasts, 'error');
    const component = fixture.componentInstance;
    component.newMonth = '2026-10';
    component.newValue = 1;

    component.add();
    http
      .expectOne('/api/Inflation/2026-10-01')
      .flush(
        { detail: 'The Bank of Canada published 2026-10: its value stays.' },
        { status: 409, statusText: 'Conflict' },
      );

    expect(error).toHaveBeenCalledWith('The Bank of Canada published 2026-10: its value stays.');
    expect(changed).toBe(0);
  });

  it('takes a month from 1900 to this month, and a value from 1 to 10,000', async () => {
    await load();
    const component = fixture.componentInstance;
    const can = (month: string, value: number | null) => {
      component.newMonth = month;
      component.newValue = value;
      return component.canAdd();
    };

    expect(can(component.thisMonth, 170)).toBe(true);
    expect(can('1900-01', 1)).toBe(true);
    expect(can('1899-12', 170)).toBe(false);
    expect(can('9999-01', 170)).toBe(false);
    expect(can('2026-10', 0)).toBe(false);
    expect(can('2026-10', 10001)).toBe(false);
    expect(can('2026-10', null)).toBe(false);
    expect(can('', 170)).toBe(false);
    expect(root().querySelector('#inflation-month')!.getAttribute('max')).toBe(component.thisMonth);
  });

  it('only shows the data to the read-only user', async () => {
    fixture.componentRef.setInput('canWrite', false);
    await load();

    expect(root().querySelector('form')).toBeNull();
    expect(button(/Read the Bank/)).toBeUndefined();
    expect(button(/Delete/)).toBeUndefined();
  });

  it('formats a month, an index, and a rate', () => {
    expect(formatMonth('2026-10-01')).toBe('October 2026');
    expect([formatIndex(170), formatIndex(170.44)]).toEqual(['170.0', '170.4']);
    expect([formatAnnualRate(3), formatAnnualRate(null)]).toEqual(['3.0%', '–']);
    expect(localMonth(new Date(2026, 11, 31, 23, 30))).toBe('2026-12');
  });
});
