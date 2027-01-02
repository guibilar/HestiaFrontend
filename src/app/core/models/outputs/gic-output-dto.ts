import { GicEventKind, GicInterest, GicKind, GicStatus } from '../enums/gic';
import { RegisteredPlan } from '../enums/registered-plan';

/** A GIC with its amounts today. */
export interface GicOutputDto {
  id: string;
  accountId: string;
  accountName: string;
  /** The registered plan of its account. */
  plan: RegisteredPlan;
  issuer: string;
  principal: number;
  /** The annual rate in percent. */
  rate: number;
  /** "2026-01-01". */
  startDate: string;
  maturityDate: string;
  interest: GicInterest;
  cashable: boolean;
  /** GIC, term deposit, or bond. Not sent by a server from before kinds. */
  kind?: GicKind;
  /** The day a cashable GIC was cashed before its maturity, or null: its term ends on that day. */
  cashedOn?: string | null;
  note: string | null;
  status: GicStatus;
  termDays: number;
  /** 0 when matured. */
  daysToMaturity: number;
  /** The principal and the interest that is earned and not paid out. */
  value: number;
  interestEarned: number;
  interestPaidOut: number;
  /** What the issuer pays at maturity. */
  maturityValue: number;
  /** All interest of the term. */
  totalInterest: number;
  /** The effective annual yield in percent. */
  annualYield: number;
  /** The GIC that this one renews, or null. Not sent by a server from before renewals. */
  renewedFromId?: string | null;
  /** The GIC that renews this one, or null: at maturity the money comes back. */
  renewedToId?: string | null;
  /** The chequing or savings account that the money comes from and goes back to: Money adds the payments there. */
  cashAccountId?: string | null;
  cashAccountName?: string | null;
  /** The savings goal that it counts for, or null. */
  goalId?: string | null;
}

/** What matures in one calendar year. */
export interface GicLadderYear {
  year: number;
  count: number;
  principal: number;
  maturityValue: number;
}

/** The GICs that are not matured, by maturity, with what matures in each year. */
export interface GicLadderReport {
  /** The day of the amounts: "2026-10-15". */
  asOf: string;
  count: number;
  totalPrincipal: number;
  totalValue: number;
  totalMaturityValue: number;
  totalInterest: number;
  /** Weighted by principal; null without GICs. */
  averageRate: number | null;
  averageDaysToMaturity: number | null;
  nextMaturity: GicOutputDto | null;
  rungs: GicOutputDto[];
  /** From the first maturity to the last; a year without one has zeros. */
  years: GicLadderYear[];
}

export interface GicLadderPreviewRung {
  years: number;
  rate: number;
  principal: number;
  maturityDate: string;
  maturityValue: number;
  totalInterest: number;
  annualYield: number;
}

/** A ladder that was calculated and not stored. */
export interface GicLadderPreview {
  startDate: string;
  interest: GicInterest;
  amount: number;
  totalMaturityValue: number;
  totalInterest: number;
  averageRate: number;
  rungs: GicLadderPreviewRung[];
  years: GicLadderYear[];
}

/** A payment of the issuer of a GIC on a day: the interest of a period, or the maturity. */
export interface GicEvent {
  gicId: string;
  issuer: string;
  accountId: string;
  accountName: string;
  /** "2026-11-15". */
  date: string;
  kind: GicEventKind;
  /** At maturity: the principal and the interest that was not paid before. */
  amount: number;
}

/** `GET /api/Reports/gic-tax`: the GIC interest that is income of a calendar year (Canadian rules). */
export interface GicTaxReport {
  year: number;
  /** Outside a registered plan: what the T5 slips show. */
  taxableInterest: number;
  /** In a TFSA, RRSP or FHSA. */
  shelteredInterest: number;
  /** Taxable first, then by issuer. */
  gics: GicTaxLine[];
}

export interface GicTaxLine {
  gicId: string;
  issuer: string;
  accountName: string;
  plan: RegisteredPlan;
  interest: GicInterest;
  maturityDate: string;
  amount: number;
  taxable: boolean;
}

/** `GET /api/Reports/gic-insurance`: the GICs that are not matured, by issuer and plan, against the CDIC limit. */
export interface GicInsuranceReport {
  limit: number;
  /** Over the limit first. */
  groups: GicInsuranceGroup[];
}

export interface GicInsuranceGroup {
  issuer: string;
  plan: RegisteredPlan;
  count: number;
  value: number;
  maturityValue: number;
  /** 0 within the limit. */
  overLimit: number;
  /** From 95% of the limit. */
  nearLimit?: boolean;
  gicIds: string[];
}

/** A return over a time, in percent a year. */
export interface GicReturn {
  /** The first day of the money. "2026-10-15". */
  from: string;
  /** The maturity date, or today for an active GIC. */
  to: string;
  /** The XIRR of the money in and out; null for less than a day. */
  nominal: number | null;
  /** The inflation a year over the same time; null without the CPI of a month of it. */
  inflation: number | null;
  /** The return a year after inflation; null like `inflation`. */
  real: number | null;
}

export interface GicReturnLine extends GicReturn {
  gicId: string;
  issuer: string;
  accountName: string;
  status: GicStatus;
  principal: number;
}

/** What the GICs that are bought earned a year, before and after inflation. */
export interface GicReturnsReport {
  asOf: string;
  /** The last month with a CPI value ("2026-10-01"): later months use its value. */
  inflationTo: string | null;
  /** All GICs together; null without a GIC that is bought. */
  total: GicReturn | null;
  /** By maturity date. */
  gics: GicReturnLine[];
}
