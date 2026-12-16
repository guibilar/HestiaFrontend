import { RecurringCadence, RecurringStatus } from './insights-output-dto';

/** What the user decided about a recurring payment. `New`: not looked at yet. */
export type SubscriptionDecision = 'New' | 'Tracked' | 'Ignored';

/** The category of the latest charge. */
export interface SubscriptionCategoryDto {
  id: string;
  name: string;
  /** "#RRGGBB". */
  color: string;
}

/** A fixed price that changed with the latest charge. */
export interface SubscriptionPriceChangeDto {
  from: number;
  to: number;
  /** The first charge at the new price ("2026-08-20"). */
  since: string;
}

/**
 * A recurring payment that Finance found, with what the user decided about it (`GET /api/subscriptions`, Subscriptions
 * module of Hestia.Api).
 */
export interface SubscriptionDto {
  /** Stable for the same merchant and cadence: the id in the URLs. */
  id: string;
  /** The merchant as Finance names it ("NETFLIX.COM"). */
  merchant: string;
  /** The name that the user gave it, else the merchant. */
  name: string;
  cadence: RecurringCadence;
  amount: number;
  variableAmount: boolean;
  lastDate: string;
  nextDate: string;
  monthlyCost: number;
  yearlyCost: number;
  paymentStatus: RecurringStatus;
  category: SubscriptionCategoryDto | null;
  priceChange: SubscriptionPriceChangeDto | null;
  decision: SubscriptionDecision;
  /** A reminder (an alert) this many days before each charge; null for none. */
  remindDaysBefore: number | null;
  notes: string | null;
}

/** The New ones first, then Tracked, then Ignored; the stopped ones last in each group. */
export interface SubscriptionListDto {
  items: SubscriptionDto[];
  /** What the tracked subscriptions that are not stopped cost a month. */
  trackedMonthly: number;
  trackedYearly: number;
  /** The payments to look at: New and not stopped. */
  newCount: number;
}
