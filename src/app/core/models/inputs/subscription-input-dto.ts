/** `PUT /api/subscriptions/{id}`. To go back to New, the client deletes the decision. */
export interface SubscriptionInputDto {
  decision: 'Tracked' | 'Ignored';
  /** At most 100 characters; null: the merchant. */
  name: string | null;
  /** 0 to 60; null: no reminder. */
  remindDaysBefore: number | null;
  /** At most 1000 characters. */
  notes: string | null;
}

export const SUBSCRIPTION_LIMITS = { name: 100, notes: 1000, remindDaysBefore: 60 } as const;
