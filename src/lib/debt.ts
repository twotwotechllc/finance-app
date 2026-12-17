/**
 * Debt payoff math (pure). Balances are positive amounts owed, in minor units.
 * Interest compounds monthly at APR / 12.
 */

export type DebtInput = {
  id: string;
  name: string;
  balance: number; // owed, > 0
  apr: number; // percent, e.g. 6.5
  minimumPayment: number;
};

export type PayoffResult = {
  months: number | null; // null = never paid off (payment does not cover interest)
  totalInterest: number;
  payoffMonthIndex: Map<string, number>; // debt id → month number (1-based) it is cleared
  schedule: { month: number; balance: number }[]; // total remaining after each month
};

const MAX_MONTHS = 600;

export function monthlyInterest(balance: number, apr: number) {
  return Math.round((balance * apr) / 100 / 12);
}

/**
 * Simulate paying off a set of debts. Each month every debt gets its minimum payment and
 * the extra amount (plus minimums freed up by cleared debts) goes to one target debt:
 * - "avalanche": highest interest rate first (cheapest overall)
 * - "snowball": smallest balance first (quick wins)
 */
export function simulatePayoff(
  debts: DebtInput[],
  extraPerMonth: number,
  strategy: "avalanche" | "snowball",
): PayoffResult {
  const live = debts
    .filter((d) => d.balance > 0)
    .map((d) => ({ ...d, remaining: d.balance }));
  const payoffMonthIndex = new Map<string, number>();
  const schedule: PayoffResult["schedule"] = [];
  let totalInterest = 0;
  const budget = live.reduce((s, d) => s + d.minimumPayment, 0) + extraPerMonth;

  let month = 0;
  while (live.some((d) => d.remaining > 0)) {
    month += 1;
    if (month > MAX_MONTHS) {
      return { months: null, totalInterest, payoffMonthIndex, schedule };
    }
    for (const d of live) {
      if (d.remaining <= 0) continue;
      const interest = monthlyInterest(d.remaining, d.apr);
      d.remaining += interest;
      totalInterest += interest;
    }
    let pool = budget;
    // Minimum payments first.
    for (const d of live) {
      if (d.remaining <= 0) continue;
      const pay = Math.min(d.minimumPayment, d.remaining, pool);
      d.remaining -= pay;
      pool -= pay;
    }
    // Then everything left to the target debts in priority order.
    const order = live
      .filter((d) => d.remaining > 0)
      .sort((a, b) =>
        strategy === "avalanche" ? b.apr - a.apr || a.remaining - b.remaining : a.remaining - b.remaining || b.apr - a.apr,
      );
    for (const d of order) {
      if (pool <= 0) break;
      const pay = Math.min(pool, d.remaining);
      d.remaining -= pay;
      pool -= pay;
    }
    for (const d of live) {
      if (d.remaining <= 0 && !payoffMonthIndex.has(d.id)) payoffMonthIndex.set(d.id, month);
    }
    const total = live.reduce((s, d) => s + Math.max(0, d.remaining), 0);
    schedule.push({ month, balance: total });
    // Payment doesn't even cover interest: the debt would grow forever.
    if (month > 1 && total >= schedule[month - 2].balance && pool === 0 && budget > 0) {
      const grew = schedule.length >= 12 && total >= schedule[schedule.length - 12].balance;
      if (grew) return { months: null, totalInterest, payoffMonthIndex, schedule };
    }
    if (budget === 0) return { months: null, totalInterest, payoffMonthIndex, schedule };
  }
  return { months: month, totalInterest, payoffMonthIndex, schedule };
}
