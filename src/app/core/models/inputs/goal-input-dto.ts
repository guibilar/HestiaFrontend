/** A savings goal: an amount to have on a purchase date, with one deposit a month. */
export interface GoalInputDto {
  name: string;
  targetAmount: number;
  purchaseDate: string;
  monthlyDeposit: number;
  /** Before the purchase date; the other deposits are on the same day of the next months. */
  firstDepositDate: string;
  startAmount: number;
  issuer: string;
  bufferDays: number;
  /** Only then the plan uses the FHSA. */
  firstHome: boolean;
  archived: boolean;
}

/** The rates of one bank on a day. */
export interface SavingsRatesInputDto {
  issuer: string;
  effectiveDate: string;
  source: string | null;
  /** 0 months is the notice account. */
  rates: { termMonths: number; rate: number }[];
}

export interface SavingsProfileInputDto {
  marginalTaxRate: number | null;
  fhsaDeposits: number | null;
}

export interface SavingsLimitsInputDto {
  fhsa: number;
  tfsa: number;
  depositInsurance: number;
}
