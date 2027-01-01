import { TransactionOutputDto } from './transaction-output-dto';
import { BudgetPeriod } from '../enums/budget-period';
import { CategoryReference } from './category-output-dto';
import { MerchantTotalDto } from './transaction-breakdown-output-dto';

/** How often a recurring payment comes. */
export type RecurringCadence = 'Weekly' | 'Biweekly' | 'Monthly' | 'Quarterly' | 'Yearly';

/** Active: on schedule. Late: past due, not by a whole period yet. Stopped: no charge for over a period. */
export type RecurringStatus = 'Active' | 'Late' | 'Stopped';

export interface UpcomingChargeDto {
  name: string;
  amount: number;
  date: string;
}

export interface BudgetForecastDto {
  budgetId: string;
  name: string;
  period: BudgetPeriod;
  amount: number;
  spent: number;
  /** Where it should end, this month or this year, at its usual pace. */
  projected: number;
  projectedPercentage: number;
}

/** Where this month's spending is heading. */
export interface SpendingForecastDto {
  /** "October 2026". */
  month: string;
  daysInMonth: number;
  /** Days after today until the month ends. */
  daysLeft: number;
  spent: number;
  projected: number;
  /** The average of the last complete months (up to three); null with none. */
  usual: number | null;
  usualMonths: number;
  /** Day-to-day spending a day (recurring payments left out) the days left are projected at. */
  dailyRate: number;
  upcoming: UpcomingChargeDto[];
  budgets: BudgetForecastDto[];
}

/** A merchant whose spending landed in Other because no rule names it. */
export interface UncategorisedMerchantDto {
  /** The keyword to suggest for a rule. */
  keyword: string;
  count: number;
  spending: number;
  examples: string[];
  lastDate: string;
}

export interface UncategorisedReportDto {
  merchants: UncategorisedMerchantDto[];
  /** Every transaction a rule could sort, across all of them. */
  transactionCount: number;
}

/** A transfer with no other side: no row of the same amount, the other way, on another account, within the window. */
export interface UnmatchedTransfer {
  transaction: TransactionOutputDto;
  /** Within the window before today: the other side can still arrive. */
  recent?: boolean;
  /** A row that fits but isn't counted as a transfer (a card payment counted as spending, say). */
  possibleMatch?: TransactionOutputDto | null;
}

export interface UnmatchedTransfersReport {
  /** How many days apart the two sides can be. */
  windowDays?: number;
  /** Newest first. */
  transfers?: UnmatchedTransfer[];
  /** Marked as checked: left out of the list unless asked for. */
  checkedCount?: number;
}

export interface ReviewCategoryDto {
  category: CategoryReference;
  spending: number;
  previousSpending: number;
}

/** A month or a year looked back on, against the one before. */
export interface ReviewReportDto {
  /** "September 2026", or "2026". */
  label: string;
  year: number;
  /** Null for a year. */
  month: number | null;
  start: string;
  end: string;
  /** False while the period is still running. */
  complete: boolean;
  previousLabel: string;
  spending: number;
  previousSpending: number;
  income: number;
  previousIncome: number;
  purchases: number;
  noSpendDays: number;
  categories: ReviewCategoryDto[];
  topMerchants: MerchantTotalDto[];
  biggestPurchase: {
    description: string;
    amount: number;
    date: string;
    category: CategoryReference | null;
  } | null;
  /** For a year: each month so far. */
  months: { label: string; spending: number; income: number }[];
  recurringCount: number;
  recurringMonthlyTotal: number;
  /** The first month with data, "2025-03". */
  earliest: string | null;
}
