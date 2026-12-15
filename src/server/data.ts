import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  accounts,
  budgetAssignments,
  categories,
  categoryGroups,
  debtDetails,
  exchangeRates,
  imports,
  people,
  personEntries,
  transactions,
  type Currency,
} from "@/db/schema";
import { computeBudgetMonth } from "@/lib/budget";
import { addMonths, monthEnd, monthStart, monthsBetween } from "@/lib/dates";

/**
 * Read-side data access. Every function takes the signed-in user's id and filters by it,
 * so one user can never read another user's rows.
 */

export async function getRates(userId: string) {
  const rows = await db.select().from(exchangeRates).where(eq(exchangeRates.userId, userId));
  const rates: Partial<Record<Currency, number>> = {};
  for (const r of rows) rates[r.currency] = Number(r.rate);
  return rates;
}

export type AccountWithBalance = Awaited<ReturnType<typeof listAccounts>>[number];

export async function listAccounts(userId: string, opts: { includeClosed?: boolean } = {}) {
  const rows = await db
    .select({
      account: accounts,
      balance: sql<number>`coalesce(sum(${transactions.amount}), 0)`.mapWith(Number),
      baseBalance: sql<number>`coalesce(sum(${transactions.baseAmount}), 0)`.mapWith(Number),
      cleared: sql<number>`coalesce(sum(${transactions.amount}) filter (where ${transactions.cleared}), 0)`.mapWith(Number),
      count: sql<number>`count(${transactions.id})`.mapWith(Number),
    })
    .from(accounts)
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .where(
      and(eq(accounts.userId, userId), opts.includeClosed ? undefined : eq(accounts.closed, false)),
    )
    .groupBy(accounts.id)
    .orderBy(asc(accounts.closed), asc(accounts.sortOrder), asc(accounts.createdAt));
  return rows.map((r) => ({ ...r.account, balance: r.balance, baseBalance: r.baseBalance, clearedBalance: r.cleared, transactionCount: r.count }));
}

export async function getAccount(userId: string, accountId: string) {
  const [row] = await db
    .select()
    .from(accounts)
    .leftJoin(debtDetails, eq(debtDetails.accountId, accounts.id))
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)));
  if (!row) return null;
  return { ...row.accounts, debt: row.debt_details };
}

export async function listCategoryTree(userId: string) {
  const [groups, cats] = await Promise.all([
    db.select().from(categoryGroups).where(eq(categoryGroups.userId, userId)).orderBy(asc(categoryGroups.sortOrder), asc(categoryGroups.name)),
    db.select().from(categories).where(eq(categories.userId, userId)).orderBy(asc(categories.sortOrder), asc(categories.name)),
  ]);
  return groups.map((g) => ({ ...g, categories: cats.filter((c) => c.groupId === g.id) }));
}

export type TransactionFilter = {
  accountId?: string;
  categoryId?: string;
  month?: string;
  search?: string;
  limit?: number;
};

export async function listTransactions(userId: string, f: TransactionFilter = {}) {
  const where = [eq(transactions.userId, userId)];
  if (f.accountId) where.push(eq(transactions.accountId, f.accountId));
  if (f.categoryId) where.push(eq(transactions.categoryId, f.categoryId));
  if (f.month) {
    where.push(gte(transactions.date, monthStart(f.month)));
    where.push(lte(transactions.date, monthEnd(f.month)));
  }
  if (f.search) {
    const q = `%${f.search.replace(/[%_]/g, "")}%`;
    where.push(or(ilike(transactions.payee, q), ilike(transactions.memo, q))!);
  }
  return db
    .select({
      id: transactions.id,
      date: transactions.date,
      payee: transactions.payee,
      memo: transactions.memo,
      amount: transactions.amount,
      baseAmount: transactions.baseAmount,
      cleared: transactions.cleared,
      isIncome: transactions.isIncome,
      categoryId: transactions.categoryId,
      categoryName: categories.name,
      accountId: transactions.accountId,
      accountName: accounts.name,
      currency: accounts.currency,
      transferAccountId: transactions.transferAccountId,
      importId: transactions.importId,
    })
    .from(transactions)
    .innerJoin(accounts, eq(accounts.id, transactions.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(and(...where))
    .orderBy(desc(transactions.date), desc(transactions.createdAt))
    .limit(f.limit ?? 500);
}

export type TransactionRow = Awaited<ReturnType<typeof listTransactions>>[number];

/** Envelope budget for one month. */
export async function getBudget(userId: string, month: string) {
  const end = monthEnd(month);
  const monthExpr = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;

  const [tree, assignments, activity, income, uncategorized] = await Promise.all([
    listCategoryTree(userId),
    db
      .select({ categoryId: budgetAssignments.categoryId, month: budgetAssignments.month, amount: budgetAssignments.amount })
      .from(budgetAssignments)
      .where(and(eq(budgetAssignments.userId, userId), lte(budgetAssignments.month, month))),
    db
      .select({
        categoryId: sql<string>`${transactions.categoryId}`,
        month: monthExpr,
        amount: sql<number>`sum(${transactions.baseAmount})`.mapWith(Number),
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.onBudget, true),
          sql`${transactions.categoryId} is not null`,
          lte(transactions.date, end),
        ),
      )
      .groupBy(transactions.categoryId, monthExpr),
    db
      .select({ total: sql<number>`coalesce(sum(${transactions.baseAmount}), 0)`.mapWith(Number) })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(and(eq(transactions.userId, userId), eq(accounts.onBudget, true), eq(transactions.isIncome, true), lte(transactions.date, end))),
    // Uncategorized money moving in or out of the budget (not transfers between budget accounts).
    db
      .select({
        total: sql<number>`coalesce(sum(${transactions.baseAmount}), 0)`.mapWith(Number),
        count: sql<number>`count(*)`.mapWith(Number),
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(sql`accounts as other`, sql`other.id = ${transactions.transferAccountId}`)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(accounts.onBudget, true),
          eq(transactions.isIncome, false),
          sql`${transactions.categoryId} is null`,
          sql`(${transactions.transferAccountId} is null or other.on_budget = false)`,
          gte(transactions.date, monthStart(month)),
          lte(transactions.date, end),
        ),
      ),
  ]);

  const categoryIds = tree.flatMap((g) => g.categories.map((c) => c.id));
  const result = computeBudgetMonth({
    month,
    categoryIds,
    assignments,
    activity,
    incomeThroughMonth: income[0]?.total ?? 0,
  });
  return { tree, ...result, uncategorized: uncategorized[0] ?? { total: 0, count: 0 } };
}

/** Totals per month for reports, in base currency. */
export async function getMonthlyTotals(userId: string, from: string, to: string) {
  const monthExpr = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;
  const rows = await db
    .select({
      month: monthExpr,
      income: sql<number>`coalesce(sum(${transactions.baseAmount}) filter (where ${transactions.isIncome} and not ${transactions.isStartingBalance}), 0)`.mapWith(Number),
      spending: sql<number>`coalesce(-sum(${transactions.baseAmount}) filter (where ${transactions.categoryId} is not null), 0)`.mapWith(Number),
    })
    .from(transactions)
    .where(and(eq(transactions.userId, userId), gte(transactions.date, monthStart(from)), lte(transactions.date, monthEnd(to))))
    .groupBy(monthExpr);
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  return monthsBetween(from, to).map((m) => ({
    month: m,
    income: byMonth.get(m)?.income ?? 0,
    spending: byMonth.get(m)?.spending ?? 0,
  }));
}

export async function getSpendingByCategory(userId: string, from: string, to: string) {
  const rows = await db
    .select({
      categoryId: categories.id,
      category: categories.name,
      group: categoryGroups.name,
      total: sql<number>`-sum(${transactions.baseAmount})`.mapWith(Number),
    })
    .from(transactions)
    .innerJoin(categories, eq(categories.id, transactions.categoryId))
    .innerJoin(categoryGroups, eq(categoryGroups.id, categories.groupId))
    .where(and(eq(transactions.userId, userId), gte(transactions.date, from), lte(transactions.date, to)))
    .groupBy(categories.id, categoryGroups.name)
    .orderBy(sql`4 desc`);
  return rows.filter((r) => r.total > 0);
}

/** Net worth at the end of each month (sum of all account balances, base currency). */
export async function getNetWorthSeries(userId: string, from: string, to: string) {
  const months = monthsBetween(from, to);
  const monthExpr = sql<string>`to_char(${transactions.date}, 'YYYY-MM')`;
  const [before, rows] = await Promise.all([
    db
      .select({
        assets: sql<number>`coalesce(sum(${transactions.baseAmount}) filter (where ${accounts.type} not in ('loan','credit_card')), 0)`.mapWith(Number),
        debts: sql<number>`coalesce(sum(${transactions.baseAmount}) filter (where ${accounts.type} in ('loan','credit_card')), 0)`.mapWith(Number),
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(and(eq(transactions.userId, userId), sql`${transactions.date} < ${monthStart(from)}`)),
    db
      .select({
        month: monthExpr,
        assets: sql<number>`coalesce(sum(${transactions.baseAmount}) filter (where ${accounts.type} not in ('loan','credit_card')), 0)`.mapWith(Number),
        debts: sql<number>`coalesce(sum(${transactions.baseAmount}) filter (where ${accounts.type} in ('loan','credit_card')), 0)`.mapWith(Number),
      })
      .from(transactions)
      .innerJoin(accounts, eq(accounts.id, transactions.accountId))
      .where(and(eq(transactions.userId, userId), gte(transactions.date, monthStart(from)), lte(transactions.date, monthEnd(to))))
      .groupBy(monthExpr),
  ]);
  const byMonth = new Map(rows.map((r) => [r.month, r]));
  let assets = before[0]?.assets ?? 0;
  let debts = before[0]?.debts ?? 0;
  return months.map((m) => {
    assets += byMonth.get(m)?.assets ?? 0;
    debts += byMonth.get(m)?.debts ?? 0;
    return { month: m, assets, debts: -debts, netWorth: assets + debts };
  });
}

export async function listPeopleWithBalances(userId: string) {
  const [ppl, sums] = await Promise.all([
    db.select().from(people).where(eq(people.userId, userId)).orderBy(asc(people.name)),
    db
      .select({
        personId: personEntries.personId,
        currency: personEntries.currency,
        total: sql<number>`sum(${personEntries.amount})`.mapWith(Number),
        last: sql<string>`max(${personEntries.date})`,
      })
      .from(personEntries)
      .where(eq(personEntries.userId, userId))
      .groupBy(personEntries.personId, personEntries.currency),
  ]);
  return ppl.map((p) => {
    const mine = sums.filter((s) => s.personId === p.id);
    return {
      ...p,
      balances: mine.filter((s) => s.total !== 0).map((s) => ({ currency: s.currency, amount: s.total })),
      lastActivity: mine.reduce<string | null>((a, s) => (!a || s.last > a ? s.last : a), null),
    };
  });
}

export async function getPerson(userId: string, personId: string) {
  const [person] = await db.select().from(people).where(and(eq(people.id, personId), eq(people.userId, userId)));
  if (!person) return null;
  const entries = await db
    .select({
      entry: personEntries,
      accountName: accounts.name,
    })
    .from(personEntries)
    .leftJoin(transactions, eq(transactions.id, personEntries.transactionId))
    .leftJoin(accounts, eq(accounts.id, transactions.accountId))
    .where(eq(personEntries.personId, personId))
    .orderBy(desc(personEntries.date), desc(personEntries.createdAt));
  return { person, entries: entries.map((e) => ({ ...e.entry, accountName: e.accountName })) };
}

export async function listDebtAccounts(userId: string) {
  const accs = await listAccounts(userId);
  const debts = accs.filter((a) => a.type === "loan" || a.type === "credit_card");
  if (!debts.length) return [];
  const details = await db.select().from(debtDetails).where(inArray(debtDetails.accountId, debts.map((d) => d.id)));
  return debts.map((d) => ({ ...d, debt: details.find((x) => x.accountId === d.id) ?? null }));
}

export async function listImports(userId: string) {
  return db
    .select({ imp: imports, accountName: accounts.name })
    .from(imports)
    .innerJoin(accounts, eq(accounts.id, imports.accountId))
    .where(eq(imports.userId, userId))
    .orderBy(desc(imports.createdAt))
    .limit(20);
}

/** Months the user has data for, to bound month pickers. */
export async function getFirstMonth(userId: string, fallback: string) {
  const [row] = await db
    .select({ first: sql<string | null>`min(${transactions.date})` })
    .from(transactions)
    .where(eq(transactions.userId, userId));
  return row?.first ? row.first.slice(0, 7) : fallback;
}

export { addMonths };

/** Serializable lists for transaction forms. */
export async function getFormOptions(userId: string) {
  const [accs, tree] = await Promise.all([listAccounts(userId), listCategoryTree(userId)]);
  return {
    accounts: accs.map((a) => ({ id: a.id, name: a.name, currency: a.currency, onBudget: a.onBudget })),
    groups: tree.map((g) => ({
      id: g.id,
      name: g.name,
      categories: g.categories.filter((c) => !c.hidden).map((c) => ({ id: c.id, name: c.name })),
    })),
  };
}
