"use client";

import { useActionState, useState } from "react";
import { submitWithoutReset } from "@/components/action-form";
import { CurrencySelect, type CurrencyOption } from "@/components/currency-select";
import { flag } from "@/lib/currencies";
import { useT } from "@/lib/i18n/client";
import { templateGroups, templateSize, type TemplateKey } from "@/lib/templates";
import { completeSetup } from "@/server/setup";

const TEMPLATE_INFO: { key: TemplateKey; icon: string; title: string }[] = [
  { key: "minimal", icon: "🌱", title: "Minimal" },
  { key: "standard", icon: "🧭", title: "Standard" },
  { key: "detailed", icon: "🗂️", title: "Detailed" },
  { key: "empty", icon: "✏️", title: "Start empty" },
];

const FOCUS: { key: string; icon: string; title: string; sub: string }[] = [
  { key: "paycheck", icon: "🗓️", title: "Stop living paycheck to paycheck", sub: "See what's left to spend each day until month end" },
  { key: "emergency", icon: "🛟", title: "Build a safety net", sub: "Savings for the unexpected, counted in months of expenses" },
  { key: "debt", icon: "💳", title: "Pay off debt", sub: "Payoff plan and debt-free date" },
  { key: "save", icon: "🎯", title: "Save for something", sub: "Goals with progress" },
  { key: "people", icon: "🤝", title: "Money with friends & family", sub: "Who owes whom" },
  { key: "spending", icon: "🔍", title: "See where my money goes", sub: "Spending reports" },
];

const ACCOUNT_TYPES = ["checking", "savings", "cash", "wallet", "credit_card", "loan"] as const;
const TYPE_LABEL: Record<string, string> = {
  checking: "Checking",
  savings: "Savings",
  cash: "Cash",
  wallet: "Wallet (PayPal, Paysera…)",
  credit_card: "Credit card",
  loan: "Loan",
};

function Finish({ label, pending }: { label: string; pending: boolean }) {
  return (
    <button className="btn-primary px-5 py-2.5" disabled={pending}>
      {pending ? "…" : label}
    </button>
  );
}

export function WelcomeWizard({
  name,
  lang,
  countries,
  countryCurrency,
  defaultCountry,
  currencies,
}: {
  name: string;
  lang: "en" | "sq";
  countries: { code: string; name: string }[];
  countryCurrency: Record<string, string>;
  defaultCountry: string;
  currencies: CurrencyOption[];
}) {
  const t = useT();
  const [state, action, pending] = useActionState(completeSetup, {});
  const [step, setStep] = useState(1);
  const [country, setCountry] = useState(defaultCountry);
  const [currency, setCurrency] = useState(countryCurrency[defaultCountry] ?? "EUR");
  const [currencyTouched, setCurrencyTouched] = useState(false);
  const [template, setTemplate] = useState<TemplateKey>("standard");
  const [choice, setChoice] = useState<"account" | "import" | "later">("account");
  const [accCurrency, setAccCurrency] = useState<string | null>(null);
  const [focus, setFocus] = useState<string[]>([]);

  const card = "card p-6 sm:p-7";
  const optCls = (on: boolean) =>
    `relative flex w-full min-w-0 cursor-pointer flex-col items-start justify-start overflow-hidden rounded-xl border p-4 text-left transition-colors ${on ? "border-emerald-600 bg-emerald-50 ring-1 ring-emerald-600" : "border-stone-200 bg-surface hover:border-stone-300"}`;
  const dots = () => (
    <div className="mb-3 flex items-center gap-1.5">
      {[1, 2, 3, 4].map((i) => (
        <i key={i} className={`h-1.5 rounded-full ${i <= step ? "w-6 bg-emerald-600" : "w-3 bg-stone-300"}`} />
      ))}
      <span className="ml-2 text-xs font-medium text-stone-500">{t("Step {n} of 4", { n: step })}</span>
    </div>
  );
  const back = () => (
    <button type="button" onClick={() => setStep(step - 1)} className="text-sm font-medium text-stone-500 hover:text-stone-800">
      ← {t("Back")}
    </button>
  );
  const next = (label = t("Continue")) => (
    <button type="button" onClick={() => setStep(step + 1)} className="btn-primary px-5 py-2.5">
      {label}
    </button>
  );

  return (
    <form
      onSubmit={(e) => submitWithoutReset(e, action)}
      onKeyDown={(e) => {
        // Enter moves to the next step instead of finishing early.
        if (e.key === "Enter" && step < 4 && (e.target as HTMLElement).tagName === "INPUT") {
          e.preventDefault();
          setStep(step + 1);
        }
      }}
    >
      {dots()}
      {/* Step 1: where, which currency */}
      <section hidden={step !== 1}>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("Welcome, {name}! Where are you based?", { name })}</h1>
        <p className="mt-2 mb-6 text-stone-500">{t("We'll set your main currency. You can change it any time.")}</p>
        <div className={card}>
          <label className="label" htmlFor="country">{t("Country")}</label>
          <select
            id="country"
            name="country"
            className="input"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              const c = countryCurrency[e.target.value];
              if (c && !currencyTouched) setCurrency(c);
            }}
          >
            <option value="">{t("Other / prefer not to say")}</option>
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {flag(c.code)} {c.name}
              </option>
            ))}
          </select>
          <label className="label mt-5" htmlFor="baseCurrency">{t("Main currency")}</label>
          <CurrencySelect
            id="baseCurrency"
            name="baseCurrency"
            options={currencies}
            value={currency}
            onChange={(c) => {
              setCurrency(c);
              setCurrencyTouched(true);
            }}
            popularLabel={t("Popular")}
            allLabel={t("All currencies")}
          />
          <p className="mt-2 text-xs text-stone-500">{t("New accounts start in this currency. Each account can use a different one.")}</p>
          <div className="mt-7 flex items-center justify-between">
            <button name="skip" value="1" formNoValidate className="text-sm font-medium text-stone-500 hover:text-stone-800">
              {t("Skip setup")}
            </button>
            {next()}
          </div>
        </div>
      </section>

      {/* Step 2: budget template */}
      <section hidden={step !== 2}>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("Pick your budget style")}</h1>
        <p className="mt-2 mb-6 text-stone-500">{t("These are your envelopes. Rename, add or hide them whenever you like.")}</p>
        <div className={card}>
          <input type="hidden" name="template" value={template} />
          <div className="grid gap-3 sm:grid-cols-2">
            {TEMPLATE_INFO.map((o) => {
              const size = templateSize(o.key);
              const groups = templateGroups(o.key, lang);
              return (
                <button type="button" key={o.key} onClick={() => setTemplate(o.key)} className={optCls(template === o.key)} aria-pressed={template === o.key}>
                  <div className="text-xl">{o.icon}</div>
                  <div className="mt-1 font-semibold">{t(o.title)}</div>
                  <div className="text-xs text-stone-500">
                    {o.key === "empty" ? t("Build your own") : t("{c} envelopes · {g} groups", { c: size.categories, g: size.groups })}
                  </div>
                  <ul className="mt-2 w-full min-w-0 space-y-1 text-xs leading-snug text-stone-500">
                    {o.key === "empty" ? (
                      <li>{t("Add groups and envelopes yourself")}</li>
                    ) : (
                      groups.slice(0, 4).map((g) => (
                        <li key={g.name} className="line-clamp-2 break-words">
                          <span className="font-medium text-stone-700">{g.name}:</span> {g.categories.slice(0, 3).join(", ")}
                          {g.categories.length > 3 && "…"}
                        </li>
                      ))
                    )}
                    {groups.length > 4 && <li>{t("…and {n} more groups", { n: groups.length - 4 })}</li>}
                  </ul>
                </button>
              );
            })}
          </div>
          <div className="mt-7 flex items-center justify-between">
            {back()}
            {next()}
          </div>
        </div>
      </section>

      {/* Step 3: first account */}
      <section hidden={step !== 3}>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("Add your first account")}</h1>
        <p className="mt-2 mb-6 text-stone-500">{t("A bank account, cash or a wallet like PayPal. You can add more later.")}</p>
        <div className={card}>
          <input type="hidden" name="accountChoice" value={choice} />
          <div className="mb-5 grid gap-2 sm:grid-cols-4">
            {(
              [
                ["account", "✍️", t("Enter it now")],
                ["import", "📄", t("Import a bank CSV")],
                ["bank", "🔗", t("Connect a bank (soon)")],
                ["later", "⏭️", t("Later")],
              ] as const
            ).map(([k, icon, label]) => (
              <button
                type="button"
                key={k}
                disabled={k === "bank"}
                onClick={() => k !== "bank" && setChoice(k)}
                className={`${optCls(choice === k)} px-3 py-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <span className="mr-1">{icon}</span>
                {label}
              </button>
            ))}
          </div>
          <div hidden={choice !== "account"} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="accountName">{t("Account name")}</label>
              <input id="accountName" name="accountName" className="input" placeholder={t("e.g. ProCredit current account")} />
            </div>
            <div>
              <label className="label" htmlFor="accountType">{t("Type")}</label>
              <select id="accountType" name="accountType" className="input" defaultValue="checking">
                {ACCOUNT_TYPES.map((k) => (
                  <option key={k} value={k}>{t(TYPE_LABEL[k])}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="accountBalance">{t("Balance today")}</label>
              <input id="accountBalance" name="accountBalance" inputMode="decimal" className="input" placeholder="0.00" />
            </div>
            <div>
              <label className="label" htmlFor="accountCurrency">{t("Currency")}</label>
              <CurrencySelect
                id="accountCurrency"
                name="accountCurrency"
                options={currencies}
                value={accCurrency ?? currency}
                onChange={setAccCurrency}
                popularLabel={t("Popular")}
                allLabel={t("All currencies")}
              />
            </div>
          </div>
          {choice === "import" && <p className="text-sm text-stone-500">{t("After setup we'll open the CSV import. ProCredit, BPB, PayPal and Paysera files are recognised.")}</p>}
          {choice === "later" && <p className="text-sm text-stone-500">{t("No problem. Add accounts from the Accounts page whenever you're ready.")}</p>}
          <div className="mt-7 flex items-center justify-between">
            {back()}
            {next()}
          </div>
        </div>
      </section>

      {/* Step 4: focus */}
      <section hidden={step !== 4}>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("What matters most to you right now?")}</h1>
        <p className="mt-2 mb-6 text-stone-500">{t("Pick any. We'll put these first on your overview.")}</p>
        <div className={card}>
          <div className="grid gap-3 sm:grid-cols-2">
            {FOCUS.map((f) => {
              const on = focus.includes(f.key);
              return (
                <label key={f.key} className={optCls(on)}>
                  <input
                    type="checkbox"
                    name="focus"
                    value={f.key}
                    checked={on}
                    onChange={() => setFocus(on ? focus.filter((x) => x !== f.key) : [...focus, f.key])}
                    className="sr-only"
                  />
                  <div className="text-xl">{f.icon}</div>
                  <div className="mt-1 font-semibold">{t(f.title)}</div>
                  <div className="text-xs text-stone-500">{t(f.sub)}</div>
                </label>
              );
            })}
          </div>
          {state.error && <p className="mt-4 text-sm text-red-700" role="alert">{state.error}</p>}
          <div className="mt-7 flex items-center justify-between">
            {back()}
            <Finish label={t("Finish setup →")} pending={pending} />
          </div>
        </div>
      </section>
      {state.error && step !== 4 && <p className="mt-4 text-sm text-red-700" role="alert">{state.error}</p>}
    </form>
  );
}
