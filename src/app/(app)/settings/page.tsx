import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CurrencySelect, currencyOptions } from "@/components/currency-select";
import { Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { COUNTRY_CURRENCY, countryName, currencyName, flag } from "@/lib/currencies";
import { LANGUAGES } from "@/lib/i18n";
import { getLang, getT } from "@/lib/i18n/server";
import { reconvertAll, saveRateOverride, startOver, updateSettings } from "@/server/actions";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getRateOverrides } from "@/server/data";
import { marketRates, userCurrencies } from "@/server/fx";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <SettingsPage />
    </Suspense>
  );
}

function fmtRate(r: number) {
  return r >= 100 ? r.toFixed(2) : r >= 1 ? r.toFixed(4) : r.toPrecision(4);
}

async function SettingsPage() {
  const user = await requireUser();
  const [t, lang, overrides, held, [pw]] = await Promise.all([
    getT(),
    getLang(),
    getRateOverrides(user.id),
    userCurrencies(user.id),
    db.select({ has: users.passwordHash }).from(users).where(eq(users.id, user.id)),
  ]);
  const hasPassword = Boolean(pw?.has);
  const base = user.baseCurrency;
  const foreign = [...new Set([...held, ...overrides.map((o) => o.currency)])].filter((c) => c !== base).sort();
  const market = await marketRates([...foreign, base]);
  const countries = Object.keys(COUNTRY_CURRENCY)
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  const reconvert = async () => {
    "use server";
    await reconvertAll();
  };

  return (
    <>
      <PageHeader title={t("Settings")} />
      <div className="grid max-w-3xl gap-6">
        <section className="card p-6">
          <h2 className="mb-4 font-semibold">{t("Profile")}</h2>
          <ActionForm action={updateSettings} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="name">{t("Name")}</label>
              <input id="name" name="name" defaultValue={user.name} className="input" />
            </div>
            <div>
              <label className="label" htmlFor="language">{t("Language")}</label>
              <select id="language" name="language" defaultValue={lang} className="input">
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="country">{t("Country")}</label>
              <select id="country" name="country" defaultValue={user.country ?? ""} className="input">
                <option value="">{t("Other / prefer not to say")}</option>
                {countries.map((c) => (
                  <option key={c.code} value={c.code}>{flag(c.code)} {c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="baseCurrency">{t("Main currency")}</label>
              <CurrencySelect id="baseCurrency" name="baseCurrency" defaultValue={base} options={currencyOptions(lang)} popularLabel={t("Popular")} allLabel={t("All currencies")} />
            </div>
            <p className="text-xs text-stone-500 sm:col-span-2">
              {t("Your budget and reports are shown in the main currency. If you change it, every transaction is converted again at the rate of its own date.")}
            </p>
            <div className="sm:col-span-2">
              <SubmitButton>{t("Save settings")}</SubmitButton>
            </div>
          </ActionForm>
        </section>

        <section className="card p-6">
          <h2 className="font-semibold">{t("Exchange rates")}</h2>
          <p className="mt-1 mb-4 text-sm text-stone-500">
            {t("Rates update daily from the European Central Bank (other currencies from open.er-api.com). Each transaction uses the rate of its own date. Enter your own rate to override it.")}
          </p>
          {foreign.length === 0 ? (
            <p className="text-sm text-stone-500">{t("All your accounts are in {base}. Rates appear here once you add an account in another currency.", { base })}</p>
          ) : (
            <div className="divide-y divide-stone-100">
              {foreign.map((c) => {
                const m = market.get(c) && market.get(base) ? market.get(base)! / market.get(c)! : null;
                const o = overrides.find((x) => x.currency === c);
                return (
                  <ActionForm key={c} action={saveRateOverride} className="flex flex-wrap items-end gap-3 py-3">
                    <input type="hidden" name="currency" value={c} />
                    <div className="min-w-40 flex-1">
                      <div className="font-medium">{c} <span className="font-normal text-stone-500">· {currencyName(c, lang)}</span></div>
                      <div className="text-xs text-stone-500 tabular">
                        {m ? t("Market today: 1 {c} = {r} {base}", { c, r: fmtRate(m), base }) : t("No market rate available")}
                      </div>
                    </div>
                    <div className="w-40">
                      <label className="label">{t("Your rate (optional)")}</label>
                      <input name="rate" defaultValue={o ? fmtRate(Number(o.rate)) : ""} placeholder={m ? fmtRate(m) : ""} inputMode="decimal" className="input tabular" />
                    </div>
                    <SubmitButton className="btn-secondary">{t("Save")}</SubmitButton>
                  </ActionForm>
                );
              })}
            </div>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-emerald-700">{t("Set a rate for another currency")}</summary>
            <ActionForm action={saveRateOverride} className="mt-3 flex flex-wrap items-end gap-3">
              <div className="w-64">
                <label className="label">{t("Currency")}</label>
                <CurrencySelect name="currency" defaultValue="USD" options={currencyOptions(lang)} popularLabel={t("Popular")} allLabel={t("All currencies")} />
              </div>
              <div className="w-40">
                <label className="label">1 … = ? {base}</label>
                <input name="rate" inputMode="decimal" className="input tabular" required />
              </div>
              <SubmitButton className="btn-secondary">{t("Save")}</SubmitButton>
            </ActionForm>
          </details>
          <form action={reconvert} className="mt-6 border-t border-stone-200 pt-4">
            <p className="mb-2 text-sm text-stone-500">{t("Convert every past transaction again with the latest rates (use this after changing a rate).")}</p>
            <button className="btn-secondary">{t("Re-convert all transactions")}</button>
          </form>
        </section>

        <section className="card flex flex-wrap items-center justify-between gap-3 p-6">
          <div>
            <h2 className="font-semibold">{t("Plan")}</h2>
            <p className="mt-1 text-sm text-stone-500">
              {user.plan === "pro" ? t("Pro") : user.plan === "trial" ? t("Pro trial") : t("Free plan")}
            </p>
          </div>
          <a href="/plan" className="btn-secondary">{user.plan === "pro" ? t("Manage plan") : t("See Pro plans")}</a>
        </section>

        <section className="card p-6">
          <h2 className="font-semibold">{t("Your data")}</h2>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-stone-500">{t("Download all your transactions as a CSV file (opens in Excel or Google Sheets).")}</p>
            <a href="/api/export/transactions" download className="btn-secondary">⬇ {t("Export all transactions")}</a>
          </div>
        </section>

        <section className="card border-red-200 p-6">
          <h2 className="font-semibold text-red-700">{t("Start over")}</h2>
          <p className="mt-1 text-sm text-stone-500">
            {t("Deletes all your accounts, transactions, budget, people and imports, and takes you back to the setup. Your login stays. This can't be undone, so export your transactions first if you want a copy.")}
          </p>
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-red-700">{t("I want to start over…")}</summary>
            <ActionForm action={startOver} className="mt-4 grid max-w-md gap-3">
              <div>
                <label className="label" htmlFor="confirm">{hasPassword ? t("Type your password to confirm") : t("Type your email address to confirm")}</label>
                <input
                  id="confirm"
                  name="confirm"
                  type={hasPassword ? "password" : "email"}
                  autoComplete={hasPassword ? "current-password" : "off"}
                  placeholder={hasPassword ? "" : user.email}
                  required
                  className="input"
                />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="understood" required className="mt-0.5" />
                <span>{t("I understand that all my data will be deleted for good.")}</span>
              </label>
              <div>
                <SubmitButton className="btn-danger">{t("Delete everything and start over")}</SubmitButton>
              </div>
            </ActionForm>
          </details>
        </section>
      </div>
    </>
  );
}
