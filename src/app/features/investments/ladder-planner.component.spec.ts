import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GicInterest } from '../../core/models/enums/gic';
import { GicLadderPreview } from '../../core/models/outputs/gic-output-dto';
import { LadderPlannerComponent } from './ladder-planner.component';

const preview: GicLadderPreview = {
  startDate: '2026-10-15',
  interest: GicInterest.CompoundAnnually,
  amount: 10000,
  totalMaturityValue: 10630.5,
  totalInterest: 630.5,
  averageRate: 4.125,
  rungs: [
    {
      years: 1,
      rate: 4,
      principal: 5000,
      maturityDate: '2027-10-15',
      maturityValue: 5200,
      totalInterest: 200,
      annualYield: 4,
    },
    {
      years: 2,
      rate: 4.25,
      principal: 5000,
      maturityDate: '2028-10-15',
      maturityValue: 5430.5,
      totalInterest: 430.5,
      annualYield: 4.25,
    },
  ],
  years: [
    { year: 2027, count: 1, principal: 5000, maturityValue: 5200 },
    { year: 2028, count: 1, principal: 5000, maturityValue: 5430.5 },
  ],
};

describe('LadderPlannerComponent', () => {
  let fixture: ComponentFixture<LadderPlannerComponent>;
  let component: LadderPlannerComponent;
  let http: HttpTestingController;

  const root = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LadderPlannerComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    fixture = TestBed.createComponent(LadderPlannerComponent);
    component = fixture.componentInstance;
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('starts with one rung a year for five years, and adds and removes rungs', () => {
    expect(component.rungs.getRawValue().map((r) => r.years)).toEqual([1, 2, 3, 4, 5]);

    component.addRung();
    component.removeRung(0);

    expect(component.rungs.getRawValue().map((r) => r.years)).toEqual([2, 3, 4, 5, 6]);
  });

  it('asks the server for the ladder and shows what each rung returns', async () => {
    component.removeRung(4);
    component.removeRung(3);
    component.removeRung(2);
    component.form.patchValue({ amount: 10000, rungs: [{ rate: 4 }, { rate: 4.25 }] });

    component.calculate();

    const request = http.expectOne({ method: 'POST', url: '/api/Gics/ladder-preview' });
    expect(request.request.body).toEqual({
      amount: 10000,
      interest: GicInterest.CompoundAnnually,
      rungs: [
        { years: 1, rate: 4 },
        { years: 2, rate: 4.25 },
      ],
    });
    request.flush(preview);
    await fixture.whenStable();

    const text = (root().querySelector('[aria-live]') as HTMLElement).innerText.replace(
      /\s+/g,
      ' ',
    );
    expect(text).toContain(
      '$10,000.00 returns $10,630.50: $630.50 of interest, at 4.125% on average.',
    );
    const rows = Array.from(root().querySelectorAll('tbody tr')).map((tr) =>
      (tr as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
    );
    expect(rows).toEqual([
      '1 year 4% $5,000.00 Oct 15, 2027 $5,200.00',
      '2 years 4.25% $5,000.00 Oct 15, 2028 $5,430.50',
    ]);

    // A changed input makes the result wrong: it goes.
    component.form.patchValue({ amount: 20000 });
    await fixture.whenStable();
    expect(root().querySelector('[aria-live]')).toBeNull();
  });

  it('counts the interest that is paid out during the term in what a ladder returns', async () => {
    component.removeRung(4);
    component.removeRung(3);
    component.removeRung(2);
    component.form.patchValue({
      amount: 10000,
      interest: GicInterest.PaidMonthly,
      rungs: [{ rate: 4 }, { rate: 5 }],
    });
    component.calculate();
    // The value at maturity is the principal and the last payment only.
    http.expectOne('/api/Gics/ladder-preview').flush({
      ...preview,
      interest: GicInterest.PaidMonthly,
      totalMaturityValue: 10037.5,
      totalInterest: 700,
      rungs: [
        { ...preview.rungs[0], maturityValue: 5016.67, totalInterest: 200 },
        { ...preview.rungs[1], rate: 5, maturityValue: 5020.83, totalInterest: 500 },
      ],
    });
    await fixture.whenStable();

    const text = (root().querySelector('[aria-live]') as HTMLElement).innerText.replace(
      /\s+/g,
      ' ',
    );
    expect(text).toContain('$10,000.00 returns $10,700.00: $700.00 of interest');
    expect(text).toContain('The issuer pays the interest during the term, not at maturity.');
    const returns = Array.from(root().querySelectorAll('tbody tr td:last-child')).map((td) =>
      td.textContent?.trim(),
    );
    expect(returns).toEqual(['$5,200.00', '$5,500.00']);
    expect(component.chart().data.datasets[0].data).toEqual([5200, 5500]);
  });

  it('does not ask while a rate is missing, and shows the reason of a refusal', async () => {
    component.form.patchValue({ amount: 0.01 });
    component.calculate();
    http.expectNone('/api/Gics/ladder-preview');

    component.form.patchValue({ rungs: [1, 2, 3, 4, 5].map(() => ({ rate: 4 })) });
    component.calculate();
    http
      .expectOne('/api/Gics/ladder-preview')
      .flush(
        { errors: { amount: ['The amount is too small for this number of rungs.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();

    expect(root().querySelector('[role="alert"]')!.textContent).toContain('too small');
    expect(root().querySelector('[aria-live]')).toBeNull();
  });
});
