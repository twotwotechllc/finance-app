import type { ReactNode } from "react";
import type { Currency } from "@/db/schema";
import { formatMoney } from "@/lib/money";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Money({
  value,
  currency,
  colored = false,
  sign = false,
  className = "",
}: {
  value: number;
  currency: Currency;
  colored?: boolean;
  sign?: boolean;
  className?: string;
}) {
  const color = colored ? (value < 0 ? "text-red-700" : value > 0 ? "text-emerald-700" : "text-stone-500") : "";
  return <span className={`tabular whitespace-nowrap ${color} ${className}`}>{formatMoney(value, currency, { sign })}</span>;
}

export function Stat({ label, children, hint }: { label: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card p-4">
      <div className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{children}</div>
      {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-12 text-center">
      <div className="font-medium">{title}</div>
      {children && <div className="max-w-md text-sm text-stone-500">{children}</div>}
    </div>
  );
}

export function Loading() {
  return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 w-48 rounded bg-stone-200" />
      <div className="h-32 rounded-xl bg-stone-200/70" />
      <div className="h-64 rounded-xl bg-stone-200/50" />
    </div>
  );
}

export const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  checking: "Checking / current",
  savings: "Savings",
  cash: "Cash",
  wallet: "Wallet (PayPal, Paysera…)",
  credit_card: "Credit card",
  loan: "Loan / mortgage",
  investment: "Investment",
  other: "Other",
};
