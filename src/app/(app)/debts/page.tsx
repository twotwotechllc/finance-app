import Link from "next/link";
import { Suspense } from "react";
import { PayoffPlanner } from "@/components/payoff-planner";
import { Empty, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ProGate } from "@/components/pro-gate";
import { getT } from "@/lib/i18n/server";
import { simulatePayoff } from "@/lib/debt";
import { currentMonth } from "@/lib/dates";
import { convertWith, currentRates } from "@/server/fx";
import { listDebtAccounts, listPeopleWithBalances } from "@/server/data";

export const metadata = { title: "Debts & loans" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <DebtsPage />
    </Suspense>
  );
}

async function DebtsPage() {
  const user = await requireUser();
  if (!user.pro) {
    const t = await getT();
    return <ProGate t={t} title={t("Debts & loans are part of Pro")} text={t("Track loans and credit cards, see your debt-free date and plan extra payments. Upgrade to Pro to use the payoff planner.")} />;
  }
  const t = await getT();
  const [debts, rates, ppl] = await Promise.all([listDebtAccounts(user.id), currentRates(user.id, user.baseCurrency), listPeopleWithBalances(user.id)]);
  const cur = user.baseCurrency;
  const conv = (v: number, c: string) => convertWith(rates, v, c) ?? 0;
  const owedToPeople = ppl.flatMap((p) => p.balances).filter((b) => b.amount < 0).reduce((s, b) => s + conv(-b.amount, b.currency), 0);

  const inputs = debts.map((d) => ({
    id: d.id,
    name: d.name,
    balance: Math.max(0, conv(-d.balance, d.currency)),
    apr: Number(d.debt?.interestRate ?? 0),
    minimumPayment: conv(d.debt?.minimumPayment ?? 0, d.currency),
  }));
  const totalOwed = inputs.reduce((s, d) => s + d.balance, 0);
  const monthlyInterest = inputs.reduce((s, d) => s + Math.round((d.balance * d.apr) / 1200), 0);

  return (
    <>
      <PageHeader
        title={t("Debts & loans")}
        subtitle={t("Loans, mortgages and credit cards. Money between you and friends or family is under Lent & borrowed.")}
        actions={<Link href="/accounts/new" className="btn-primary">{t("Add a loan or card")}</Link>}
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label={t("Total owed")}><Money value={totalOwed} currency={cur} /></Stat>
        <Stat label={t("Interest this month (est.)")}><Money value={monthlyInterest} currency={cur} /></Stat>
        <Stat label={t("Owed to people")} hint={<Link href="/people" className="hover:underline">{t("See lent & borrowed")}</Link>}>
          <Money value={owedToPeople} currency={cur} />
        </Stat>
      </div>

      {!debts.length ? (
        <Empty title={t("No debts tracked")}>
          {t("Add a loan, mortgage or credit card as an account. Enter the interest rate and monthly payment to see your payoff date.")}
        </Empty>
      ) : (
        <>
          <div className="card mb-6 overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-stone-200 bg-stone-50">
                <tr>
                  <th className="th">{t("Debt")}</th>
                  <th className="th text-right">{t("Owed")}</th>
                  <th className="th text-right">{t("Rate")}</th>
                  <th className="th text-right">{t("Monthly payment")}</th>
                  <th className="th text-right">{t("Paid off (at this payment)")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {debts.map((d, i) => {
                  const sim = simulatePayoff([inputs[i]], 0, "avalanche");
                  const progress = d.debt?.originalAmount ? Math.min(100, Math.max(0, 100 - (-d.balance / d.debt.originalAmount) * 100)) : null;
                  return (
                    <tr key={d.id}>
                      <td className="td">
                        <Link href={`/accounts/${d.id}`} className="font-medium hover:underline">{d.name}</Link>
                        <div className="text-xs text-stone-500">{d.type === "credit_card" ? t("Credit card") : t("Loan")}{d.institution ? ` · ${d.institution}` : ""}</div>
                        {progress !== null && (
                          <div className="mt-1 h-1.5 w-40 rounded bg-stone-100" title={t("{p}% paid", { p: progress.toFixed(0) })}>
                            <div className="h-1.5 rounded bg-emerald-500" style={{ width: `${progress}%` }} />
                          </div>
                        )}
                      </td>
                      <td className="td text-right"><Money value={-d.balance} currency={d.currency} /></td>
                      <td className="td text-right tabular">{d.debt ? `${Number(d.debt.interestRate)}%` : "—"}</td>
                      <td className="td text-right">{d.debt?.minimumPayment ? <Money value={d.debt.minimumPayment} currency={d.currency} /> : <span className="text-amber-700">{t("Not set")}</span>}</td>
                      <td className="td text-right text-sm">
                        {inputs[i].balance === 0 ? t("Paid off 🎉") : sim.months === null ? <span className="text-red-700">{t("Never at this payment")}</span> : t("{n} months", { n: sim.months })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PayoffPlanner debts={inputs} currency={cur} startMonth={currentMonth()} />
          <p className="mt-4 text-xs text-stone-500">
            {t("Tip: record loan payments as a transfer from your bank account to the loan account, with the “Loan payments” envelope. Interest charges go on the loan account as an outflow.")}
          </p>
        </>
      )}
    </>
  );
}
