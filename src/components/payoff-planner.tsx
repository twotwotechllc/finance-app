"use client";

import { useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { simulatePayoff, type DebtInput } from "@/lib/debt";
import { formatMoney, parseAmount } from "@/lib/money";
import type { Currency } from "@/db/schema";
import { addMonths, monthLabel } from "@/lib/dates";

export function PayoffPlanner({ debts, currency, startMonth }: { debts: DebtInput[]; currency: Currency; startMonth: string }) {
  const addMonthsLabel = (n: number) => monthLabel(addMonths(startMonth, n), "short");
  const [extraText, setExtraText] = useState("0");
  const [strategy, setStrategy] = useState<"avalanche" | "snowball">("avalanche");
  const extra = Math.max(0, parseAmount(extraText) ?? 0);

  const base = useMemo(() => simulatePayoff(debts, 0, strategy), [debts, strategy]);
  const plan = useMemo(() => simulatePayoff(debts, extra, strategy), [debts, extra, strategy]);
  const fmt = (v: number) => formatMoney(v, currency);
  const totalMin = debts.reduce((s, d) => s + d.minimumPayment, 0);

  return (
    <div className="card p-4">
      <h2 className="mb-1 font-medium">Payoff planner</h2>
      <p className="mb-4 text-sm text-stone-500">
        Your monthly payments total {fmt(totalMin)}. See how paying a bit more changes your debt-free date.
      </p>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Extra per month ({currency})</label>
          <input value={extraText} onChange={(e) => setExtraText(e.target.value)} inputMode="decimal" className="input w-32 tabular" />
        </div>
        <div>
          <label className="label">Strategy</label>
          <select value={strategy} onChange={(e) => setStrategy(e.target.value as "avalanche" | "snowball")} className="input w-auto">
            <option value="avalanche">Avalanche: highest interest first (saves most)</option>
            <option value="snowball">Snowball: smallest balance first (quick wins)</option>
          </select>
        </div>
      </div>

      {plan.months === null ? (
        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          With these payments the debt never gets paid off: the interest is bigger than what you pay. Add a monthly payment to each debt or increase the extra amount.
        </p>
      ) : (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg bg-stone-50 p-3">
              <div className="text-xs text-stone-500">Debt-free</div>
              <div className="text-lg font-semibold">{addMonthsLabel(plan.months)}</div>
              <div className="text-xs text-stone-500">{plan.months} months</div>
            </div>
            <div className="rounded-lg bg-stone-50 p-3">
              <div className="text-xs text-stone-500">Total interest</div>
              <div className="text-lg font-semibold">{fmt(plan.totalInterest)}</div>
            </div>
            <div className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
              <div className="text-xs opacity-70">Compared to minimum payments only</div>
              {base.months !== null && extra > 0 ? (
                <div className="text-lg font-semibold">
                  {base.months - plan.months} months sooner, {fmt(base.totalInterest - plan.totalInterest)} saved
                </div>
              ) : (
                <div className="text-sm">Add an extra amount to compare.</div>
              )}
            </div>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={plan.schedule.map((s) => ({ label: addMonthsLabel(s.month), balance: s.balance / 100 }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} minTickGap={30} />
                <YAxis tick={{ fontSize: 11 }} width={70} tickFormatter={(v) => formatMoney(v * 100, currency).replace(/\.00$/, "")} />
                <Tooltip formatter={(v) => formatMoney(Number(v) * 100, currency)} />
                <Area isAnimationActive={false} type="monotone" dataKey="balance" name="Total owed" stroke="#257de0" strokeWidth={2} fill="#257de0" fillOpacity={0.15} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-4 w-full text-sm">
            <thead>
              <tr>
                <th className="th">Debt</th>
                <th className="th text-right">Paid off in</th>
              </tr>
            </thead>
            <tbody>
              {[...debts]
                .sort((a, b) => (plan.payoffMonthIndex.get(a.id) ?? 0) - (plan.payoffMonthIndex.get(b.id) ?? 0))
                .map((d) => (
                  <tr key={d.id} className="border-t border-stone-100">
                    <td className="td">{d.name}</td>
                    <td className="td text-right">{addMonthsLabel(plan.payoffMonthIndex.get(d.id) ?? 0)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
