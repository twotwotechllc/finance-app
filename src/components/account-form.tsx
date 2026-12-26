"use client";

import { useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ACCOUNT_TYPE_LABELS } from "@/components/ui";
import { createAccount, updateAccount } from "@/server/actions";
import { toInputValue } from "@/lib/money";
import type { Account, DebtDetails } from "@/db/schema";
import { CurrencySelect, type CurrencyOption } from "@/components/currency-select";
import { useT } from "@/lib/i18n/client";

type Props = {
  today: string;
  baseCurrency: string;
  currencies: CurrencyOption[];
  account?: Account & { debt: DebtDetails | null };
  /** On the Free plan: no loans/credit cards and only the main currency. */
  pro?: boolean;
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

export function AccountForm({ today, baseCurrency, currencies, account, pro = true }: Props) {
  const t = useT();
  const [type, setType] = useState<string>(account?.type ?? "checking");
  const [onBudget, setOnBudget] = useState(account?.onBudget ?? true);
  const isDebt = type === "loan" || type === "credit_card";
  const debt = account?.debt;

  return (
    <ActionForm action={account ? updateAccount : createAccount} className="space-y-4">
      {account && <input type="hidden" name="id" value={account.id} />}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <label className="label">{t("Name")}</label>
          <input name="name" required defaultValue={account?.name} className="input" placeholder={t("e.g. ProCredit current account")} />
        </div>
        <div>
          <label className="label">{t("Bank / provider")}</label>
          <input name="institution" defaultValue={account?.institution ?? ""} className="input" placeholder={t("e.g. ProCredit Bank Kosovo")} />
        </div>
        {!account && (
          <>
            <div>
              <label className="label">{t("Type")}</label>
              <select
                name="type"
                className="input"
                value={type}
                onChange={(e) => {
                  setType(e.target.value);
                  setOnBudget(DEFAULT_ON_BUDGET[e.target.value]);
                }}
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([v, l]) => {
                  const locked = !pro && (v === "loan" || v === "credit_card");
                  return (
                    <option key={v} value={v} disabled={locked}>
                      {t(l)}
                      {locked ? ` 🔒 ${t("Pro")}` : ""}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="label">{t("Currency")}</label>
              {pro ? (
                <CurrencySelect name="currency" defaultValue={baseCurrency} options={currencies} popularLabel={t("Popular")} allLabel={t("All currencies")} />
              ) : (
                <>
                  <input type="hidden" name="currency" value={baseCurrency} />
                  <div className="input text-stone-500" title={t("Part of Pro")}>{baseCurrency} · 🔒 {t("Other currencies with Pro")}</div>
                </>
              )}
            </div>
            <div>
              <label className="label">{isDebt ? t("Amount you owe today") : t("Balance today")}</label>
              <input name="openingBalance" inputMode="decimal" className="input tabular" placeholder="0.00" />
            </div>
            <div>
              <label className="label">{t("As of")}</label>
              <input type="date" name="openingDate" defaultValue={today} className="input" />
            </div>
          </>
        )}
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="onBudget" checked={onBudget} onChange={(e) => setOnBudget(e.target.checked)} className="mt-1" />
        <span>
          <span className="font-medium">{t("Use in budget")}</span>
          <span className="block text-stone-500">
            {t("Money in budget accounts is given jobs in envelopes. Turn off for loans, investments or savings you only want to track.")}
          </span>
        </span>
      </label>

      {isDebt && (
        <fieldset className="rounded-lg border border-stone-200 p-4">
          <legend className="px-1 text-sm font-medium">{t("Debt details")}</legend>
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="label">{t("Interest rate (% per year)")}</label>
              <input name="interestRate" inputMode="decimal" defaultValue={debt?.interestRate ?? ""} className="input" placeholder={t("e.g. 7.5")} />
            </div>
            <div>
              <label className="label">{t("Monthly payment")}</label>
              <input name="minimumPayment" inputMode="decimal" defaultValue={debt ? toInputValue(debt.minimumPayment) : ""} className="input tabular" />
            </div>
            <div>
              <label className="label">{t("Payment day of month")}</label>
              <input name="dueDay" type="number" min={1} max={31} defaultValue={debt?.dueDay ?? ""} className="input" />
            </div>
            <div>
              <label className="label">{t("Original amount")}</label>
              <input name="originalAmount" inputMode="decimal" defaultValue={debt?.originalAmount ? toInputValue(debt.originalAmount) : ""} className="input tabular" />
            </div>
            <div>
              <label className="label">{t("Start date")}</label>
              <input name="startDate" type="date" defaultValue={debt?.startDate ?? ""} className="input" />
            </div>
            <div>
              <label className="label">{t("Term (months)")}</label>
              <input name="termMonths" type="number" min={1} defaultValue={debt?.termMonths ?? ""} className="input" />
            </div>
          </div>
        </fieldset>
      )}

      <div>
        <label className="label">{t("Notes")}</label>
        <textarea name="notes" rows={2} defaultValue={account?.notes ?? ""} className="input" />
      </div>
      {account && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="closed" defaultChecked={account.closed} /> {t("Account is closed (hidden from lists)")}
        </label>
      )}
      <SubmitButton>{account ? t("Save account") : t("Create account")}</SubmitButton>
    </ActionForm>
  );
}
