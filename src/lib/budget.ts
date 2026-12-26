/**
 * Envelope budgeting math (pure, no database access).
 *
 * Rules (kept deliberately simple for Phase 1):
 * - Income on on-budget accounts goes to "Ready to assign".
 * - Ready to assign (month M) = all income up to the end of M − everything assigned up to M.
 * - An envelope's available amount = everything assigned to it up to M + all its activity
 *   up to M. Overspending (negative available) carries forward into the next month, so the
 *   envelope has to be topped up; money is never created or lost.
 */

export type MonthAmount = { categoryId: string; month: string; amount: number };

export type EnvelopeRow = {
  categoryId: string;
  assigned: number; // this month
  activity: number; // this month (negative = spending)
  available: number; // cumulative, carried over
};

export type BudgetMonth = {
  month: string;
  readyToAssign: number;
  totalAssigned: number;
  totalActivity: number;
  totalAvailable: number;
  envelopes: Map<string, EnvelopeRow>;
};

export function computeBudgetMonth(input: {
  month: string;
  categoryIds: string[];
  assignments: MonthAmount[]; // any months; later months are ignored
  activity: MonthAmount[]; // any months; later months are ignored
  incomeThroughMonth: number; // total income dated on or before the end of `month`
}): BudgetMonth {
  const { month } = input;
  const envelopes = new Map<string, EnvelopeRow>();
  for (const id of input.categoryIds) {
    envelopes.set(id, { categoryId: id, assigned: 0, activity: 0, available: 0 });
  }
  const row = (id: string) => {
    let r = envelopes.get(id);
    if (!r) {
      r = { categoryId: id, assigned: 0, activity: 0, available: 0 };
      envelopes.set(id, r);
    }
    return r;
  };

  let assignedToDate = 0;
  for (const a of input.assignments) {
    if (a.month > month) continue;
    const r = row(a.categoryId);
    r.available += a.amount;
    assignedToDate += a.amount;
    if (a.month === month) r.assigned += a.amount;
  }
  for (const a of input.activity) {
    if (a.month > month) continue;
    const r = row(a.categoryId);
    r.available += a.amount;
    if (a.month === month) r.activity += a.amount;
  }

  let totalAssigned = 0;
  let totalActivity = 0;
  let totalAvailable = 0;
  for (const r of envelopes.values()) {
    totalAssigned += r.assigned;
    totalActivity += r.activity;
    totalAvailable += r.available;
  }

  return {
    month,
    readyToAssign: input.incomeThroughMonth - assignedToDate,
    totalAssigned,
    totalActivity,
    totalAvailable,
    envelopes,
  };
}
