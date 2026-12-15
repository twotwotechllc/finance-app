import Link from "next/link";
import { Suspense } from "react";
import { Empty, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { currentMonth, formatDate, monthEnd, monthLabel, monthStart } from "@/lib/dates";
import { getBudget, getSpendingByCategory, listAccounts, listTransactions } from "@/server/data";

export const metadata = { title: "Overview" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const user = await requireUser();
  const month = currentMonth();
  const cur = user.baseCurrency;
  const [accounts, budget, recent, spending] = await Promise.all([
    listAccounts(user.id),
    getBudget(user.id, month),
    listTransactions(user.id, { limit: 8 }),
    getSpendingByCategory(user.id, monthStart(month), monthEnd(month)),
  ]);

  if (!accounts.length) {
    return (
      <>
        <PageHeader title={`Hi ${user.name.split(" ")[0]}`} />
        <Empty title="Let's set up your money">
          <p className="mb-4">Start by adding your accounts: your bank accounts, cash, PayPal and Paysera wallets, and any loans or cards.</p>
          <Link href="/accounts/new" className="btn-primary">Add your first account</Link>
        </Empty>
      </>
    );
  }

  const isDebt = (t: string) => t === "loan" || t === "credit_card";
  const assets = accounts.filter((a) => !isDebt(a.type)).reduce((s, a) => s + a.baseBalance, 0);
  const debts = accounts.filter((a) => isDebt(a.type)).reduce((s, a) => s + a.baseBalance, 0);
  const spent = spending.reduce((s, c) => s + c.total, 0);
  const overspent = budget.tree.flatMap((g) => g.categories).filter((c) => (budget.envelopes.get(c.id)?.available ?? 0) < 0);

  return (
    <>
      <PageHeader title={`Hi ${user.name.split(" ")[0]}`} subtitle={monthLabel(month)} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Net worth" hint={<>Assets <Money value={assets} currency={cur} /> · Debts <Money value={-debts} currency={cur} /></>}>
          <Money value={assets + debts} currency={cur} />
        </Stat>
        <Stat label="Ready to assign" hint={<Link href="/budget" className="hover:underline">Open budget</Link>}>
          <Money value={budget.readyToAssign} currency={cur} className={budget.readyToAssign < 0 ? "text-red-700" : ""} />
        </Stat>
        <Stat label="Spent this month" hint={<Link href="/reports?range=1" className="hover:underline">See report</Link>}>
          <Money value={spent} currency={cur} />
        </Stat>
        <Stat label="Overspent envelopes">
          <span className={overspent.length ? "text-red-700" : "text-emerald-700"}>{overspent.length}</span>
        </Stat>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <h2 className="font-medium">Accounts</h2>
            <Link href="/accounts" className="text-sm text-stone-500 hover:underline">All</Link>
          </div>
          <div className="divide-y divide-stone-100">
            {accounts.map((a) => (
              <Link key={a.id} href={`/accounts/${a.id}`} className="flex justify-between px-4 py-2 text-sm hover:bg-stone-50">
                <span>{a.name}</span>
                <Money value={a.balance} currency={a.currency} className={a.balance < 0 ? "text-red-700" : ""} />
              </Link>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <h2 className="font-medium">Recent transactions</h2>
            <Link href="/transactions" className="text-sm text-stone-500 hover:underline">All</Link>
          </div>
          <div className="divide-y divide-stone-100">
            {recent.map((t) => (
              <div key={t.id} className="flex justify-between gap-4 px-4 py-2 text-sm">
                <div className="min-w-0">
                  <div className="truncate">{t.payee ?? "—"}</div>
                  <div className="text-xs text-stone-500">{formatDate(t.date)} · {t.accountName}</div>
                </div>
                <Money value={t.amount} currency={t.currency} className={t.amount > 0 ? "text-emerald-700" : ""} />
              </div>
            ))}
            {!recent.length && <p className="px-4 py-6 text-center text-sm text-stone-500">No transactions yet.</p>}
          </div>
        </section>

        {overspent.length > 0 && (
          <section className="card lg:col-span-2">
            <div className="border-b border-stone-100 px-4 py-3 font-medium">Overspent envelopes</div>
            <div className="divide-y divide-stone-100">
              {overspent.map((c) => (
                <div key={c.id} className="flex justify-between px-4 py-2 text-sm">
                  <span>{c.name}</span>
                  <Money value={budget.envelopes.get(c.id)!.available} currency={cur} className="text-red-700" />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
