/** The terms that a plan can use, in months; 0 is the notice account. */
export const GOAL_TERMS: readonly number[] = [0, 3, 6, 9, 12, 24, 36, 48, 60];

/** "Notice account", "9 months", "1 year", "5 years". */
export function termLabel(months: number): string {
  if (months === 0) return 'Notice account';
  if (months < 12) return `${months} months`;
  return months === 12 ? '1 year' : `${months / 12} years`;
}
