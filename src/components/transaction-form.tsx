"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { saveTransaction } from "@/server/actions";
import { toInputValue } from "@/lib/money";
import { useT } from "@/lib/i18n/client";

export type AccountOption = { id: string; name: string; currency: string; onBudget: boolean };
export type CategoryGroupOption = { id: string; name: string; categories: { id: string; name: string }[] };

export type TransactionInitial = {
  id?: string;
  accountId?: string;
  date: string;
  payee?: string | null;
  memo?: string | null;
  amount?: number; // signed minor units
  category?: string; // encoded, see resolveCategory()
  cleared?: boolean;
};

export function CategoryOptions({ groups, includeIncome = true }: { groups: CategoryGroupOption[]; includeIncome?: boolean }) {
  const t = useT();
  return (
    <>
      <option value="">{t("Uncategorized")}</option>
      {includeIncome && <option value="income">{t("Income → Ready to assign")}</option>}
      {groups.map((g) => (
        <optgroup key={g.id} label={g.name}>
          {g.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  );
}

export function TransactionForm({
  accounts,
  groups,
  initial,
  lockAccount = false,
  onDone,
}: {
  accounts: AccountOption[];
  groups: CategoryGroupOption[];
  initial: TransactionInitial;
  lockAccount?: boolean;
  onDone?: () => void;
}) {
  const t = useT();
  const [accountId, setAccountId] = useState(initial.accountId ?? accounts[0]?.id ?? "");
  const [category, setCategory] = useState(initial.category ?? "");
  const [direction, setDirection] = useState<"out" | "in">((initial.amount ?? -1) < 0 ? "out" : "in");
  const account = accounts.find((a) => a.id === accountId);
  const transferTo = category.startsWith("transfer:") ? accounts.find((a) => a.id === category.slice(9)) : undefined;
  const crossesBudget = transferTo && account && transferTo.onBudget !== account.onBudget;
  const differentCurrency = transferTo && account && transferTo.currency !== account.currency;

  if (!accounts.length) {
    return <p className="text-sm text-stone-500">{t("Add an account first.")}</p>;
  }

  return (
    <ActionForm action={saveTransaction} resetOnSuccess={!initial.id} onSuccess={onDone} className="space-y-3">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="col-span-2">
          <label className="label">{t("Account")}</label>
          {lockAccount && <input type="hidden" name="accountId" value={accountId} />}
          <select
            name={lockAccount ? undefined : "accountId"}
            className="input"
            value={accountId}
            disabled={lockAccount}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} ({a.currency})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t("Date")}</label>
          <input type="date" name="date" required defaultValue={initial.date} className="input" />
        </div>
        <div className="col-span-2 md:col-span-3">
          <label className="label">{t("Payee")}</label>
          <input name="payee" defaultValue={initial.payee ?? ""} className="input" placeholder={t("e.g. Viva Fresh")} />
        </div>
        <div className="col-span-2">
          <label className="label">{t("Category")}</label>
          <select name="category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            <CategoryOptions groups={groups} />
            <optgroup label={t("Transfer")}>
              {accounts
                .filter((a) => a.id !== accountId)
                .map((a) => (
                  <option key={a.id} value={`transfer:${a.id}`}>
                    {direction === "out" ? t("To {name}", { name: a.name }) : t("From {name}", { name: a.name })}
                  </option>
                ))}
            </optgroup>
          </select>
        </div>
        <div>
          <label className="label">{t("Type")}</label>
          <div className="flex rounded-md border border-stone-300 bg-surface p-0.5 text-sm">
            {(["out", "in"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDirection(d)}
                className={`flex-1 rounded px-2 py-1.5 ${direction === d ? (d === "out" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800") : "text-stone-500"}`}
              >
                {d === "out" ? t("Out") : t("In")}
              </button>
            ))}
          </div>
          <input type="hidden" name="direction" value={direction} />
        </div>
        <div>
          <label className="label">{t("Amount")} {account ? `(${account.currency})` : ""}</label>
          <input
            name="amount"
            required
            inputMode="decimal"
            defaultValue={initial.amount !== undefined ? toInputValue(Math.abs(initial.amount)) : ""}
            className="input tabular"
            placeholder="0.00"
          />
        </div>
        {differentCurrency && (
          <div>
            <label className="label">{t("Received")} ({transferTo.currency})</label>
            <input name="otherAmount" inputMode="decimal" className="input tabular" placeholder={t("auto")} />
          </div>
        )}
        {crossesBudget && (
          <div className="col-span-2">
            <label className="label">{t("Budget category for this transfer")}</label>
            <select name="transferCategory" className="input" defaultValue="">
              <CategoryOptions groups={groups} includeIncome={false} />
            </select>
          </div>
        )}
        <div className="col-span-2 md:col-span-4">
          <label className="label">{t("Memo")}</label>
          <input name="memo" defaultValue={initial.memo ?? ""} className="input" />
        </div>
        <label className="flex items-end gap-2 pb-2 text-sm">
          <input type="checkbox" name="cleared" defaultChecked={initial.cleared ?? false} /> {t("Cleared")}
        </label>
      </div>
      <div className="flex gap-2">
        <SubmitButton>{initial.id ? t("Save changes") : t("Add transaction")}</SubmitButton>
        {onDone && initial.id && (
          <button type="button" className="btn-ghost" onClick={onDone}>
            {t("Cancel")}
          </button>
        )}
      </div>
    </ActionForm>
  );
}
