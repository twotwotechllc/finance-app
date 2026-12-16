"use client";

import { Fragment, useState } from "react";
import { categorizeTransactions, deleteTransaction, toggleCleared } from "@/server/actions";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import type { Currency } from "@/db/schema";
import type { T } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n/client";
import {
  CategoryOptions,
  TransactionForm,
  type AccountOption,
  type CategoryGroupOption,
} from "./transaction-form";

export type TxRow = {
  id: string;
  date: string;
  payee: string | null;
  memo: string | null;
  amount: number;
  cleared: boolean;
  isIncome: boolean;
  categoryId: string | null;
  categoryName: string | null;
  accountId: string;
  accountName: string;
  currency: Currency;
  transferAccountId: string | null;
};

function categoryLabel(row: TxRow, accounts: AccountOption[], t: T) {
  if (row.transferAccountId) {
    const other = accounts.find((a) => a.id === row.transferAccountId)?.name ?? t("another account");
    return `↔ ${other}${row.categoryName ? ` · ${row.categoryName}` : ""}`;
  }
  if (row.isIncome) return t("Income");
  return row.categoryName ?? t("Uncategorized");
}

function encodeCategory(t: TxRow) {
  if (t.transferAccountId) return `transfer:${t.transferAccountId}`;
  if (t.isIncome) return "income";
  return t.categoryId ?? "";
}

export function TransactionTable({
  rows,
  accounts,
  groups,
  showAccount = true,
}: {
  rows: TxRow[];
  accounts: AccountOption[];
  groups: CategoryGroupOption[];
  showAccount?: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const [editing, setEditing] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const cols = showAccount ? 8 : 7;

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  if (!rows.length) {
    return <div className="card px-6 py-10 text-center text-sm text-stone-500">{t("No transactions yet.")}</div>;
  }

  return (
    <div className="space-y-2">
      {selected.size > 0 && (
        <form
          action={async (fd) => {
            await categorizeTransactions(fd);
            setSelected(new Set());
          }}
          className="card flex flex-wrap items-center gap-2 p-2 text-sm"
        >
          {[...selected].map((id) => (
            <input key={id} type="hidden" name="ids" value={id} />
          ))}
          <span className="px-2">{t("{n} selected → set category", { n: selected.size })}</span>
          <select name="category" className="input w-auto" defaultValue="">
            <CategoryOptions groups={groups} />
          </select>
          <button className="btn-primary">{t("Apply")}</button>
          <button type="button" className="btn-ghost" onClick={() => setSelected(new Set())}>
            {t("Clear")}
          </button>
        </form>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px]">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="th w-8">
                <input
                  type="checkbox"
                  aria-label={t("Select all")}
                  checked={selected.size === rows.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                />
              </th>
              <th className="th">{t("Date")}</th>
              {showAccount && <th className="th">{t("Account")}</th>}
              <th className="th">{t("Payee")}</th>
              <th className="th">{t("Category")}</th>
              <th className="th text-right">{t("Amount")}</th>
              <th className="th text-center" title={t("Cleared")}>✓</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((tx) => (
              <Fragment key={tx.id}>
                <tr className="hover:bg-stone-50">
                  <td className="td">
                    <input type="checkbox" aria-label={t("Select")} checked={selected.has(tx.id)} onChange={() => toggle(tx.id)} />
                  </td>
                  <td className="td whitespace-nowrap text-stone-600">{formatDate(tx.date, lang)}</td>
                  {showAccount && <td className="td whitespace-nowrap text-stone-600">{tx.accountName}</td>}
                  <td className="td max-w-xs">
                    <div className="truncate">{tx.payee ?? "—"}</div>
                    {tx.memo && <div className="truncate text-xs text-stone-500">{tx.memo}</div>}
                  </td>
                  <td className={`td whitespace-nowrap ${!tx.categoryId && !tx.isIncome && !tx.transferAccountId ? "text-amber-700" : "text-stone-600"}`}>
                    {categoryLabel(tx, accounts, t)}
                  </td>
                  <td className={`td text-right tabular whitespace-nowrap ${tx.amount < 0 ? "text-stone-900" : "text-emerald-700"}`}>
                    {formatMoney(tx.amount, tx.currency)}
                  </td>
                  <td className="td text-center">
                    <form action={toggleCleared}>
                      <input type="hidden" name="id" value={tx.id} />
                      <button
                        className={`h-5 w-5 rounded-full border text-[10px] ${tx.cleared ? "border-emerald-600 bg-emerald-600 text-white dark:text-stone-50" : "border-stone-300 text-stone-400"}`}
                        title={tx.cleared ? t("Cleared") : t("Not cleared")}
                      >
                        ✓
                      </button>
                    </form>
                  </td>
                  <td className="td whitespace-nowrap text-right">
                    <button className="text-xs text-stone-500 hover:text-stone-900" onClick={() => setEditing(editing === tx.id ? null : tx.id)}>
                      {t("Edit")}
                    </button>
                    <form
                      action={deleteTransaction}
                      className="inline"
                      onSubmit={(e) => {
                        const msg = tx.transferAccountId ? t("Delete this transfer (both sides)?") : t("Delete this transaction?");
                        if (!window.confirm(msg)) e.preventDefault();
                      }}
                    >
                      <input type="hidden" name="id" value={tx.id} />
                      <button className="ml-3 text-xs text-red-600 hover:text-red-800">{t("Delete")}</button>
                    </form>
                  </td>
                </tr>
                {editing === tx.id && (
                  <tr>
                    <td colSpan={cols} className="bg-stone-50 p-4">
                      <TransactionForm
                        accounts={accounts}
                        groups={groups}
                        initial={{
                          id: tx.id,
                          accountId: tx.accountId,
                          date: tx.date,
                          payee: tx.payee,
                          memo: tx.memo,
                          amount: tx.amount,
                          category: encodeCategory(tx),
                          cleared: tx.cleared,
                        }}
                        onDone={() => setEditing(null)}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
