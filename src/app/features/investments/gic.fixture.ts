import { GicInterest, GicStatus } from '../../core/models/enums/gic';
import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GicOutputDto } from '../../core/models/outputs/gic-output-dto';

/** A GIC for a test: $10,000 at 5% for three years, active. */
export function gic(overrides: Partial<GicOutputDto> = {}): GicOutputDto {
  return {
    id: 'g1',
    accountId: 'a1',
    accountName: 'EQ TFSA',
    plan: RegisteredPlan.Tfsa,
    issuer: 'EQ Bank',
    principal: 10000,
    rate: 5,
    startDate: '2026-01-01',
    maturityDate: '2029-01-01',
    interest: GicInterest.CompoundAnnually,
    cashable: false,
    note: null,
    status: GicStatus.Active,
    termDays: 1096,
    daysToMaturity: 809,
    value: 10393.15,
    interestEarned: 393.15,
    interestPaidOut: 0,
    maturityValue: 11576.25,
    totalInterest: 1576.25,
    annualYield: 5,
    ...overrides,
  };
}
