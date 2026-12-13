/** The CPI of one month. */
export interface PriceIndexMonth {
  /** The first day of the month: "2026-10-01". */
  month: string;
  /** The index (2002 = 100). */
  value: number;
  /** True for a value entered by hand. */
  manual: boolean;
  /** The inflation of the 12 months to this month in percent; null without the value of a year before. */
  annualRate: number | null;
}

/** The CPI of Canada that the real returns use: from the Bank of Canada, and months entered by hand. */
export interface InflationReport {
  /** "Bank of Canada". */
  source: string;
  series: string;
  lastMonth: string | null;
  /** The inflation of the 12 months to the last month in percent. */
  annualRate: number | null;
  /** When the values last came from the bank since the server started. */
  lastRefresh: string | null;
  /** Why the last read failed; null when it worked. */
  lastError: string | null;
  /** Newest first. */
  months: PriceIndexMonth[];
}
