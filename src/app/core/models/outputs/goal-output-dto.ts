import { RegisteredPlan } from '../enums/registered-plan';

/** A value that a plan needs and Hestia does not know. It is asked for, never guessed. */
export interface GoalMissingValue {
  /** For example `marginalTaxRate`, `tfsaRoom`, or `rate.60` (the rate of 60 months). */
  field: string;
  message: string;
  /** True when there is no plan without it. False: only the figures after tax are missing. */
  stopsThePlan: boolean;
}

/** A savings goal with the figures of its plan today. */
export interface GoalOutputDto {
  id: string;
  name: string;
  targetAmount: number;
  /** "2032-12-01". */
  purchaseDate: string;
  monthlyDeposit: number;
  firstDepositDate: string;
  startAmount: number;
  /** The bank whose rates the plan uses. */
  issuer: string;
  /** Business days between the last maturity and the purchase. */
  bufferDays: number;
  firstHome: boolean;
  archived: boolean;
  missing: GoalMissingValue[];
  totalBeforeTax: number | null;
  totalAfterTax: number | null;
  /** What is missing to the target after tax: 0 when the plan reaches it, null when it is not known. */
  gap: number | null;
}

/** A GIC of the plan: a real one (`gicId`), or one to buy. */
export interface GoalPlanStep {
  gicId: string | null;
  date: string;
  plan: RegisteredPlan;
  /** Null when Hestia has no account with this plan. */
  accountId: string | null;
  accountName: string | null;
  issuer: string;
  amount: number;
  /** 0 is the notice account; null for a real GIC. */
  termMonths: number | null;
  rate: number;
  /** Null for the notice account. */
  maturityDate: string | null;
  maturityValue: number;
  /** With the interest of the notice account from the maturity to the purchase. */
  valueAtPurchase: number;
  interest: number;
}

/** What a bank holds on the purchase date in one deposit category. */
export interface GoalInsuranceGroup {
  issuer: string;
  plan: RegisteredPlan;
  amount: number;
  limit: number;
  overLimit: number;
  /** The purchase that brings it to 95% of the limit, or null. */
  nearLimitOn: string | null;
}

export interface GoalWarning {
  code: string;
  message: string;
}

/** The GIC plan of a goal. */
export interface GoalPlan {
  goal: GoalOutputDto;
  /** The same inputs and results have the same id. Null without a plan. */
  calculationId: string | null;
  asOf: string;
  deposits: number;
  totalDeposited: number;
  totalInterest: number | null;
  taxableInterest: number | null;
  tax: number | null;
  extraMonthlyDeposit: number | null;
  laterPurchaseDate: string | null;
  /** What to buy with the next deposit: one for each account. */
  nextSteps: GoalPlanStep[];
  steps: GoalPlanStep[];
  insurance: GoalInsuranceGroup[];
  rates: SavingsRateOutputDto[];
  warnings: GoalWarning[];
  assumptions: string[];
}

/** A kept version of a plan, without its steps. */
export interface GoalPlanVersionDto {
  id: string;
  createdAt: string;
  calculationId: string;
  targetAmount: number;
  purchaseDate: string;
  monthlyDeposit: number;
  totalDeposited: number;
  totalBeforeTax: number | null;
  totalAfterTax: number | null;
  gap: number | null;
}

export interface SavingsRateOutputDto {
  id: string;
  issuer: string;
  /** 0 is the notice account. */
  termMonths: number;
  rate: number;
  effectiveDate: string;
  source: string | null;
  /** More than 7 days old. */
  stale: boolean;
}

export interface SavingsProfileDto {
  /** In percent; null when not known. */
  marginalTaxRate: number | null;
  /** All FHSA deposits before `year`; null when not known. */
  fhsaDeposits: number | null;
  year: number;
}

export interface SavingsLimitsDto {
  year: number;
  fhsa: number;
  tfsa: number;
  depositInsurance: number;
  /** Not entered: the limits of the last known year. */
  assumed: boolean;
}
