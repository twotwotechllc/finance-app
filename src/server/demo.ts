"use server";

import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { accounts, budgetAssignments, debtDetails, exchangeRates, people, personEntries, transactions, users } from "@/db/schema";
import { createSession, destroySession, getOptionalUser } from "@/lib/auth";
import { addMonths, currentMonth, todayISO } from "@/lib/dates";
import { getLang } from "@/lib/i18n/server";
import { TEMPLATES } from "@/lib/templates";
import { applyTemplate, type Tx } from "./seed";

/**
 * "Try the demo": a throwaway account filled with three months of realistic data.
 * Demo accounts are deleted a day after they were created.
 */
export async function startDemo() {
  await db.delete(users).where(sql`${users.isDemo} and ${users.createdAt} < now() - interval '1 day'`);
  const lang = await getLang();
  const [user] = await db
    .insert(users)
    .values({
      name: "Demo",
      email: `demo-${randomBytes(8).toString("hex")}@demo.invalid`,
      isDemo: true,
      language: lang,
      country: "XK",
      baseCurrency: "EUR",
      focus: ["debt", "people"],
      onboardedAt: new Date(),
    })
    .returning({ id: users.id });
  await db.transaction((tx) => seedDemo(tx, user.id, lang));
  await createSession(user.id);
  redirect("/");
}

/** Leave the demo: delete its data right away and go to sign-up. */
export async function leaveDemo() {
  const user = await getOptionalUser();
  await destroySession();
  if (user?.isDemo) await db.delete(users).where(sql`${users.id} = ${user.id} and ${users.isDemo}`);
  redirect("/signup");
}

// Small deterministic random generator so every demo looks alike.
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

async function seedDemo(tx: Tx, userId: string, lang: "en" | "sq") {
  const rand = rng(42);
  const between = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 100);
  const ids = await applyTemplate(tx, userId, "standard", lang);
  // Look up envelope ids by their English name, whatever the language.
  const enToLocal = new Map(TEMPLATES.standard.flatMap((g) => g.categories.map((c) => [c.en, c[lang]] as const)));
  const cat = (en: string) => ids[enToLocal.get(en) ?? en] ?? null;
  const L = (en: string, sq: string) => (lang === "sq" ? sq : en);

  await tx.insert(exchangeRates).values({ userId, currency: "USD", rate: "0.86" });
  const USD = 0.86;

  const mk = async (name: string, type: (typeof accounts.$inferInsert)["type"], currency: string, onBudget: boolean, institution?: string) => {
    const [a] = await tx.insert(accounts).values({ userId, name, type, currency, onBudget, institution }).returning({ id: accounts.id });
    return a.id;
  };
  const checking = await mk(L("ProCredit current account", "ProCredit llogaria rrjedhëse"), "checking", "EUR", true, "ProCredit Bank");
  const cash = await mk(L("Cash", "Para në dorë"), "cash", "EUR", true);
  const savings = await mk(L("BPB savings", "Kursimet BPB"), "savings", "EUR", true, "BPB");
  const paypal = await mk("PayPal", "wallet", "USD", true, "PayPal");
  const card = await mk(L("Credit card", "Kartela e kreditit"), "credit_card", "EUR", true, "ProCredit Bank");
  const loan = await mk(L("Car loan", "Kredia për veturë"), "loan", "EUR", false, "BPB");
  await tx.insert(debtDetails).values([
    { accountId: card, interestRate: "18.9", minimumPayment: 4000, dueDay: 15 },
    { accountId: loan, interestRate: "6.9", minimumPayment: 21000, originalAmount: 900000, termMonths: 48, dueDay: 10 },
  ]);

  const today = todayISO();
  const thisMonth = currentMonth();
  const start = addMonths(thisMonth, -2);
  const rows: (typeof transactions.$inferInsert)[] = [];
  const add = (accountId: string, date: string, payee: string, amount: number, category: string | null, extra: Partial<typeof transactions.$inferInsert> = {}) => {
    if (date > today) return;
    const isUsd = accountId === paypal;
    rows.push({
      userId,
      accountId,
      date,
      payee,
      amount,
      baseAmount: isUsd ? Math.round(amount * USD) : amount,
      categoryId: category ? cat(category) : null,
      cleared: date < today,
      ...extra,
    });
  };

  const startDate = `${start}-01`;
  const opening = { isStartingBalance: true, isIncome: true, payee: L("Starting balance", "Gjendja fillestare") };
  add(checking, startDate, opening.payee, 185000, null, opening);
  add(cash, startDate, opening.payee, 15000, null, opening);
  add(savings, startDate, opening.payee, 320000, null, opening);
  add(paypal, startDate, opening.payee, 8500, null, opening);
  add(card, startDate, opening.payee, -43000, null, { ...opening, isIncome: false });
  add(loan, startDate, opening.payee, -640000, null, { ...opening, isIncome: false });

  const groceries = ["Viva Fresh", "Interex", "Albi Market", "Meridian", "ETC"];
  const eating = ["Soma Book Station", "Pizzeria Napoli", "Liburnia", "Te Komiteti"];
  const transfers: { from: string; to: string; date: string; amount: number; envelope: string | null; memo: string }[] = [];
  for (let m = 0; m < 3; m++) {
    const month = addMonths(start, m);
    const d = (day: number) => `${month}-${String(day).padStart(2, "0")}`;
    add(checking, d(1), L("Salary", "Paga"), 145000, null, { isIncome: true });
    add(checking, d(2), L("Landlord – rent", "Qiradhënësi – qiraja"), -35000, "Rent / Mortgage");
    add(checking, d(6), "KEDS", -between(45, 72), "Electricity & heating");
    add(checking, d(8), "Vala", -2000, "Phone & Internet");
    add(checking, d(8), "IPKO", -2500, "Phone & Internet");
    add(checking, d(12), "Ujësjellësi Prishtina", -between(9, 14), "Water & waste");
    add(paypal, d(14), "Netflix", -1399, "Subscriptions");
    add(paypal, d(20), "Spotify", -1099, "Subscriptions");
    for (let i = 0; i < 7; i++) add(i % 3 === 0 ? cash : card, d(3 + i * 4), groceries[i % groceries.length], -between(12, 58), "Groceries");
    for (let i = 0; i < 3; i++) add(checking, d(5 + i * 9), i === 1 ? "Kastrati" : "Petrol Company", -between(35, 50), "Fuel & transport");
    for (let i = 0; i < 4; i++) add(i % 2 ? cash : card, d(4 + i * 7), eating[i], -between(6, 24), "Eating out");
    add(card, d(17), "Albi Mall", -between(25, 70), "Household");
    add(card, d(23), L("Pharmacy", "Barnatore"), -between(6, 18), "Health");
    add(cash, d(25), L("Barber", "Berberi"), -800, "Personal care");
    transfers.push({ from: checking, to: loan, date: d(10), amount: 21000, envelope: "Loan payments", memo: L("Car loan payment", "Pagesa e kredisë") });
    transfers.push({ from: checking, to: card, date: d(15), amount: 15000, envelope: null, memo: L("Credit card payment", "Pagesa e kartelës") });
    transfers.push({ from: checking, to: savings, date: d(2), amount: 15000, envelope: null, memo: L("Monthly saving", "Kursimi mujor") });
    transfers.push({ from: checking, to: cash, date: d(3), amount: 20000, envelope: null, memo: L("ATM withdrawal", "Tërheqje nga bankomati") });

    // Budget: assign the month's money to envelopes.
    const plan: [string, number][] = [
      ["Rent / Mortgage", 35000], ["Electricity & heating", 7000], ["Water & waste", 1500], ["Phone & Internet", 4500],
      ["Subscriptions", 2200], ["Insurance", 2000], ["Groceries", 30000], ["Fuel & transport", 13000], ["Eating out", 7000],
      ["Household", 5000], ["Personal care", 1500], ["Clothing", 3000], ["Health", 2000], ["Emergency fund", m === 0 ? 330000 : 10000],
      ["Vacation", 5000], ["Gifts & holidays", 2500], ["Loan payments", 21000], ["Credit card", 4000],
    ];
    await tx.insert(budgetAssignments).values(
      plan.filter(([n]) => cat(n)).map(([n, amount]) => ({ userId, categoryId: cat(n)!, month, amount })),
    );
  }

  await tx.insert(transactions).values(rows);
  for (const t of transfers) {
    if (t.date > today) continue;
    const [a] = await tx
      .insert(transactions)
      .values({ userId, accountId: t.from, date: t.date, payee: t.memo, amount: -t.amount, baseAmount: -t.amount, categoryId: t.envelope ? cat(t.envelope) : null, transferAccountId: t.to, cleared: true })
      .returning({ id: transactions.id });
    const [b] = await tx
      .insert(transactions)
      .values({ userId, accountId: t.to, date: t.date, payee: t.memo, amount: t.amount, baseAmount: t.amount, transferAccountId: t.from, transferTransactionId: a.id, cleared: true })
      .returning({ id: transactions.id });
    await tx.update(transactions).set({ transferTransactionId: b.id }).where(eq(transactions.id, a.id));
  }

  const [arben] = await tx.insert(people).values({ userId, name: "Arben" }).returning({ id: people.id });
  const [drita] = await tx.insert(people).values({ userId, name: "Drita" }).returning({ id: people.id });
  await tx.insert(personEntries).values([
    { userId, personId: arben.id, kind: "lent", date: `${start}-18`, amount: 10000, currency: "EUR", description: L("For his car repair", "Për riparimin e veturës") },
    { userId, personId: arben.id, kind: "repaid_to_me", date: `${addMonths(start, 1)}-05`, amount: -4000, currency: "EUR", description: null },
    { userId, personId: drita.id, kind: "borrowed", date: `${addMonths(start, 1)}-21`, amount: -5000, currency: "EUR", description: L("Concert tickets", "Bileta koncerti") },
  ]);
}
