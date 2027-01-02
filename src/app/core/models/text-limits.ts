/** Longest text the API accepts (Finance.Contracts TextLimits). */
export const TEXT_LIMITS = {
  budgetName: 100,
  budgetDescription: 500,
  budgetMerchant: 100,
  transactionDescription: 200,
  categoryRuleKeyword: 100,
  accountName: 100,
  flowRuleKeyword: 100,
  categoryName: 50,
  transactionNote: 500,
  tagName: 40,
  gicIssuer: 100,
  gicNote: 500,
  goalName: 100,
  rateSource: 200,
} as const;
