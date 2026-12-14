import { GicInterest, GicKind } from '../enums/gic';

/** A GIC: a principal at a fixed annual rate, from a start date to a maturity date. */
export interface GicInputDto {
  /** A savings or investment account. */
  accountId: string;
  issuer: string;
  principal: number;
  /** The annual rate in percent: 4.25 is 4.25% a year. */
  rate: number;
  /** "2026-10-15". */
  startDate: string;
  /** After the start date, at most ten years later. */
  maturityDate: string;
  interest: GicInterest;
  cashable: boolean;
  note?: string | null;
  /** The chequing or savings account that the money comes from and goes back to; Money adds the payments there. */
  cashAccountId?: string | null;
  /** GIC when left out. */
  kind?: GicKind;
}

/** The cash out of a cashable GIC before its maturity. */
export interface GicCashOutInputDto {
  /** "2026-10-15"; today when left out. */
  date?: string;
}

/** A ladder to try before buying: one amount split equally over the rungs. */
export interface GicLadderPreviewInputDto {
  amount: number;
  /** Today when left out. */
  startDate?: string;
  interest: GicInterest;
  rungs: { years: number; rate: number }[];
}
