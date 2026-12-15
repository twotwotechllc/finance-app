"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ACCOUNT_TYPE_LABELS } from "@/components/ui";
import { createAccount, updateAccount } from "@/server/actions";
import { toInputValue } from "@/lib/money";
import type { Account, DebtDetails } from "@/db/schema";

type Props = {
  today: string;
  account?: Account & { debt: DebtDetails | null };
};

const DEFAULT_ON_BUDGET: Record<string, boolean> = {
  checking: true,
  savings: true,
  cash: true,
  wallet: true,
  credit_card: true,
  loan: false,
  investment: false,
  other: true,
};

export function AccountForm({ today, account }: Props) {
  const [type, setType] = useState<string>(account?.type ?? "checking");
  const [onBudget, setOnBudget] = useState(account?.onBudget ?? true);
  const isDebt = type === "loan" || type === "credit_card";
  const debt = account?.debt;

  return (
    <ActionForm action={account ? updateAccount : createAccount} className="space-y-4">
      {account && <input type="hidden" name="id" value={account.id} />}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="label">Name</label>
          <input name="name" required defaultValue={account?.name} className="input" placeholder="e.g. ProCredit current account" />
        </div>
        <div>
          <label className="label">Bank / provider</label>
          <input name="institution" defaultValue={account?.institution ?? ""} className="input" placeholder="e.g. ProCredit Bank Kosovo" />
        </div>
        {!account && (
          <>
            <div>
              <label className="label">Type</label>
              <select
                name="type"
                className="input"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setOnBudget(DEFAULT_ON_BUDGET[e.target.value]);
                }}
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Currency</label>
              <select name="currency" className="input" defaultValue="EUR">
                <option value="EUR">EUR</option>
                <option value="USD">USD</option>
              </select>
            </div>
            <div>
              <label className="label">{isDebt ? "Amount you owe today" : "Balance today"}</label>
              <input name="openingBalance" inputMode="decimal" className="input tabular" placeholder="0.00" />
            </div>
            <div>
              <label className="label">As of</label>
              <input type="date" name="openingDate" defaultValue={today} className="input" />
            </div>
          </>
        )}
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="onBudget" checked={onBudget} onChange={(e) => setOnBudget(e.target.checked)} className="mt-1" />
        <span>
          <span className="font-medium">Use in budget</span>
          <span className="block text-stone-500">
            Money in budget accounts is given jobs in envelopes. Turn off for loans, investments or savings you only want to track.
          </span>
        </span>
      </label>

      {isDebt && (
        <fieldset className="rounded-lg border border-stone-200 p-4">
          <legend className="px-1 text-sm font-medium">Debt details</legend>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="label">Interest rate (% per year)</label>
              <input name="interestRate" inputMode="decimal" defaultValue={debt?.interestRate ?? ""} className="input" placeholder="e.g. 7.5" />
            </div>
            <div>
              <label className="label">Monthly payment</label>
              <input name="minimumPayment" inputMode="decimal" defaultValue={debt ? toInputValue(debt.minimumPayment) : ""} className="input tabular" />
            </div>
            <div>
              <label className="label">Payment day of month</label>
              <input name="dueDay" type="number" min={1} max={31} defaultValue={debt?.dueDay ?? ""} className="input" />
            </div>
            <div>
              <label className="label">Original amount</label>
              <input name="originalAmount" inputMode="decimal" defaultValue={debt?.originalAmount ? toInputValue(debt.originalAmount) : ""} className="input tabular" />
            </div>
            <div>
              <label className="label">Start date</label>
              <input name="startDate" type="date" defaultValue={debt?.startDate ?? ""} className="input" />
            </div>
            <div>
              <label className="label">Term (months)</label>
              <input name="termMonths" type="number" min={1} defaultValue={debt?.termMonths ?? ""} className="input" />
            </div>
          </div>
        </fieldset>
      )}

      <div>
        <label className="label">Notes</label>
        <textarea name="notes" rows={2} defaultValue={account?.notes ?? ""} className="input" />
      </div>
      {account && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="closed" defaultChecked={account.closed} /> Account is closed (hidden from lists)
        </label>
      )}
      <SubmitButton>{account ? "Save account" : "Create account"}</SubmitButton>
    </ActionForm>
  );
}
