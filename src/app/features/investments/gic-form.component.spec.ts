import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AccountType } from '../../core/models/enums/account-type';
import { GicInterest } from '../../core/models/enums/gic';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { StatementFormat } from '../../core/models/enums/statement-format';
import { GicInputDto } from '../../core/models/inputs/gic-input-dto';
import { AccountOutputDto } from '../../core/models/outputs/account-output-dto';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';
import { gic } from './gic.fixture';
import { GicFormComponent, addYears } from './gic-form.component';

function account(id: string, name: string, plan = RegisteredPlan.None): AccountOutputDto {
  return {
    id,
    name,
    type: AccountType.Investment,
    format: StatementFormat.Manual,
    transactionCount: 0,
    plan,
  } as AccountOutputDto;
}

describe('GicFormComponent', () => {
  let fixture: ComponentFixture<GicFormComponent>;
  let component: GicFormComponent;
  let submitted: GicInputDto[];

  const root = () => fixture.nativeElement as HTMLElement;

  function create(editing: GicOutputDto | null, accounts: AccountOutputDto[]) {
    TestBed.configureTestingModule({
      imports: [GicFormComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(GicFormComponent);
    fixture.componentRef.setInput('gic', editing);
    fixture.componentRef.setInput('accounts', accounts);
    component = fixture.componentInstance;
    submitted = [];
    component.submitGic.subscribe((value) => submitted.push(value));
    fixture.detectChanges();
  }

  it('adds a GIC with a trimmed issuer, compounded yearly unless another interest is chosen', () => {
    create(null, [account('a1', 'Brokerage'), account('a2', 'EQ TFSA', RegisteredPlan.Tfsa)]);
    component.form.patchValue({
      issuer: '  EQ Bank ',
      accountId: 'a2',
      principal: 5000,
      rate: 4.25,
      startDate: '2026-10-15',
      maturityDate: '2028-10-15',
      note: '  ',
    });

    component.onSubmit();

    expect(submitted).toEqual([
      {
        accountId: 'a2',
        issuer: 'EQ Bank',
        principal: 5000,
        rate: 4.25,
        startDate: '2026-10-15',
        maturityDate: '2028-10-15',
        interest: GicInterest.CompoundAnnually,
        cashable: false,
        note: null,
      },
    ]);
  });

  it('lists the accounts with their plan, and chooses the only one', () => {
    create(null, [account('a2', 'EQ TFSA', RegisteredPlan.Tfsa)]);

    const options = Array.from(
      root().querySelectorAll<HTMLOptionElement>('#gic-account option'),
    ).map((o) => o.textContent?.trim());
    expect(options).toEqual(['Choose an account', 'EQ TFSA · TFSA']);
    expect(component.form.controls.accountId.value).toBe('a2');
  });

  it('says to add an account when there is none to hold a GIC', () => {
    create(null, []);

    expect(root().textContent).toContain('Add a savings or investment account on Accounts first.');
  });

  it('sets the maturity from a term in years', () => {
    create(null, [account('a1', 'Brokerage')]);
    component.form.controls.startDate.setValue('2026-10-15');

    const buttons = Array.from(root().querySelectorAll<HTMLButtonElement>('button[type="button"]'));
    buttons.find((b) => b.textContent?.trim() === '3 years')!.click();

    expect(component.form.controls.maturityDate.value).toBe('2029-10-15');
    expect([addYears('2028-02-29', 1), addYears('2028-02-29', 4)]).toEqual([
      '2029-02-28',
      '2032-02-29',
    ]);
  });

  it('keeps a chosen term when the start date changes, and drops it for a typed maturity', async () => {
    create(null, [account('a1', 'Brokerage')]);
    component.form.controls.startDate.setValue('2026-10-15');
    component.setTerm(2);
    await fixture.whenStable();
    const pressed = () =>
      Array.from(root().querySelectorAll('button[aria-pressed="true"]')).map((b) =>
        b.textContent?.trim(),
      );
    expect(pressed()).toEqual(['2 years']);

    component.form.controls.startDate.setValue('2027-01-05');
    expect(component.form.controls.maturityDate.value).toBe('2029-01-05');

    component.form.controls.maturityDate.setValue('2029-06-30');
    component.form.controls.startDate.setValue('2027-02-01');
    await fixture.whenStable();
    expect(component.form.controls.maturityDate.value).toBe('2029-06-30');
    expect(pressed()).toEqual([]);
  });

  it('says what is missing when "Add GIC" is clicked on an empty form', async () => {
    create(null, [account('a1', 'Brokerage')]);

    root().querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();

    expect(submitted).toEqual([]);
    expect(root().querySelector('#gic-issuer')!.classList).toContain('is-invalid');
    expect(root().querySelector('#gic-maturity')!.classList).toContain('is-invalid');
    expect(root().textContent).toContain('Choose a maturity date, or a term.');
  });

  it('refuses a maturity that is not after the start, or more than ten years later', () => {
    create(null, [account('a1', 'Brokerage')]);
    component.form.patchValue({
      issuer: 'EQ',
      accountId: 'a1',
      principal: 100,
      rate: 4,
      startDate: '2026-10-15',
      maturityDate: '2026-10-15',
    });
    expect(component.termError()).toBe('The maturity date must be after the start date.');

    component.form.controls.maturityDate.setValue('2036-10-16');
    expect(component.termError()).toBe('The term can be at most 10 years.');
    component.onSubmit();
    expect(submitted).toEqual([]);

    component.form.controls.maturityDate.setValue('2036-10-15');
    expect(component.termError()).toBeNull();
    expect(component.form.valid).toBe(true);
  });

  it('refuses a start date before 1900 or after 2200', () => {
    create(null, [account('a1', 'Brokerage')]);

    component.form.controls.startDate.setValue('0001-01-01');
    expect(component.form.controls.startDate.hasError('range')).toBe(true);
    component.form.controls.startDate.setValue('2201-01-01');
    expect(component.form.controls.startDate.hasError('range')).toBe(true);
    component.form.controls.startDate.setValue('2026-10-15');
    expect(component.form.controls.startDate.valid).toBe(true);
  });

  it('refuses an amount with part of a cent and a rate with more than three decimals', () => {
    create(null, [account('a1', 'Brokerage')]);

    component.form.patchValue({ principal: 100.005, rate: 4.1234 });

    expect(component.form.controls.principal.hasError('cents')).toBe(true);
    expect(component.form.controls.rate.hasError('decimals')).toBe(true);
    component.form.patchValue({ principal: 100.05, rate: 4.125 });
    expect(component.form.controls.principal.valid).toBe(true);
    expect(component.form.controls.rate.valid).toBe(true);
  });

  it('edits a GIC with its terms filled in', () => {
    create(gic({ note: 'Rung 3', cashable: true, interest: GicInterest.PaidAnnually }), [
      account('a1', 'EQ TFSA', RegisteredPlan.Tfsa),
    ]);

    component.form.controls.rate.setValue(5.5);
    component.onSubmit();

    expect(root().querySelector('button[type="submit"]')!.textContent!.trim()).toBe('Save');
    expect(submitted).toEqual([
      {
        accountId: 'a1',
        issuer: 'EQ Bank',
        principal: 10000,
        rate: 5.5,
        startDate: '2026-01-01',
        maturityDate: '2029-01-01',
        interest: GicInterest.PaidAnnually,
        cashable: true,
        note: 'Rung 3',
      },
    ]);
  });
});
