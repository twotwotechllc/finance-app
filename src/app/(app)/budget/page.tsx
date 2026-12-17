import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { AssignInput, CategoryEditor } from "@/components/budget-client";
import { Loading, Money, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatMoney } from "@/lib/money";
import { getLang, getT } from "@/lib/i18n/server";
import { addMonths, currentMonth, isMonthKey, monthLabel } from "@/lib/dates";
import { autoAssign, createCategory, createCategoryGroup, deleteCategoryGroup } from "@/server/actions";
import { getBudget } from "@/server/data";

export const metadata = { title: "Budget" };

export default function Page(props: PageProps<"/budget">) {
  return (
    <Suspense fallback={<Loading />}>
      <BudgetPage {...props} />
    </Suspense>
  );
}

async function BudgetPage({ searchParams }: PageProps<"/budget">) {
  const sp = await searchParams;
  const user = await requireUser();
  const t = await getT();
  const lang = await getLang();
  const m = Array.isArray(sp.month) ? sp.month[0] : sp.month;
  const month = isMonthKey(m) ? m : currentMonth();
  const budget = await getBudget(user.id, month);
  const cur = user.baseCurrency;
  const rta = budget.readyToAssign;
  const showHidden = sp.hidden === "1";

  return (
    <>
      <PageHeader
        title={t("Budget")}
        subtitle={t("Assign money to envelopes, then spend from them.")}
        actions={
          <div className="flex items-center gap-1">
            <Link href={`/budget?month=${addMonths(month, -1)}`} className="btn-ghost" aria-label={t("Previous month")}>←</Link>
            <span className="w-36 text-center font-medium">{monthLabel(month, "long", lang)}</span>
            <Link href={`/budget?month=${addMonths(month, 1)}`} className="btn-ghost" aria-label={t("Next month")}>→</Link>
            {month !== currentMonth() && <Link href="/budget" className="btn-ghost text-xs">{t("Today")}</Link>}
          </div>
        }
      />

      <div className={`mb-4 flex flex-wrap items-center justify-between gap-4 rounded-xl p-4 ${rta < 0 ? "bg-red-50 text-red-900" : rta > 0 ? "bg-emerald-50 text-emerald-900" : "bg-stone-100"}`}>
        <div>
          <div className="text-xs font-medium uppercase tracking-wide opacity-70">{t("Ready to assign")}</div>
          <div className="text-3xl font-semibold"><Money value={rta} currency={cur} /></div>
          <div className="text-sm opacity-80">
            {rta < 0 ? t("You assigned more than you have. Take some back from an envelope.") : rta > 0 ? t("Assign this to envelopes below.") : t("Every bit of money has a job.")}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={autoAssign}>
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="mode" value="targets" />
            <button className="btn-secondary">{t("Assign monthly targets")}</button>
          </form>
          <form action={autoAssign}>
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="mode" value="last-month" />
            <button className="btn-secondary">{t("Copy last month")}</button>
          </form>
        </div>
      </div>

      {budget.uncategorized.count > 0 && (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {t("{n} uncategorized transactions this month ({amount}) are not counted in any envelope.", { n: budget.uncategorized.count, amount: formatMoney(budget.uncategorized.total, cur) })}{" "}
          <Link className="font-medium underline" href={`/transactions?month=${month}`}>{t("Categorize them")}</Link>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="th">{t("Envelope")}</th>
              <th className="th text-right">{t("Assigned")}</th>
              <th className="th text-right">{t("Activity")}</th>
              <th className="th text-right">{t("Available")}</th>
            </tr>
          </thead>
          {budget.tree
            .filter((g) => showHidden || !g.hidden)
            .map((g) => {
              const cats = g.categories.filter((c) => showHidden || !c.hidden);
              const rows = cats.map((c) => budget.envelopes.get(c.id)!);
              const sum = (k: "assigned" | "activity" | "available") => rows.reduce((s, r) => s + r[k], 0);
              return (
                <tbody key={g.id} className="divide-y divide-stone-100 border-b border-stone-200">
                  <tr className="bg-stone-50/60">
                    <td className="td font-semibold">
                      <div className="group flex items-center gap-3">
                        {g.name}
                        <details className="text-xs font-normal">
                          <summary className="cursor-pointer list-none text-stone-400 hover:text-stone-700">{t("+ Add envelope")}</summary>
                          <ActionForm action={createCategory} resetOnSuccess className="mt-2 flex gap-2">
                            <input type="hidden" name="groupId" value={g.id} />
                            <input name="name" placeholder={t("Envelope name")} className="input w-44" required />
                            <SubmitButton>{t("Add")}</SubmitButton>
                          </ActionForm>
                        </details>
                        {!cats.length && (
                          <ConfirmButton action={deleteCategoryGroup} fields={{ id: g.id }} confirmText={t("Delete this empty group?")} className="text-xs font-normal text-red-500">
                            {t("Delete group")}
                          </ConfirmButton>
                        )}
                      </div>
                    </td>
                    <td className="td text-right font-medium tabular"><Money value={sum("assigned")} currency={cur} /></td>
                    <td className="td text-right font-medium tabular"><Money value={sum("activity")} currency={cur} /></td>
                    <td className="td text-right font-medium tabular"><Money value={sum("available")} currency={cur} /></td>
                  </tr>
                  {cats.map((c) => {
                    const e = budget.envelopes.get(c.id)!;
                    const target = c.monthlyTarget ?? 0;
                    const progress = target > 0 ? Math.min(100, Math.max(0, (e.assigned / target) * 100)) : null;
                    return (
                      <tr key={c.id} className="group hover:bg-stone-50">
                        <td className="td pl-6">
                          <div className="flex items-center gap-2">
                            <Link href={`/transactions?category=${c.id}&month=${month}`} className={`hover:underline ${c.hidden ? "text-stone-400" : ""}`}>
                              {c.name}
                            </Link>
                            {target > 0 && (
                              <span className="text-xs text-stone-400">
                                {t("target")} <Money value={target} currency={cur} />
                              </span>
                            )}
                            <CategoryEditor category={{ id: c.id, name: c.name, monthlyTarget: c.monthlyTarget, hidden: c.hidden }} />
                          </div>
                          {progress !== null && (
                            <div className="mt-1 h-1 w-40 rounded bg-stone-100">
                              <div className="h-1 rounded bg-emerald-500" style={{ width: `${progress}%` }} />
                            </div>
                          )}
                        </td>
                        <td className="td text-right">
                          <AssignInput categoryId={c.id} month={month} amount={e.assigned} />
                        </td>
                        <td className="td text-right text-stone-600"><Money value={e.activity} currency={cur} /></td>
                        <td className="td text-right">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-sm tabular ${
                              e.available < 0 ? "bg-red-100 text-red-800" : e.available > 0 ? "bg-emerald-100 text-emerald-800" : "bg-stone-100 text-stone-500"
                            }`}
                          >
                            <Money value={e.available} currency={cur} />
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              );
            })}
        </table>
      </div>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <ActionForm action={createCategoryGroup} resetOnSuccess className="flex gap-2">
          <input name="name" placeholder={t("New group name")} className="input w-52" required />
          <SubmitButton className="btn-secondary">{t("Add group")}</SubmitButton>
        </ActionForm>
        <Link href={showHidden ? `/budget?month=${month}` : `/budget?month=${month}&hidden=1`} className="text-sm text-stone-500 hover:underline">
          {showHidden ? t("Hide hidden envelopes") : t("Show hidden envelopes")}
        </Link>
      </div>
    </>
  );
}
