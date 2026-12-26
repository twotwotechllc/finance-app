import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Empty, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { addMonths, currentMonth, formatDate, monthEnd, monthLabel, monthStart, todayISO } from "@/lib/dates";
import type { T } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n/server";
import { FOCUS_AREAS } from "@/lib/templates";
import { getBudget, getSpendingByCategory, listAccounts, listDebtAccounts, listPeopleWithBalances, listTransactions } from "@/server/data";
import { convertWith, currentRates } from "@/server/fx";

export const metadata = { title: "Overview" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Overview />
    </Suspense>
  );
}

function Section({ title, href, linkLabel, children, wide = false }: { title: string; href?: string; linkLabel?: string; children: ReactNode; wide?: boolean }) {
  return (
    <section className={`card ${wide ? "lg:col-span-2" : ""}`}>
      <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
        <h2 className="font-medium">{title}</h2>
        {href && <Link href={href} className="text-sm text-stone-500 hover:underline">{linkLabel}</Link>}
      </div>
      {children}
    </section>
  );
}

const GOAL_GROUP = /goal|saving|qëllim|kursim/i;
const EMERGENCY = /emergency|emergjent|safety|rezerv/i;

async function Overview() {
  const user = await requireUser();
  const [t, lang] = await Promise.all([getT(), getLang()]);
  const month = currentMonth();
  const cur = user.baseCurrency;
  const focus = FOCUS_AREAS.filter((f) => user.focus.includes(f) && (user.pro || (f !== "debt" && f !== "people")));
  const [accounts, budget, recent, spending, debts, ppl, rates] = await Promise.all([
    listAccounts(user.id),
    getBudget(user.id, month),
    listTransactions(user.id, { limit: 8 }),
    getSpendingByCategory(user.id, monthStart(month), monthEnd(month)),
    focus.includes("debt") ? listDebtAccounts(user.id) : Promise.resolve([]),
    focus.includes("people") ? listPeopleWithBalances(user.id) : Promise.resolve([]),
    currentRates(user.id, cur),
  ]);
  // Last three full months of spending, for the safety-net section.
  const pastSpending = focus.includes("emergency") ? await getSpendingByCategory(user.id, monthStart(addMonths(month, -3)), monthEnd(addMonths(month, -1))) : [];
  const firstName = user.name.split(" ")[0];

  if (!accounts.length) {
    return (
      <>
        <PageHeader title={t("Hi {name}", { name: firstName })} />
        <Empty title={t("Let's set up your money")}>
          <p className="mb-4">{t("Start by adding your accounts: your bank accounts, cash, PayPal and Paysera wallets, and any loans or cards.")}</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/accounts/new" className="btn-primary">{t("Add your first account")}</Link>
            <Link href="/import" className="btn-secondary">{t("Import CSV")}</Link>
          </div>
        </Empty>
      </>
    );
  }

  const conv = (v: number, c: string) => convertWith(rates, v, c) ?? 0;
  const isDebt = (type: string) => type === "loan" || type === "credit_card";
  const assets = accounts.filter((a) => !isDebt(a.type)).reduce((s, a) => s + a.baseBalance, 0);
  const debtTotal = accounts.filter((a) => isDebt(a.type)).reduce((s, a) => s + a.baseBalance, 0);
  const spent = spending.reduce((s, c) => s + c.total, 0);
  const overspent = budget.tree.flatMap((g) => g.categories).filter((c) => (budget.envelopes.get(c.id)?.available ?? 0) < 0);

  const focusSections: Record<(typeof FOCUS_AREAS)[number], () => ReactNode> = {
    paycheck: () => {
      const isGoal = new Set(budget.tree.filter((g) => GOAL_GROUP.test(g.name)).flatMap((g) => g.categories.map((c) => c.id)));
      const left = budget.tree
        .flatMap((g) => g.categories)
        .filter((c) => !isGoal.has(c.id) && !EMERGENCY.test(c.name))
        .reduce((s, c) => s + Math.max(0, budget.envelopes.get(c.id)?.available ?? 0), 0);
      const today = Number(todayISO().slice(8, 10));
      const daysLeft = Math.max(1, Number(monthEnd(month).slice(8, 10)) - today + 1);
      return (
        <Section key="paycheck" title={t("Left to spend this month")} href="/budget" linkLabel={t("Open budget")}>
          <div className="grid grid-cols-2 gap-3 px-4 py-3 text-sm">
            <div>
              <div className="text-xs text-stone-500">{t("In your spending envelopes")}</div>
              <Money value={left} currency={cur} className="text-lg font-semibold" />
            </div>
            <div>
              <div className="text-xs text-stone-500">{t("Per day until month end")}</div>
              <Money value={Math.floor(left / daysLeft)} currency={cur} className="text-lg font-semibold text-emerald-700" />
              <div className="text-xs text-stone-500">{t("{n} days left", { n: daysLeft })}</div>
            </div>
          </div>
          {budget.readyToAssign > 0 && (
            <p className="border-t border-stone-100 px-4 py-2 text-xs text-stone-500">
              {t("Ready to assign")}: <Money value={budget.readyToAssign} currency={cur} className="font-medium text-stone-800" />
            </p>
          )}
        </Section>
      );
    },
    emergency: () => {
      const fundIds = budget.tree.flatMap((g) => g.categories).filter((c) => EMERGENCY.test(c.name));
      const inEnvelopes = fundIds.reduce((s, c) => s + Math.max(0, budget.envelopes.get(c.id)?.available ?? 0), 0);
      const inSavings = accounts.filter((a) => a.type === "savings").reduce((s, a) => s + Math.max(0, a.baseBalance), 0);
      const saved = Math.max(inEnvelopes, inSavings);
      const avg = Math.round((pastSpending.reduce((s, c) => s + c.total, 0) || spent) / (pastSpending.length ? 3 : 1));
      const months = avg > 0 ? saved / avg : 0;
      const pct = Math.min(100, Math.round((months / 6) * 100));
      return (
        <Section key="emergency" title={t("Safety net")} href="/budget" linkLabel={t("Open budget")}>
          <div className="space-y-2 px-4 py-3 text-sm">
            {!fundIds.length && !inSavings ? (
              <p className="text-stone-500">{t("Add an “Emergency fund” envelope or a savings account to track your safety net.")}</p>
            ) : (
              <>
                <div className="flex justify-between"><span>{t("Set aside")}</span><Money value={saved} currency={cur} className="font-semibold" /></div>
                <div className="flex justify-between text-stone-500"><span>{t("Average monthly spending")}</span><Money value={avg} currency={cur} /></div>
                {avg > 0 && (
                  <>
                    <div className="mt-1 h-1.5 rounded bg-stone-100"><div className="h-1.5 rounded bg-emerald-500" style={{ width: `${pct}%` }} /></div>
                    <div className="flex justify-between text-xs text-stone-500">
                      <span className="font-medium text-stone-800">{t("Covers {n} months", { n: months.toFixed(1) })}</span>
                      <span>{t("Aim for 3 to 6 months of expenses.")}</span>
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </Section>
      );
    },
    debt: () => <DebtSection key="debt" t={t} cur={cur} debts={debts.map((d) => ({ id: d.id, name: d.name, owed: Math.max(0, conv(-d.balance, d.currency)), payment: conv(d.debt?.minimumPayment ?? 0, d.currency), apr: Number(d.debt?.interestRate ?? 0) }))} />,
    save: () => {
      const goals = budget.tree
        .filter((g) => GOAL_GROUP.test(g.name))
        .flatMap((g) => g.categories)
        .map((c) => ({ ...c, available: budget.envelopes.get(c.id)?.available ?? 0 }));
      const savingsAccounts = accounts.filter((a) => a.type === "savings");
      return (
        <Section key="save" title={t("Savings & goals")} href="/budget" linkLabel={t("Open budget")}>
          <div className="px-4 py-3 text-sm">
            {savingsAccounts.length > 0 && (
              <div className="mb-2 flex justify-between font-medium">
                <span>{t("In savings accounts")}</span>
                <Money value={savingsAccounts.reduce((s, a) => s + a.baseBalance, 0)} currency={cur} />
              </div>
            )}
            {goals.length === 0 && <p className="text-stone-500">{t("Add envelopes in a “Goals” group and give them a monthly target to see progress here.")}</p>}
            <div className="space-y-2">
              {goals.slice(0, 6).map((g) => {
                const target = g.monthlyTarget ? g.monthlyTarget * 12 : null;
                const pct = target ? Math.min(100, Math.max(0, Math.round((g.available / target) * 100))) : null;
                return (
                  <div key={g.id}>
                    <div className="flex justify-between"><span>{g.name}</span><Money value={g.available} currency={cur} /></div>
                    {pct !== null && <div className="mt-1 h-1.5 rounded bg-stone-100"><div className="h-1.5 rounded bg-emerald-500" style={{ width: `${pct}%` }} /></div>}
                  </div>
                );
              })}
            </div>
          </div>
        </Section>
      );
    },
    people: () => {
      const balances = ppl.map((p) => ({ id: p.id, name: p.name, net: p.balances.reduce((s, b) => s + conv(b.amount, b.currency), 0) })).filter((p) => p.net !== 0);
      const owedToMe = balances.filter((b) => b.net > 0).reduce((s, b) => s + b.net, 0);
      const iOwe = balances.filter((b) => b.net < 0).reduce((s, b) => s - b.net, 0);
      return (
        <Section key="people" title={t("Lent & borrowed")} href="/people" linkLabel={t("All")}>
          <div className="grid grid-cols-2 gap-3 px-4 pt-3 text-sm">
            <div><div className="text-xs text-stone-500">{t("Others owe me")}</div><Money value={owedToMe} currency={cur} className="font-semibold text-emerald-700" /></div>
            <div><div className="text-xs text-stone-500">{t("I owe others")}</div><Money value={iOwe} currency={cur} className="font-semibold text-red-700" /></div>
          </div>
          <div className="divide-y divide-stone-100 px-4 py-2 text-sm">
            {balances.length === 0 && <p className="py-2 text-stone-500">{t("All settled.")}</p>}
            {balances.slice(0, 5).map((b) => (
              <Link key={b.id} href={`/people/${b.id}`} className="flex justify-between py-1.5 hover:underline">
                <span>{b.name}</span>
                <span className="text-xs text-stone-500">{b.net > 0 ? t("owes you") : t("you owe")} <Money value={Math.abs(b.net)} currency={cur} className="text-sm text-stone-900" /></span>
              </Link>
            ))}
          </div>
        </Section>
      );
    },
    spending: () => (
      <Section key="spending" title={t("Where your money went this month")} href="/reports?range=1" linkLabel={t("Reports")}>
        <div className="space-y-2 px-4 py-3 text-sm">
          {spending.length === 0 && <p className="text-stone-500">{t("No categorized spending in this period.")}</p>}
          {spending.slice(0, 6).map((c) => (
            <div key={c.category}>
              <div className="flex justify-between"><span>{c.category}</span><Money value={c.total} currency={cur} /></div>
              <div className="mt-1 h-1.5 rounded bg-stone-100"><div className="h-1.5 rounded bg-[var(--color-chart-1)]" style={{ width: `${Math.round((c.total / spending[0].total) * 100)}%` }} /></div>
            </div>
          ))}
        </div>
      </Section>
    ),
  };

  return (
    <>
      <PageHeader title={t("Hi {name}", { name: firstName })} subtitle={monthLabel(month, "long", lang)} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t("Net worth")} hint={<>{t("Assets")} <Money value={assets} currency={cur} /> · {t("Debts")} <Money value={-debtTotal} currency={cur} /></>}>
          <Money value={assets + debtTotal} currency={cur} />
        </Stat>
        <Stat label={t("Ready to assign")} hint={<Link href="/budget" className="hover:underline">{t("Open budget")}</Link>}>
          <Money value={budget.readyToAssign} currency={cur} className={budget.readyToAssign < 0 ? "text-red-700" : ""} />
        </Stat>
        <Stat label={t("Spent this month")} hint={<Link href="/reports?range=1" className="hover:underline">{t("See report")}</Link>}>
          <Money value={spent} currency={cur} />
        </Stat>
        <Stat label={t("Overspent envelopes")}>
          <span className={overspent.length ? "text-red-700" : "text-emerald-700"}>{overspent.length}</span>
        </Stat>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {focus.map((f) => focusSections[f]())}

        {overspent.length > 0 && (
          <Section title={t("Overspent envelopes")} href="/budget" linkLabel={t("Open budget")}>
            <div className="divide-y divide-stone-100">
              {overspent.map((c) => (
                <div key={c.id} className="flex justify-between px-4 py-2 text-sm">
                  <span>{c.name}</span>
                  <Money value={budget.envelopes.get(c.id)!.available} currency={cur} className="text-red-700" />
                </div>
              ))}
            </div>
          </Section>
        )}

        <Section title={t("Accounts")} href="/accounts" linkLabel={t("All")}>
          <div className="divide-y divide-stone-100">
            {accounts.map((a) => (
              <Link key={a.id} href={`/accounts/${a.id}`} className="flex justify-between px-4 py-2 text-sm hover:bg-stone-50">
                <span>{a.name}</span>
                <Money value={a.balance} currency={a.currency} className={a.balance < 0 ? "text-red-700" : ""} />
              </Link>
            ))}
          </div>
        </Section>

        <Section title={t("Recent transactions")} href="/transactions" linkLabel={t("All")}>
          <div className="divide-y divide-stone-100">
            {recent.map((tx) => (
              <div key={tx.id} className="flex justify-between gap-4 px-4 py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{tx.payee ?? "—"}</div>
                  <div className="text-xs text-stone-500">{formatDate(tx.date, lang)} · {tx.accountName}</div>
                </div>
                <Money value={tx.amount} currency={tx.currency} className={tx.amount > 0 ? "text-emerald-700" : ""} />
              </div>
            ))}
            {!recent.length && <p className="px-4 py-6 text-center text-sm text-stone-500">{t("No transactions yet.")}</p>}
          </div>
        </Section>
      </div>
    </>
  );
}

function DebtSection({ t, cur, debts }: { t: T; cur: string; debts: { id: string; name: string; owed: number; payment: number; apr: number }[] }) {
  const total = debts.reduce((s, d) => s + d.owed, 0);
  const payments = debts.reduce((s, d) => s + d.payment, 0);
  return (
    <Section title={t("Debts & loans")} href="/debts" linkLabel={t("Payoff planner")}>
      {debts.length === 0 ? (
        <p className="px-4 py-4 text-sm text-stone-500">{t("Add a loan, mortgage or credit card as an account. Enter the interest rate and monthly payment to see your payoff date.")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 px-4 pt-3 text-sm">
            <div><div className="text-xs text-stone-500">{t("Total owed")}</div><Money value={total} currency={cur} className="font-semibold" /></div>
            <div><div className="text-xs text-stone-500">{t("Monthly payments")}</div><Money value={payments} currency={cur} className="font-semibold" /></div>
          </div>
          <div className="divide-y divide-stone-100 px-4 py-2 text-sm">
            {debts.map((d) => (
              <Link key={d.id} href={`/accounts/${d.id}`} className="flex justify-between py-1.5 hover:underline">
                <span>{d.name} {d.apr > 0 && <span className="text-xs text-stone-500">· {d.apr}%</span>}</span>
                <Money value={d.owed} currency={cur} />
              </Link>
            ))}
          </div>
        </>
      )}
    </Section>
  );
}
