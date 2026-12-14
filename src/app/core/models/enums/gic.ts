/** How a GIC pays its interest (Finance.Contracts GicInterest). The rate is always the annual rate. */
export enum GicInterest {
  Simple = 'Simple',
  CompoundAnnually = 'CompoundAnnually',
  CompoundSemiAnnually = 'CompoundSemiAnnually',
  CompoundMonthly = 'CompoundMonthly',
  PaidMonthly = 'PaidMonthly',
  PaidAnnually = 'PaidAnnually',
}

/** What a payment of the issuer of a GIC is. */
export enum GicEventKind {
  InterestPayment = 'InterestPayment',
  Maturity = 'Maturity',
}

/** Where a GIC is in its term today. */
export enum GicStatus {
  Upcoming = 'Upcoming',
  Active = 'Active',
  Matured = 'Matured',
}

/** What a fixed-income product is. The rules are the same; a bond is not a deposit, so CDIC does not insure it. */
export enum GicKind {
  Gic = 'Gic',
  TermDeposit = 'TermDeposit',
  Bond = 'Bond',
}
