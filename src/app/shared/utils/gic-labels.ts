import { GicInterest, GicKind } from '../../core/models/enums/gic';

export const GIC_INTEREST_LABELS: Record<GicInterest, string> = {
  [GicInterest.CompoundAnnually]: 'Compounded yearly',
  [GicInterest.CompoundSemiAnnually]: 'Compounded every 6 months',
  [GicInterest.CompoundMonthly]: 'Compounded monthly',
  [GicInterest.Simple]: 'Simple, paid at maturity',
  [GicInterest.PaidAnnually]: 'Paid out yearly',
  [GicInterest.PaidMonthly]: 'Paid out monthly',
};

/** The order of the choices in a form: the most common first. */
export const GIC_INTERESTS: readonly GicInterest[] = [
  GicInterest.CompoundAnnually,
  GicInterest.CompoundSemiAnnually,
  GicInterest.CompoundMonthly,
  GicInterest.Simple,
  GicInterest.PaidAnnually,
  GicInterest.PaidMonthly,
];

export const GIC_KIND_LABELS: Record<GicKind, string> = {
  [GicKind.Gic]: 'GIC',
  [GicKind.TermDeposit]: 'Term deposit',
  [GicKind.Bond]: 'Bond',
};

/** The order of the kinds in a form. */
export const GIC_KINDS: readonly GicKind[] = [GicKind.Gic, GicKind.TermDeposit, GicKind.Bond];

/** "GIC", "Term deposit", "Bond": the kind of a product (a GIC from a server before kinds). */
export function kindLabel(kind: GicKind | undefined): string {
  return GIC_KIND_LABELS[kind ?? GicKind.Gic];
}

/** "4.25%": a rate without the zeros at its end. */
export function formatRate(rate: number): string {
  return `${Number(rate.toFixed(3))}%`;
}

/** "12 days", "5 months", "1 year", "2 years 3 months": about how long a number of days is. */
export function formatTimeLeft(days: number): string {
  if (days < 60) return `${days} ${days === 1 ? 'day' : 'days'}`;
  const months = Math.round(days / 30.4375);
  if (months < 12) return `${months} months`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const whole = `${years} ${years === 1 ? 'year' : 'years'}`;
  return rest === 0 ? whole : `${whole} ${rest} ${rest === 1 ? 'month' : 'months'}`;
}
