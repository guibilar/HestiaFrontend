import { RegisteredPlan } from '../../core/models/enums/registered-plan';
import { GoalOutputDto, GoalPlan, GoalPlanStep } from '../../core/models/outputs/goal-output-dto';

/** A goal for a test: $400,000 on December 1, 2032, with $5,000 a month. */
export function goal(overrides: Partial<GoalOutputDto> = {}): GoalOutputDto {
  return {
    id: 'o1',
    name: 'First home',
    targetAmount: 400000,
    purchaseDate: '2032-12-01',
    monthlyDeposit: 5000,
    firstDepositDate: '2027-01-01',
    startAmount: 0,
    issuer: 'EQ Bank',
    bufferDays: 5,
    firstHome: true,
    archived: false,
    missing: [],
    totalBeforeTax: 397949.02,
    totalAfterTax: 385064.31,
    gap: 14935.69,
    ...overrides,
  };
}

/** A planned GIC of five years in the FHSA. */
export function step(overrides: Partial<GoalPlanStep> = {}): GoalPlanStep {
  return {
    gicId: null,
    date: '2027-02-01',
    plan: RegisteredPlan.Fhsa,
    accountId: 'a1',
    accountName: 'EQ FHSA',
    issuer: 'EQ Bank',
    amount: 3000,
    termMonths: 60,
    rate: 4.05,
    maturityDate: '2032-02-01',
    maturityValue: 3658.74,
    valueAtPurchase: 3750.21,
    interest: 750.21,
    ...overrides,
  };
}

/** The plan of {@link goal}: one real GIC, then a deposit that is split over two accounts. */
export function plan(overrides: Partial<GoalPlan> = {}): GoalPlan {
  const next = [
    step(),
    step({
      plan: RegisteredPlan.None,
      accountId: null,
      accountName: null,
      amount: 2000,
      valueAtPurchase: 2500.14,
    }),
  ];
  return {
    goal: goal(),
    calculationId: '0123456789abcdef',
    asOf: '2027-01-15',
    deposits: 71,
    totalDeposited: 355000,
    totalInterest: 42949.02,
    taxableInterest: 42949.02,
    tax: 12884.71,
    extraMonthlyDeposit: 195,
    laterPurchaseDate: '2033-03-01',
    nextSteps: next,
    steps: [
      step({ gicId: 'g1', date: '2027-01-01', amount: 5000, termMonths: null }),
      ...next,
      step({ date: '2032-11-01', termMonths: 0, maturityDate: null }),
    ],
    insurance: [],
    rates: [],
    warnings: [{ code: 'staleRates', message: 'The EQ Bank rates are old.' }],
    assumptions: ['New GICs and the notice account keep the rates of today.'],
    ...overrides,
  };
}
