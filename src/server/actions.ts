"use server";

import bcrypt from "bcryptjs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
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
  users,
  type Currency,
  type PersonEntryKind,
} from "@/db/schema";
import { createSession, destroySession, requireUser } from "@/lib/auth";
import { CURRENCIES, parseAmount, toBase } from "@/lib/money";
import { todayISO } from "@/lib/dates";
import { getRates } from "./data";

export type ActionResult = { ok?: boolean; error?: string; message?: string };

const currency = z.enum(["EUR", "USD"]);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const uuid = z.uuid();
const optionalText = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((v) => (v ? v : null));

function fail(error: unknown): ActionResult {
  if (error instanceof z.ZodError) return { error: error.issues[0]?.message ?? "Invalid input" };
  if (error instanceof Error && !("digest" in error)) return { error: error.message };
  throw error; // let Next.js handle redirects etc.
}

const form = (fd: FormData) => Object.fromEntries(fd.entries()) as Record<string, string>;

function money(value: string | undefined, label = "Amount") {
  const v = parseAmount(value ?? "");
  if (v === null) throw new Error(`${label} is not a number`);
  return v;
}

async function ownedAccount(userId: string, accountId: string) {
  const [acc] = await db.select().from(accounts).where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)));
  if (!acc) throw new Error("Account not found");
  return acc;
}

async function ownedCategory(userId: string, categoryId: string) {
  const [cat] = await db.select().from(categories).where(and(eq(categories.id, categoryId), eq(categories.userId, userId)));
  if (!cat) throw new Error("Category not found");
  return cat;
}

// ─── Auth ──────────────────────────────────────────────────────────────────

const DEFAULT_CATEGORIES: [string, string[]][] = [
  ["Bills", ["Rent / Mortgage", "Utilities", "Phone & Internet", "Subscriptions"]],
  ["Everyday", ["Groceries", "Transport & Fuel", "Eating out", "Household", "Personal care"]],
  ["Goals", ["Emergency fund", "Vacation", "Gifts"]],
  ["Debts", ["Loan payments", "Lending & borrowing"]],
];

export async function signUp(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const input = z
      .object({
        name: z.string().trim().min(1, "Enter your name").max(100),
        email: z.email("Enter a valid email").transform((e) => e.toLowerCase()),
        password: z.string().min(8, "Password must be at least 8 characters").max(200),
        baseCurrency: currency,
      })
      .parse(form(fd));
    const [exists] = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (exists) return { error: "An account with this email already exists" };

    const passwordHash = await bcrypt.hash(input.password, 12);
    const userId = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash, baseCurrency: input.baseCurrency })
        .returning({ id: users.id });
      // Starting exchange rate; the user can change it in Settings.
      const other: Currency = input.baseCurrency === "EUR" ? "USD" : "EUR";
      await tx.insert(exchangeRates).values({ userId: user.id, currency: other, rate: other === "USD" ? "0.86" : "1.16" });
      for (const [gi, [groupName, cats]] of DEFAULT_CATEGORIES.entries()) {
        const [g] = await tx.insert(categoryGroups).values({ userId: user.id, name: groupName, sortOrder: gi }).returning();
        await tx.insert(categories).values(cats.map((name, ci) => ({ userId: user.id, groupId: g.id, name, sortOrder: ci })));
      }
      return user.id;
    });
    await createSession(userId);
  } catch (e) {
    return fail(e);
  }
  redirect("/");
}

export async function logIn(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const { email, password } = z
      .object({ email: z.string().trim().toLowerCase(), password: z.string() })
      .parse(form(fd));
    const [user] = await db.select().from(users).where(eq(users.email, email));
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return { error: "Wrong email or password" };
    await createSession(user.id);
  } catch (e) {
    return fail(e);
  }
  redirect("/");
}

export async function logOut() {
  await destroySession();
  redirect("/login");
}

// ─── Settings ──────────────────────────────────────────────────────────────

export async function updateSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const input = z
      .object({ name: z.string().trim().min(1).max(100), baseCurrency: currency, rate: z.string() })
      .parse(form(fd));
    const rate = Number(input.rate.replace(",", "."));
    if (!Number.isFinite(rate) || rate <= 0) return { error: "Exchange rate must be a positive number" };
    const other: Currency = input.baseCurrency === "EUR" ? "USD" : "EUR";

    await db.transaction(async (tx) => {
      await tx.update(users).set({ name: input.name, baseCurrency: input.baseCurrency }).where(eq(users.id, user.id));
      await tx.delete(exchangeRates).where(eq(exchangeRates.userId, user.id));
      await tx.insert(exchangeRates).values({ userId: user.id, currency: other, rate: String(rate) });
      if (input.baseCurrency !== user.baseCurrency) {
        // Base currency changed: re-express every stored base amount and envelope.
        await tx.execute(sql`
          update transactions t set base_amount = case when a.currency = ${input.baseCurrency} then t.amount else round(t.amount * ${rate}) end
          from accounts a where a.id = t.account_id and t.user_id = ${user.id}`);
        await tx.execute(sql`update budget_assignments set amount = round(amount / ${rate}) where user_id = ${user.id}`);
        await tx.execute(sql`update categories set monthly_target = round(monthly_target / ${rate}) where user_id = ${user.id} and monthly_target is not null`);
      }
    });
    refresh();
    return { ok: true, message: "Settings saved" };
  } catch (e) {
    return fail(e);
  }
}

/** Re-convert all foreign-currency transactions with the current rate. */
export async function reconvertAll(): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const rates = await getRates(user.id);
    for (const c of CURRENCIES) {
      if (c === user.baseCurrency || !rates[c]) continue;
      await db.execute(sql`
        update transactions t set base_amount = round(t.amount * ${rates[c]})
        from accounts a where a.id = t.account_id and t.user_id = ${user.id} and a.currency = ${c}`);
    }
    refresh();
    return { ok: true, message: "All amounts re-converted with the current rate" };
  } catch (e) {
    return fail(e);
  }
}

// ─── Accounts ──────────────────────────────────────────────────────────────

const accountSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(100),
  institution: optionalText,
  type: z.enum(["checking", "savings", "cash", "wallet", "credit_card", "loan", "investment", "other"]),
  currency,
  onBudget: z.string().optional().transform((v) => v === "on"),
  notes: optionalText,
});

const debtSchema = z.object({
  interestRate: z.string().optional(),
  minimumPayment: z.string().optional(),
  originalAmount: z.string().optional(),
  startDate: z.string().optional(),
  termMonths: z.string().optional(),
  dueDay: z.string().optional(),
});

function parseDebt(raw: z.infer<typeof debtSchema>) {
  const rate = raw.interestRate ? Number(raw.interestRate.replace(",", ".")) : 0;
  if (!Number.isFinite(rate) || rate < 0 || rate > 200) throw new Error("Interest rate looks wrong");
  const term = raw.termMonths ? Number(raw.termMonths) : null;
  const due = raw.dueDay ? Number(raw.dueDay) : null;
  if (due !== null && (!Number.isInteger(due) || due < 1 || due > 31)) throw new Error("Due day must be 1–31");
  return {
    interestRate: String(rate),
    minimumPayment: Math.abs(raw.minimumPayment ? money(raw.minimumPayment, "Minimum payment") : 0),
    originalAmount: raw.originalAmount ? Math.abs(money(raw.originalAmount, "Original amount")) : null,
    startDate: raw.startDate || null,
    termMonths: term && Number.isInteger(term) ? term : null,
    dueDay: due,
  };
}

export async function createAccount(_: ActionResult, fd: FormData): Promise<ActionResult> {
  let id: string;
  try {
    const user = await requireUser();
    const data = form(fd);
    const input = accountSchema.parse(data);
    const isDebt = input.type === "loan" || input.type === "credit_card";
    // Balance as the user types it: for debts they type what they owe (positive).
    let opening = data.openingBalance ? money(data.openingBalance, "Starting balance") : 0;
    if (isDebt) opening = -Math.abs(opening);
    const openingDate = isoDate.parse(data.openingDate || todayISO());
    const rates = await getRates(user.id);
    const debt = isDebt ? parseDebt(debtSchema.parse(data)) : null;

    id = await db.transaction(async (tx) => {
      const [acc] = await tx.insert(accounts).values({ userId: user.id, ...input }).returning({ id: accounts.id });
      if (debt) await tx.insert(debtDetails).values({ accountId: acc.id, ...debt });
      if (opening !== 0) {
        await tx.insert(transactions).values({
          userId: user.id,
          accountId: acc.id,
          date: openingDate,
          payee: "Starting balance",
          isStartingBalance: true,
          // Money already in a budget account is available to assign.
          isIncome: input.onBudget && opening > 0,
          amount: opening,
          baseAmount: toBase(opening, input.currency, user.baseCurrency, rates),
          cleared: true,
        });
      }
      return acc.id;
    });
  } catch (e) {
    return fail(e);
  }
  redirect(`/accounts/${id}`);
}

export async function updateAccount(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const data = form(fd);
    const acc = await ownedAccount(user.id, uuid.parse(data.id));
    const input = accountSchema.omit({ currency: true, type: true }).parse(data);
    await db.update(accounts).set({ ...input, closed: data.closed === "on" }).where(eq(accounts.id, acc.id));
    if (acc.type === "loan" || acc.type === "credit_card") {
      const debt = parseDebt(debtSchema.parse(data));
      await db
        .insert(debtDetails)
        .values({ accountId: acc.id, ...debt })
        .onConflictDoUpdate({ target: debtDetails.accountId, set: debt });
    }
    refresh();
    return { ok: true, message: "Account saved" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteAccount(fd: FormData) {
  const user = await requireUser();
  const acc = await ownedAccount(user.id, uuid.parse(fd.get("id")));
  await db.transaction(async (tx) => {
    // Turn the other side of transfers into plain transactions.
    await tx
      .update(transactions)
      .set({ transferAccountId: null, transferTransactionId: null })
      .where(and(eq(transactions.userId, user.id), eq(transactions.transferAccountId, acc.id)));
    await tx.delete(accounts).where(eq(accounts.id, acc.id));
  });
  redirect("/accounts");
}

// ─── Transactions ──────────────────────────────────────────────────────────

/**
 * The category field encodes three things:
 *   "<uuid>"            an envelope
 *   "income"            income → Ready to assign
 *   "transfer:<uuid>"   a transfer to/from another account
 *   ""                  uncategorized
 */
async function resolveCategory(userId: string, value: string | undefined) {
  if (!value) return { categoryId: null, isIncome: false, transferTo: null as string | null };
  if (value === "income") return { categoryId: null, isIncome: true, transferTo: null };
  if (value.startsWith("transfer:")) return { categoryId: null, isIncome: false, transferTo: uuid.parse(value.slice(9)) };
  const cat = await ownedCategory(userId, uuid.parse(value));
  return { categoryId: cat.id, isIncome: false, transferTo: null };
}

const txSchema = z.object({
  accountId: uuid,
  date: isoDate,
  payee: optionalText,
  memo: optionalText,
  direction: z.enum(["out", "in"]),
  amount: z.string().min(1, "Enter an amount"),
  category: z.string().optional(),
  transferCategory: z.string().optional(),
  cleared: z.string().optional().transform((v) => v === "on"),
});

export async function saveTransaction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const data = form(fd);
    const input = txSchema.parse(data);
    const editId = data.id ? uuid.parse(data.id) : null;
    const account = await ownedAccount(user.id, input.accountId);
    const magnitude = Math.abs(money(input.amount));
    if (magnitude === 0) return { error: "Amount can't be zero" };
    const amount = input.direction === "out" ? -magnitude : magnitude;
    const rates = await getRates(user.id);
    const baseAmount = toBase(amount, account.currency, user.baseCurrency, rates);
    const cat = await resolveCategory(user.id, input.category);

    await db.transaction(async (tx) => {
      if (editId) {
        const [existing] = await tx.select().from(transactions).where(and(eq(transactions.id, editId), eq(transactions.userId, user.id)));
        if (!existing) throw new Error("Transaction not found");
        // Simplest correct way to edit a transfer: remove the old pair and write it again.
        if (existing.transferTransactionId) {
          await tx.delete(transactions).where(eq(transactions.id, existing.transferTransactionId));
        }
        await tx.delete(transactions).where(eq(transactions.id, editId));
      }

      const values = {
        userId: user.id,
        accountId: account.id,
        date: input.date,
        payee: input.payee,
        memo: input.memo,
        amount,
        baseAmount,
        cleared: input.cleared,
        isIncome: cat.isIncome,
        categoryId: cat.categoryId,
      };

      if (!cat.transferTo) {
        await tx.insert(transactions).values(editId ? { ...values, id: editId } : values);
        return;
      }

      const other = await ownedAccount(user.id, cat.transferTo);
      if (other.id === account.id) throw new Error("Pick a different account for the transfer");
      let otherAmount = -amount;
      if (other.currency !== account.currency) {
        const received = data.otherAmount ? Math.abs(money(data.otherAmount, "Amount received")) : null;
        otherAmount = received !== null
          ? Math.sign(-amount) * received
          : other.currency === user.baseCurrency
            ? -baseAmount
            : -Math.round(baseAmount / (rates[other.currency] ?? 1));
      }
      // A transfer from the budget to a tracking account (e.g. a loan payment) leaves the
      // budget, so it needs an envelope. Between two budget accounts it doesn't.
      const crossesBudget = account.onBudget !== other.onBudget;
      const envelope = crossesBudget && input.transferCategory ? (await ownedCategory(user.id, uuid.parse(input.transferCategory))).id : null;
      const payee = input.payee ?? `Transfer ${amount < 0 ? "to" : "from"} ${other.name}`;
      const [a] = await tx
        .insert(transactions)
        .values({ ...values, ...(editId ? { id: editId } : {}), payee, transferAccountId: other.id, categoryId: account.onBudget ? envelope : null })
        .returning({ id: transactions.id });
      const [b] = await tx
        .insert(transactions)
        .values({
          userId: user.id,
          accountId: other.id,
          date: input.date,
          payee: `Transfer ${otherAmount < 0 ? "to" : "from"} ${account.name}`,
          memo: input.memo,
          amount: otherAmount,
          baseAmount: -baseAmount,
          cleared: input.cleared,
          categoryId: other.onBudget ? envelope : null,
          transferAccountId: account.id,
          transferTransactionId: a.id,
        })
        .returning({ id: transactions.id });
      await tx.update(transactions).set({ transferTransactionId: b.id }).where(eq(transactions.id, a.id));
    });
    refresh();
    return { ok: true, message: editId ? "Transaction updated" : "Transaction added" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTransaction(fd: FormData) {
  const user = await requireUser();
  const id = uuid.parse(fd.get("id"));
  const [tx] = await db.select().from(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)));
  if (!tx) return;
  const ids = [tx.id, ...(tx.transferTransactionId ? [tx.transferTransactionId] : [])];
  await db.transaction(async (t) => {
    await t.update(personEntries).set({ transactionId: null }).where(inArray(personEntries.transactionId, ids));
    await t.delete(transactions).where(and(eq(transactions.userId, user.id), inArray(transactions.id, ids)));
  });
  refresh();
}

export async function toggleCleared(fd: FormData) {
  const user = await requireUser();
  const id = uuid.parse(fd.get("id"));
  await db
    .update(transactions)
    .set({ cleared: sql`not ${transactions.cleared}` })
    .where(and(eq(transactions.id, id), eq(transactions.userId, user.id)));
  refresh();
}

/** Bulk-set the category of several transactions (used after an import). */
export async function categorizeTransactions(fd: FormData) {
  const user = await requireUser();
  const ids = z.array(uuid).parse(fd.getAll("ids"));
  const value = String(fd.get("category") ?? "");
  if (!ids.length || value.startsWith("transfer:")) return;
  const cat = await resolveCategory(user.id, value);
  await db
    .update(transactions)
    .set({ categoryId: cat.categoryId, isIncome: cat.isIncome })
    .where(and(eq(transactions.userId, user.id), inArray(transactions.id, ids), sql`${transactions.transferAccountId} is null`));
  refresh();
}

// ─── Budget ────────────────────────────────────────────────────────────────

export async function assignToCategory(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const data = form(fd);
    const cat = await ownedCategory(user.id, uuid.parse(data.categoryId));
    const month = z.string().regex(/^\d{4}-\d{2}$/).parse(data.month);
    const amount = data.amount?.trim() ? money(data.amount) : 0;
    await db
      .insert(budgetAssignments)
      .values({ userId: user.id, categoryId: cat.id, month, amount })
      .onConflictDoUpdate({ target: [budgetAssignments.categoryId, budgetAssignments.month], set: { amount } });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/** Assign each envelope its monthly target (or last month's amount) for a month. */
export async function autoAssign(fd: FormData) {
  const user = await requireUser();
  const month = z.string().regex(/^\d{4}-\d{2}$/).parse(fd.get("month"));
  const mode = z.enum(["targets", "last-month"]).parse(fd.get("mode"));
  const cats = await db.select().from(categories).where(and(eq(categories.userId, user.id), eq(categories.hidden, false)));
  let amounts: { categoryId: string; amount: number }[] = [];
  if (mode === "targets") {
    amounts = cats.filter((c) => c.monthlyTarget).map((c) => ({ categoryId: c.id, amount: c.monthlyTarget! }));
  } else {
    const [y, m] = month.split("-").map(Number);
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
    const rows = await db
      .select()
      .from(budgetAssignments)
      .where(and(eq(budgetAssignments.userId, user.id), eq(budgetAssignments.month, prev)));
    amounts = rows.filter((r) => r.amount !== 0).map((r) => ({ categoryId: r.categoryId, amount: r.amount }));
  }
  for (const a of amounts) {
    await db
      .insert(budgetAssignments)
      .values({ userId: user.id, month, ...a })
      .onConflictDoUpdate({ target: [budgetAssignments.categoryId, budgetAssignments.month], set: { amount: a.amount } });
  }
  refresh();
}

export async function createCategoryGroup(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const name = z.string().trim().min(1, "Enter a name").max(100).parse(fd.get("name"));
    const [{ max }] = await db
      .select({ max: sql<number>`coalesce(max(${categoryGroups.sortOrder}), 0)`.mapWith(Number) })
      .from(categoryGroups)
      .where(eq(categoryGroups.userId, user.id));
    await db.insert(categoryGroups).values({ userId: user.id, name, sortOrder: max + 1 });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function createCategory(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const name = z.string().trim().min(1, "Enter a name").max(100).parse(fd.get("name"));
    const groupId = uuid.parse(fd.get("groupId"));
    const [g] = await db.select().from(categoryGroups).where(and(eq(categoryGroups.id, groupId), eq(categoryGroups.userId, user.id)));
    if (!g) return { error: "Group not found" };
    const [{ max }] = await db
      .select({ max: sql<number>`coalesce(max(${categories.sortOrder}), 0)`.mapWith(Number) })
      .from(categories)
      .where(eq(categories.groupId, g.id));
    await db.insert(categories).values({ userId: user.id, groupId: g.id, name, sortOrder: max + 1 });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateCategory(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const data = form(fd);
    const cat = await ownedCategory(user.id, uuid.parse(data.id));
    const name = z.string().trim().min(1, "Enter a name").max(100).parse(data.name);
    const target = data.monthlyTarget?.trim() ? Math.abs(money(data.monthlyTarget, "Target")) : null;
    await db
      .update(categories)
      .set({ name, monthlyTarget: target, hidden: data.hidden === "on" })
      .where(eq(categories.id, cat.id));
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteCategory(fd: FormData) {
  const user = await requireUser();
  const cat = await ownedCategory(user.id, uuid.parse(fd.get("id")));
  // Transactions keep existing and become uncategorized (FK is ON DELETE SET NULL).
  await db.delete(categories).where(eq(categories.id, cat.id));
  refresh();
}

export async function deleteCategoryGroup(fd: FormData) {
  const user = await requireUser();
  const id = uuid.parse(fd.get("id"));
  await db.delete(categoryGroups).where(and(eq(categoryGroups.id, id), eq(categoryGroups.userId, user.id)));
  refresh();
}

// ─── People (lent / borrowed) ──────────────────────────────────────────────

export async function createPerson(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const name = z.string().trim().min(1, "Enter a name").max(100).parse(fd.get("name"));
    await db.insert(people).values({ userId: user.id, name, notes: (fd.get("notes") as string) || null });
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePerson(fd: FormData) {
  const user = await requireUser();
  await db.delete(people).where(and(eq(people.id, uuid.parse(fd.get("id"))), eq(people.userId, user.id)));
  redirect("/people");
}

const SIGN: Record<PersonEntryKind, 1 | -1> = { lent: 1, borrowed: -1, repaid_to_me: -1, repaid_by_me: 1 };
// Money leaves my account when I lend or repay; arrives when I borrow or get repaid.
const ACCOUNT_SIGN: Record<PersonEntryKind, 1 | -1> = { lent: -1, borrowed: 1, repaid_to_me: 1, repaid_by_me: -1 };
const KIND_LABEL: Record<PersonEntryKind, string> = {
  lent: "Lent to",
  borrowed: "Borrowed from",
  repaid_to_me: "Repaid by",
  repaid_by_me: "Repaid to",
};

export async function addPersonEntry(_: ActionResult, fd: FormData): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const data = form(fd);
    const input = z
      .object({
        personId: uuid,
        kind: z.enum(["lent", "borrowed", "repaid_to_me", "repaid_by_me"]),
        date: isoDate,
        amount: z.string().min(1, "Enter an amount"),
        currency,
        description: optionalText,
        accountId: z.string().optional(),
      })
      .parse(data);
    const [person] = await db.select().from(people).where(and(eq(people.id, input.personId), eq(people.userId, user.id)));
    if (!person) return { error: "Person not found" };
    const magnitude = Math.abs(money(input.amount));
    if (magnitude === 0) return { error: "Amount can't be zero" };

    await db.transaction(async (tx) => {
      let transactionId: string | null = null;
      let entryCurrency: Currency = input.currency;
      if (input.accountId) {
        // Also record the money moving in or out of one of my accounts.
        const acc = await ownedAccount(user.id, uuid.parse(input.accountId));
        entryCurrency = acc.currency;
        const amount = ACCOUNT_SIGN[input.kind] * magnitude;
        const rates = await getRates(user.id);
        let categoryId: string | null = null;
        if (acc.onBudget) {
          const [lending] = await tx
            .select({ id: categories.id })
            .from(categories)
            .where(and(eq(categories.userId, user.id), eq(categories.name, "Lending & borrowing")))
            .limit(1);
          categoryId = lending?.id ?? null;
        }
        const [t] = await tx
          .insert(transactions)
          .values({
            userId: user.id,
            accountId: acc.id,
            date: input.date,
            payee: `${KIND_LABEL[input.kind]} ${person.name}`,
            memo: input.description,
            amount,
            baseAmount: toBase(amount, acc.currency, user.baseCurrency, rates),
            categoryId,
          })
          .returning({ id: transactions.id });
        transactionId = t.id;
      }
      await tx.insert(personEntries).values({
        userId: user.id,
        personId: person.id,
        kind: input.kind,
        date: input.date,
        amount: SIGN[input.kind] * magnitude,
        currency: entryCurrency,
        description: input.description,
        transactionId,
      });
    });
    refresh();
    return { ok: true, message: "Saved" };
  } catch (e) {
    return fail(e);
  }
}

export async function deletePersonEntry(fd: FormData) {
  const user = await requireUser();
  const id = uuid.parse(fd.get("id"));
  const removeTx = fd.get("removeTransaction") === "on";
  const [entry] = await db.select().from(personEntries).where(and(eq(personEntries.id, id), eq(personEntries.userId, user.id)));
  if (!entry) return;
  await db.transaction(async (tx) => {
    await tx.delete(personEntries).where(eq(personEntries.id, entry.id));
    if (removeTx && entry.transactionId) {
      await tx.delete(transactions).where(and(eq(transactions.id, entry.transactionId), eq(transactions.userId, user.id)));
    }
  });
  refresh();
}

// ─── CSV import ────────────────────────────────────────────────────────────

const importRow = z.object({
  date: isoDate,
  payee: z.string().max(200),
  memo: z.string().max(500),
  amount: z.number().int(),
  hash: z.string().max(1000),
});

export type ImportResult = ActionResult & { imported?: number; duplicates?: number; importId?: string };

export async function commitImport(input: {
  accountId: string;
  fileName: string;
  format: string;
  rows: z.infer<typeof importRow>[];
}): Promise<ImportResult> {
  try {
    const user = await requireUser();
    const account = await ownedAccount(user.id, uuid.parse(input.accountId));
    const rows = z.array(importRow).max(20_000).parse(input.rows);
    if (!rows.length) return { error: "Nothing to import" };
    const rates = await getRates(user.id);

    const result = await db.transaction(async (tx) => {
      const [imp] = await tx
        .insert(imports)
        .values({ userId: user.id, accountId: account.id, fileName: input.fileName.slice(0, 200), format: input.format.slice(0, 50) })
        .returning({ id: imports.id });
      let imported = 0;
      for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500);
        const inserted = await tx
          .insert(transactions)
          .values(
            chunk.map((r) => ({
              userId: user.id,
              accountId: account.id,
              date: r.date,
              payee: r.payee || r.memo.slice(0, 200) || null,
              memo: r.payee ? r.memo || null : null,
              amount: r.amount,
              baseAmount: toBase(r.amount, account.currency, user.baseCurrency, rates),
              cleared: true,
              importId: imp.id,
              importHash: r.hash,
            })),
          )
          .onConflictDoNothing({ target: [transactions.accountId, transactions.importHash] })
          .returning({ id: transactions.id });
        imported += inserted.length;
      }
      await tx.update(imports).set({ imported, skipped: rows.length - imported }).where(eq(imports.id, imp.id));
      return { imported, duplicates: rows.length - imported, importId: imp.id };
    });
    refresh();
    return { ok: true, ...result };
  } catch (e) {
    return fail(e);
  }
}

export async function undoImport(fd: FormData) {
  const user = await requireUser();
  const id = uuid.parse(fd.get("id"));
  await db.transaction(async (tx) => {
    await tx.delete(transactions).where(and(eq(transactions.userId, user.id), eq(transactions.importId, id)));
    await tx.delete(imports).where(and(eq(imports.id, id), eq(imports.userId, user.id)));
  });
  refresh();
}
