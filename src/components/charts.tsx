"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@/lib/money";
import { monthLabel } from "@/lib/dates";
import { useLang, useT } from "@/lib/i18n/client";
import type { Currency } from "@/db/schema";

// Validated categorical slots (light surface): 1 blue, 2 orange.
const TOOLTIP = { background: "var(--color-surface)", border: "1px solid var(--color-stone-200)", borderRadius: 8, color: "var(--color-stone-900)" };
const SERIES_1 = "var(--color-chart-1)";
const SERIES_2 = "var(--color-chart-2)";
const GRID = "var(--color-stone-200)";
const AXIS = { fontSize: 11, fill: "var(--color-stone-500)" };

const short = (currency: Currency) => (v: number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency, notation: "compact", maximumFractionDigits: 1 }).format(v);

export function IncomeSpendingChart({ data, currency }: { data: { month: string; income: number; spending: number }[]; currency: Currency }) {
  const t = useT();
  const lang = useLang();
  const rows = data.map((d) => ({ label: monthLabel(d.month, "short", lang), income: d.income / 100, spending: d.spending / 100 }));
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} barGap={2} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={short(currency)} />
          <Tooltip contentStyle={TOOLTIP} cursor={{ fill: "var(--color-stone-100)" }} formatter={(v) => formatMoney(Math.round(Number(v) * 100), currency)} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Bar isAnimationActive={false} dataKey="income" name={t("Income")} fill={SERIES_1} radius={[4, 4, 0, 0]} maxBarSize={22} />
          <Bar isAnimationActive={false} dataKey="spending" name={t("Spending")} fill={SERIES_2} radius={[4, 4, 0, 0]} maxBarSize={22} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function NetWorthChart({ data, currency }: { data: { month: string; netWorth: number }[]; currency: Currency }) {
  const t = useT();
  const lang = useLang();
  const rows = data.map((d) => ({ label: monthLabel(d.month, "short", lang), netWorth: d.netWorth / 100 }));
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis tick={AXIS} tickLine={false} axisLine={false} width={64} tickFormatter={short(currency)} />
          <Tooltip contentStyle={TOOLTIP} formatter={(v) => formatMoney(Math.round(Number(v) * 100), currency)} />
          <Area isAnimationActive={false} type="linear" dataKey="netWorth" name={t("Net worth")} stroke={SERIES_1} strokeWidth={2} fill={SERIES_1} fillOpacity={0.12} dot={{ r: 3, fill: SERIES_1 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CategoryBars({ data, currency }: { data: { category: string; total: number }[]; currency: Currency }) {
  const t = useT();
  const top = data.slice(0, 12);
  const rest = data.slice(12).reduce((s, d) => s + d.total, 0);
  const rows = [...top, ...(rest > 0 ? [{ category: "Other", total: rest }] : [])].map((d) => ({ name: d.category, value: d.total / 100 }));
  return (
    <div style={{ height: Math.max(160, rows.length * 34 + 20) }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 80, left: 0, bottom: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" tick={{ ...AXIS, fill: "var(--color-stone-800)", fontSize: 12 }} tickLine={false} axisLine={false} width={140} />
          <Tooltip contentStyle={TOOLTIP} cursor={{ fill: "var(--color-stone-100)" }} formatter={(v) => formatMoney(Math.round(Number(v) * 100), currency)} />
          <Bar
            isAnimationActive={false}
            dataKey="value"
            name={t("Spent")}
            fill={SERIES_1}
            radius={[0, 4, 4, 0]}
            maxBarSize={20}
            label={{ position: "right", fontSize: 12, fill: "var(--color-stone-700)", formatter: (v: unknown) => formatMoney(Math.round(Number(v) * 100), currency) }}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
