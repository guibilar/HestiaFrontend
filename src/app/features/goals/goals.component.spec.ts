import { provideZonelessChangeDetection, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { AccountType } from '../../core/models/enums/account-type';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { StatementFormat } from '../../core/models/enums/statement-format';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { GoalOutputDto, GoalPlan } from '../../core/models/outputs/goal-output-dto';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { gic } from '../investments/gic.fixture';
import { GoalsComponent } from './goals.component';
import { goal, plan } from './goal.fixture';
import { termLabel } from './goal-terms';

describe('GoalsComponent', () => {
  let fixture: ComponentFixture<GoalsComponent>;
  let http: HttpTestingController;
  let canWrite: boolean;

  const root = () => fixture.nativeElement as HTMLElement;
  const button = (name: RegExp) =>
    [...root().querySelectorAll<HTMLButtonElement>('button')].find((b) =>
      name.test((b.getAttribute('aria-label') ?? b.textContent ?? '').trim()),
    );
  /** Lets the answers reach the page. Not whenStable: that waits for the requests without an answer too. */
  const settle = async () => {
    for (let i = 0; i < 2; i++) {
      await new Promise((done) => setTimeout(done));
      fixture.detectChanges();
    }
  };

  /** Answers the requests of the page, the first time and after each change. */
  const load = async (
    goals: GoalOutputDto[] = [goal()],
    thePlan: GoalPlan = plan(),
    gics: GicOutputDto[] = [],
  ) => {
    fixture.detectChanges();
    TestBed.tick();
    http.expectOne('/api/Goals').flush(goals);
    http.expectOne('/api/SavingsRates').flush([
      {
        id: 'r1',
        issuer: 'EQ Bank',
        termMonths: 60,
        rate: 4.05,
        effectiveDate: '2027-01-01',
        source: null,
        stale: true,
      },
    ]);
    http
      .expectOne('/api/SavingsProfile')
      .flush({ marginalTaxRate: 30, fhsaDeposits: null, year: 2027 });
    http.expectOne('/api/SavingsLimits').flush([
      { year: 2026, fhsa: 8000, tfsa: 7000, depositInsurance: 100000, assumed: false },
      { year: 2027, fhsa: 8000, tfsa: 7000, depositInsurance: 100000, assumed: true },
    ]);
    http.match('/api/Accounts').forEach((request) =>
      request.flush([
        {
          id: 'a1',
          name: 'EQ FHSA',
          type: AccountType.Savings,
          format: StatementFormat.Manual,
          plan: RegisteredPlan.Fhsa,
        },
      ]),
    );
    http.expectOne('/api/Gics').flush(gics);
    await settle();
    http
      .match((r) => r.url.endsWith('/plan') && !r.url.includes('undefined'))
      .forEach((r) => {
        if (!r.cancelled) r.flush(thePlan);
      });
    await settle();
  };

  beforeEach(() => {
    canWrite = true;
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { canWrite: () => canWrite, user: signal(null) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const start = () => (fixture = TestBed.createComponent(GoalsComponent));

  it('shows the next purchase, the gap with its two solutions, and the GICs of a year', async () => {
    start();
    await load();

    expect(root().querySelector('[aria-pressed="true"]')!.textContent).toContain(
      '$14,935.69 below the target',
    );
    const next = root().querySelector('[aria-labelledby="next-heading"]')!;
    expect(next.querySelectorAll('li').length).toBe(2);
    expect(next.textContent).toContain('in EQ FHSA (FHSA)');
    expect(next.textContent).toContain('outside a registered plan');
    const gap = root().querySelector('[data-testid="close-the-gap"]')!.textContent!;
    expect(gap).toContain('$195.00');
    expect(gap).toContain('Mar 1, 2033');
    expect(root().textContent).toContain('The EQ Bank rates are old.');
    expect(root().textContent).toContain('0123456789abcdef');

    expect(root().querySelector('tbody')).toBeNull();
    button(/2027/)!.click();
    await settle();
    expect(root().querySelectorAll('tbody tr').length).toBe(3);
    expect(root().querySelector('tbody')!.textContent).toContain('Bought');
  });

  it('asks for the missing values and shows no totals', async () => {
    start();
    const missing = [
      { field: 'rate.60', message: 'What is the rate for 5 years?', stopsThePlan: true },
      { field: 'tfsaRoom', message: 'What is your TFSA room?', stopsThePlan: true },
    ];
    await load(
      [goal({ missing, totalBeforeTax: null, totalAfterTax: null, gap: null })],
      plan({ goal: goal({ missing }), steps: [], nextSteps: [], calculationId: null }),
    );

    expect(root().querySelectorAll('[aria-label="Missing values"] li').length).toBe(2);
    expect(root().querySelector('app-stat-card')).toBeNull();
    expect(root().querySelector('a[href="/money/accounts"]')).not.toBeNull();
    button(/^Enter rates$/)!.click();
    await settle();
    expect(root().querySelector('app-savings-rates')!.textContent).toContain('4.05%');
  });

  it('records the GIC of the next step with its values', async () => {
    start();
    await load();

    button(/^I bought it$/)!.click();
    await settle();
    expect(root().querySelector<HTMLInputElement>('#gic-principal')!.value).toBe('3000');
    expect(root().querySelector<HTMLInputElement>('#gic-maturity')!.value).toBe('2032-02-01');
    [...root().querySelectorAll<HTMLButtonElement>('app-gic-form button[type=submit]')][0].click();

    const post = http.expectOne({ method: 'POST', url: '/api/Goals/o1/gics' });
    expect(post.request.body).toMatchObject({
      accountId: 'a1',
      issuer: 'EQ Bank',
      principal: 3000,
      rate: 4.05,
      startDate: '2027-02-01',
      maturityDate: '2032-02-01',
    });
    post.flush(gic({ goalId: 'o1' }));
    await load();
    expect(root().querySelector('app-gic-form')).toBeNull();
  });

  it('shows why the server refused a GIC, and keeps the form', async () => {
    start();
    await load();
    const error = vi.spyOn(TestBed.inject(ToastService), 'error');

    button(/^I bought it$/)!.click();
    await settle();
    root().querySelector<HTMLButtonElement>('app-gic-form button[type=submit]')!.click();
    http
      .expectOne('/api/Goals/o1/gics')
      .flush(
        { errors: { maturityDate: ['This GIC matures after the purchase date.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();

    expect(error).toHaveBeenCalledWith('This GIC matures after the purchase date.');
    expect(root().querySelector('app-gic-form')).not.toBeNull();
  });

  it('adds a GIC that is there already, when it matures in time, and takes one off', async () => {
    start();
    const gics = [
      gic({ id: 'fits', issuer: 'Oaken' }),
      gic({ id: 'late', issuer: 'Late', maturityDate: '2033-01-01' }),
      gic({ id: 'other', issuer: 'Other', goalId: 'o2' }),
    ];
    await load([goal()], plan(), gics);

    button(/^Add a GIC that you have$/)!.click();
    await settle();
    expect(root().querySelectorAll('[aria-label="GICs without a goal"] li').length).toBe(1);
    button(/^Add the GIC of Oaken/)!.click();
    const put = http.expectOne({ method: 'PUT', url: '/api/Gics/fits/goal' });
    expect(put.request.body).toEqual({ goalId: 'o1' });
    put.flush(gics[0]);
    await load();

    button(/^2027/)!.click();
    await settle();
    button(/^Take the GIC of Jan 1, 2027 off/)!.click();
    const off = http.expectOne({ method: 'PUT', url: '/api/Gics/g1/goal' });
    expect(off.request.body).toEqual({ goalId: null });
    off.flush(gics[0]);
    await load();
  });

  it('adds a goal', async () => {
    start();
    await load([]);
    expect(root().textContent).toContain('No goals yet.');

    button(/^New goal$/)!.click();
    await settle();
    const set = (id: string, value: string) => {
      const field = root().querySelector<HTMLInputElement>(id)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const submit = () =>
      root().querySelector<HTMLButtonElement>('app-goal-form button[type=submit]')!.click();
    set('#goal-name', ' Car ');
    set('#goal-target', '30000');
    set('#goal-monthly', '500');
    set('#goal-first', '2027-02-01');
    set('#goal-purchase', '2027-01-01');
    submit();
    await settle();
    // The bank of the rates is filled in; the purchase must be after the first deposit.
    expect(root().querySelector('app-goal-form')!.textContent).toContain(
      'The purchase is after the first deposit.',
    );

    set('#goal-purchase', '2030-02-01');
    submit();
    const post = http.expectOne({ method: 'POST', url: '/api/Goals' });
    expect(post.request.body).toEqual({
      name: 'Car',
      targetAmount: 30000,
      purchaseDate: '2030-02-01',
      monthlyDeposit: 500,
      firstDepositDate: '2027-02-01',
      startAmount: 0,
      issuer: 'EQ Bank',
      bufferDays: 5,
      firstHome: false,
      archived: false,
    });
    post.flush(goal({ id: 'o9', name: 'Car' }));
    await load([goal({ id: 'o9', name: 'Car' })], plan({ goal: goal({ id: 'o9' }) }));
    expect(root().querySelector('h2')!.textContent).toContain('Car');
  });

  it('saves the rates that are filled in, the tax rate, and the limits of a year', async () => {
    start();
    await load();

    button(/^Rates$/)!.click();
    await settle();
    const rate = root().querySelector<HTMLInputElement>('#rate-12')!;
    rate.value = '3.75';
    rate.dispatchEvent(new Event('input'));
    await settle();
    button(/^Save rates$/)!.click();
    const rates = http.expectOne({ method: 'PUT', url: '/api/SavingsRates' });
    expect(rates.request.body).toMatchObject({
      issuer: 'EQ Bank',
      source: null,
      rates: [{ termMonths: 12, rate: 3.75 }],
    });
    rates.flush([]);
    await load();
    button(/^Close$/)!.click();

    button(/^Tax and limits$/)!.click();
    await settle();
    expect(root().querySelector('app-savings-settings')!.textContent).toContain('(assumed)');
    button(/^Save$/)!.click();
    const profile = http.expectOne({ method: 'PUT', url: '/api/SavingsProfile' });
    expect(profile.request.body).toEqual({ marginalTaxRate: 30, fhsaDeposits: null });
    profile.flush({ marginalTaxRate: 30, fhsaDeposits: null, year: 2027 });
    await load();
    button(/^Save the year$/)!.click();
    const limits = http.expectOne({ method: 'PUT', url: '/api/SavingsLimits/2027' });
    expect(limits.request.body).toEqual({ fhsa: 8000, tfsa: 7000, depositInsurance: 100000 });
    limits.flush({ year: 2027, fhsa: 8000, tfsa: 7000, depositInsurance: 100000, assumed: false });
    await load();
  });

  it('compares the kept versions, and opens one', async () => {
    start();
    await load();
    const version = {
      id: 'v2',
      createdAt: '2027-01-15T12:00:00Z',
      calculationId: 'b',
      targetAmount: 400000,
      purchaseDate: '2032-12-01',
      monthlyDeposit: 5000,
      totalDeposited: 355000,
      totalBeforeTax: 397949.02,
      totalAfterTax: 385064.31,
      gap: 14935.69,
    };

    button(/^Versions$/)!.click();
    await settle();
    http
      .expectOne('/api/Goals/o1/versions')
      .flush([version, { ...version, id: 'v1', totalAfterTax: 384000 }]);
    await settle();
    const rows = root().querySelectorAll('[aria-label="Versions of the plan"] > li');
    expect(rows[0].textContent).toContain('+$1,064.31');
    expect(rows[1].textContent).toContain('The first plan');

    rows[1].querySelector('button')!.click();
    await settle();
    http.expectOne('/api/Goals/o1/versions/v1').flush(plan());
    await settle();
    expect(rows[1].querySelector('app-goal-plan')).not.toBeNull();
    // A version has no next purchase.
    expect(rows[1].querySelector('[aria-labelledby="next-heading"]')).toBeNull();
  });

  it('shows the plan to a read-only user without the changes', async () => {
    canWrite = false;
    start();
    await load([goal()], plan(), [gic()]);

    expect(root().querySelector('[aria-labelledby="next-heading"]')).not.toBeNull();
    for (const name of [/^New goal$/, /^Edit$/, /^I bought it$/, /^Add a GIC/]) {
      expect(button(name)).toBeUndefined();
    }
  });

  it('names a term', () => {
    expect([0, 9, 12, 60].map(termLabel)).toEqual([
      'Notice account',
      '9 months',
      '1 year',
      '5 years',
    ]);
  });
});
