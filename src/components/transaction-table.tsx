"use client";

import { Fragment, useState } from "react";
import { categorizeTransactions, deleteTransaction, toggleCleared } from "@/server/actions";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import type { Currency } from "@/db/schema";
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

function categoryLabel(t: TxRow, accounts: AccountOption[]) {
  if (t.transferAccountId) {
    const other = accounts.find((a) => a.id === t.transferAccountId)?.name ?? "another account";
    return `↔ ${other}${t.categoryName ? ` · ${t.categoryName}` : ""}`;
  }
  if (t.isIncome) return "Income";
  return t.categoryName ?? "Uncategorized";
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
    return <div className="card px-6 py-10 text-center text-sm text-stone-500">No transactions yet.</div>;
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
          <span className="px-2">{selected.size} selected → set category</span>
          <select name="category" className="input w-auto" defaultValue="">
            <CategoryOptions groups={groups} />
          </select>
          <button className="btn-primary">Apply</button>
          <button type="button" className="btn-ghost" onClick={() => setSelected(new Set())}>
            Clear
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
                  aria-label="Select all"
                  checked={selected.size === rows.length}
                  onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())}
                />
              </th>
              <th className="th">Date</th>
              {showAccount && <th className="th">Account</th>}
              <th className="th">Payee</th>
              <th className="th">Category</th>
              <th className="th text-right">Amount</th>
              <th className="th text-center" title="Cleared">C</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((t) => (
              <Fragment key={t.id}>
                <tr className="hover:bg-stone-50">
                  <td className="td">
                    <input type="checkbox" aria-label="Select" checked={selected.has(t.id)} onChange={() => toggle(t.id)} />
                  </td>
                  <td className="td whitespace-nowrap text-stone-600">{formatDate(t.date)}</td>
                  {showAccount && <td className="td whitespace-nowrap text-stone-600">{t.accountName}</td>}
                  <td className="td max-w-xs">
                    <div className="truncate">{t.payee ?? "—"}</div>
                    {t.memo && <div className="truncate text-xs text-stone-500">{t.memo}</div>}
                  </td>
                  <td className={`td whitespace-nowrap ${!t.categoryId && !t.isIncome && !t.transferAccountId ? "text-amber-700" : "text-stone-600"}`}>
                    {categoryLabel(t, accounts)}
                  </td>
                  <td className={`td text-right tabular whitespace-nowrap ${t.amount < 0 ? "text-stone-900" : "text-emerald-700"}`}>
                    {formatMoney(t.amount, t.currency)}
                  </td>
                  <td className="td text-center">
                    <form action={toggleCleared}>
                      <input type="hidden" name="id" value={t.id} />
                      <button
                        className={`h-5 w-5 rounded-full border text-[10px] ${t.cleared ? "border-emerald-600 bg-emerald-600 text-white" : "border-stone-300 text-stone-400"}`}
                        title={t.cleared ? "Cleared" : "Not cleared"}
                      >
                        C
                      </button>
                    </form>
                  </td>
                  <td className="td whitespace-nowrap text-right">
                    <button className="text-xs text-stone-500 hover:text-stone-900" onClick={() => setEditing(editing === t.id ? null : t.id)}>
                      Edit
                    </button>
                    <form
                      action={deleteTransaction}
                      className="inline"
                      onSubmit={(e) => {
                        const msg = t.transferAccountId ? "Delete this transfer (both sides)?" : "Delete this transaction?";
                        if (!window.confirm(msg)) e.preventDefault();
                      }}
                    >
                      <input type="hidden" name="id" value={t.id} />
                      <button className="ml-3 text-xs text-red-600 hover:text-red-800">Delete</button>
                    </form>
                  </td>
                </tr>
                {editing === t.id && (
                  <tr>
                    <td colSpan={cols} className="bg-stone-50 p-4">
                      <TransactionForm
                        accounts={accounts}
                        groups={groups}
                        initial={{
                          id: t.id,
                          accountId: t.accountId,
                          date: t.date,
                          payee: t.payee,
                          memo: t.memo,
                          amount: t.amount,
                          category: encodeCategory(t),
                          cleared: t.cleared,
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
