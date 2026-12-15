import Link from "next/link";
import { Suspense } from "react";
import { CategoryBars, IncomeSpendingChart, NetWorthChart } from "@/components/charts";
import { Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { addMonths, currentMonth, monthEnd, monthLabel, monthStart } from "@/lib/dates";
import { getMonthlyTotals, getNetWorthSeries, getSpendingByCategory } from "@/server/data";

export const metadata = { title: "Reports" };

const RANGES = { "1": "This month", "3": "Last 3 months", "6": "Last 6 months", "12": "Last 12 months" } as const;

export default function Page(props: PageProps<"/reports">) {
  return (
    <Suspense fallback={<Loading />}>
      <ReportsPage {...props} />
    </Suspense>
  );
}

async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  const sp = await searchParams;
  const user = await requireUser();
  const range = (typeof sp.range === "string" && sp.range in RANGES ? sp.range : "3") as keyof typeof RANGES;
  const to = currentMonth();
  const from = addMonths(to, -(Number(range) - 1));
  const yearFrom = addMonths(to, -11);
  const cur = user.baseCurrency;

  const [byCategory, monthly, netWorth] = await Promise.all([
    getSpendingByCategory(user.id, monthStart(from), monthEnd(to)),
    getMonthlyTotals(user.id, yearFrom, to),
    getNetWorthSeries(user.id, yearFrom, to),
  ]);
  const inRange = monthly.filter((m) => m.month >= from);
  const income = inRange.reduce((s, m) => s + m.income, 0);
  const spending = inRange.reduce((s, m) => s + m.spending, 0);
  const saved = income - spending;
  const savingsRate = income > 0 ? Math.round((saved / income) * 100) : null;
  const totalCat = byCategory.reduce((s, c) => s + c.total, 0);

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={`All amounts in ${cur}. Transfers between your accounts are not counted as income or spending.`}
        actions={
          <div className="flex rounded-md border border-stone-300 bg-white p-0.5 text-sm">
            {Object.entries(RANGES).map(([k, label]) => (
              <Link key={k} href={`/reports?range=${k}`} className={`rounded px-3 py-1.5 ${k === range ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}>
                {label}
              </Link>
            ))}
          </div>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Income"><Money value={income} currency={cur} /></Stat>
        <Stat label="Spending"><Money value={spending} currency={cur} /></Stat>
        <Stat label="Saved"><Money value={saved} currency={cur} colored /></Stat>
        <Stat label="Savings rate">{savingsRate === null ? "—" : `${savingsRate}%`}</Stat>
      </div>

      <section className="card mb-6 p-4">
        <h2 className="mb-1 font-medium">Spending by category</h2>
        <p className="mb-4 text-sm text-stone-500">{RANGES[range]} ({monthLabel(from, "short")} – {monthLabel(to, "short")})</p>
        {byCategory.length ? (
          <>
            <CategoryBars data={byCategory} currency={cur} />
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-stone-500">Show as table</summary>
              <table className="mt-2 w-full text-sm">
                <thead><tr><th className="th">Category</th><th className="th">Group</th><th className="th text-right">Spent</th><th className="th text-right">Share</th></tr></thead>
                <tbody className="divide-y divide-stone-100">
                  {byCategory.map((c) => (
                    <tr key={c.categoryId}>
                      <td className="td"><Link className="hover:underline" href={`/transactions?category=${c.categoryId}`}>{c.category}</Link></td>
                      <td className="td text-stone-500">{c.group}</td>
                      <td className="td text-right"><Money value={c.total} currency={cur} /></td>
                      <td className="td text-right tabular">{Math.round((c.total / totalCat) * 100)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </>
        ) : (
          <p className="py-8 text-center text-sm text-stone-500">No categorized spending in this period.</p>
        )}
      </section>

      <section className="card mb-6 p-4">
        <h2 className="mb-4 font-medium">Income vs spending, last 12 months</h2>
        <IncomeSpendingChart data={monthly} currency={cur} />
        <details className="mt-4">
          <summary className="cursor-pointer text-sm text-stone-500">Show as table</summary>
          <table className="mt-2 w-full text-sm">
            <thead><tr><th className="th">Month</th><th className="th text-right">Income</th><th className="th text-right">Spending</th><th className="th text-right">Net</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {monthly.map((m) => (
                <tr key={m.month}>
                  <td className="td">{monthLabel(m.month)}</td>
                  <td className="td text-right"><Money value={m.income} currency={cur} /></td>
                  <td className="td text-right"><Money value={m.spending} currency={cur} /></td>
                  <td className="td text-right"><Money value={m.income - m.spending} currency={cur} colored /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>

      <section className="card p-4">
        <h2 className="mb-1 font-medium">Net worth</h2>
        <p className="mb-4 text-sm text-stone-500">
          All accounts minus loans and cards, at the end of each month. Today: <Money value={netWorth.at(-1)?.netWorth ?? 0} currency={cur} className="font-medium text-stone-800" />
        </p>
        <NetWorthChart data={netWorth} currency={cur} />
      </section>
    </>
  );
}
