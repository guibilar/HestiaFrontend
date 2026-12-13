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
