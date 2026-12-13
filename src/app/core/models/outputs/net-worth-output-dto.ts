import { AccountType } from '../enums/account-type';
import { RegisteredPlan } from '../enums/registered-plan';

export interface NetWorthAccountDto {
  id: string;
  name: string;
  type: AccountType;
  plan: RegisteredPlan;
  /**
   * Today's value (for a card, what it owes), with the GICs held in the account; null until a balance is entered
   * or a GIC is held.
   */
  balance: number | null;
  /** The day of the latest balance entered. */
  balanceDate: string | null;
  /** Transactions since balanceDate moved it (an investment's market value since isn't in it). */
  movedSince: boolean;
  /** The value today of the GICs held in the account; null when it holds none today. An older server sends none. */
  gics?: number | null;
  /** True when the entered balance has the GICs in it already (an investment account with a balance). */
  gicsInBalance?: boolean;
  isLiability: boolean;
}

export interface NetWorthMonthDto {
  /** "Sep 2026". */
  month: string;
  /** The month's last day, or today for the current month. */
  date: string;
  assets: number;
  liabilities: number;
  netWorth: number;
  /** Fewer than today's means an account's history starts later. */
  accountsCounted: number;
}

/** What everything is worth today and at each of the last twelve month ends. */
export interface NetWorthReportDto {
  assets: number;
  /** What the cards owe, positive. */
  liabilities: number;
  netWorth: number;
  /** The value of the GICs held today: a part of the assets, not an addition. An older server sends none. */
  gics?: number;
  accounts: NetWorthAccountDto[];
  /** Oldest first; months nothing is known for are left out. */
  months: NetWorthMonthDto[];
}
