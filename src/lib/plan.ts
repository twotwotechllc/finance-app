/** Free plan limits. Pro (and the 14-day trial) has none. */
export const FREE_LIMITS = { accounts: 3, envelopes: 12, reportMonths: 3 } as const;

/** Account types that need Pro (the loan and credit-card payoff tools). */
export const PRO_ACCOUNT_TYPES = ["loan", "credit_card"] as const;

export const PRICES = { monthly: 3.99, yearly: 34.99, currency: "EUR" } as const;

export function trialDaysLeft(trialEndsAt: Date, now = new Date()) {
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - now.getTime()) / 86_400_000));
}
