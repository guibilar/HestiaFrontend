import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GicInterest } from '../../core/models/enums/gic';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GicTaxReport } from '../../core/models/outputs/gic-output-dto';
import { GicTaxComponent } from './gic-tax.component';

const now = new Date().getFullYear();

const report = (year: number): GicTaxReport => ({
  year,
  taxableInterest: 787.5,
  shelteredInterest: 600,
  gics: [
    {
      gicId: 'g1',
      issuer: 'EQ Bank',
      accountName: 'Brokerage',
      plan: RegisteredPlan.None,
      interest: GicInterest.PaidMonthly,
      maturityDate: `${year + 1}-06-01`,
      amount: 787.5,
      taxable: true,
    },
    {
      gicId: 'g2',
      issuer: 'Oaken',
      accountName: 'TFSA',
      plan: RegisteredPlan.Tfsa,
      interest: GicInterest.Simple,
      maturityDate: `${year + 1}-05-01`,
      amount: 600,
      taxable: false,
    },
  ],
});

describe('GicTaxComponent', () => {
  let fixture: ComponentFixture<GicTaxComponent>;
  let http: HttpTestingController;

  const root = () => fixture.nativeElement as HTMLElement;
  const select = () => root().querySelector<HTMLSelectElement>('select')!;
  const expectYear = (year: number) =>
    http.expectOne((r) => r.url === '/api/Reports/gic-tax' && r.params.get('year') === `${year}`);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GicTaxComponent);
    fixture.componentRef.setInput('firstYear', now - 1);
    fixture.componentRef.setInput('lastYear', now + 2);
  });

  afterEach(() => http.verify());

  it('shows the interest of this year, taxable and sheltered', async () => {
    fixture.detectChanges();
    expectYear(now).flush(report(now));
    await fixture.whenStable();

    expect([...select().options].map((o) => +o.value)).toEqual([now + 2, now + 1, now, now - 1]);
    expect(select().value).toBe(`${now}`);
    expect(root().querySelector('[data-testid="taxable"]')!.textContent).toContain('787.50');
    expect(root().querySelector('[data-testid="sheltered"]')!.textContent).toContain('600.00');
    const list = root().querySelector(`[aria-label="GIC interest of ${now}"]`)!;
    expect(list.querySelectorAll('li').length).toBe(2);
    expect(list.textContent).toContain('TFSA');
  });

  it('loads another year when one is chosen', async () => {
    fixture.detectChanges();
    expectYear(now).flush(report(now));
    await fixture.whenStable();

    select().value = `${now + 1}`;
    select().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expectYear(now + 1).flush({
      ...report(now + 1),
      gics: [],
      taxableInterest: 0,
      shelteredInterest: 0,
    });
    await fixture.whenStable();

    expect(root().textContent).toContain(`No GIC interest in ${now + 1}.`);
  });

  it('goes back to this year when the chosen year leaves the list', async () => {
    fixture.detectChanges();
    expectYear(now).flush(report(now));
    await fixture.whenStable();
    fixture.componentInstance.year.set(now + 2);
    fixture.detectChanges();
    expectYear(now + 2).flush(report(now + 2));
    await fixture.whenStable();

    // The GIC that matured last is deleted: the last year is now this year.
    fixture.componentRef.setInput('lastYear', now);
    fixture.componentRef.setInput('version', 1);
    fixture.detectChanges();
    expectYear(now).flush(report(now));
    await fixture.whenStable();

    expect(select().value).toBe(`${now}`);
  });
});
