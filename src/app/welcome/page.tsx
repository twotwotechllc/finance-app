import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currencyOptions } from "@/components/currency-select";
import { LanguageSwitch, ThemeToggle } from "@/components/preferences";
import { requireUser } from "@/lib/auth";
import { COUNTRY_CURRENCY, countryName } from "@/lib/currencies";
import { LangProvider } from "@/lib/i18n/client";
import { getLang } from "@/lib/i18n/server";
import { WelcomeWizard } from "./wizard";

export const metadata = { title: "Welcome" };

export default function WelcomePage() {
  return (
    <div className="auth-bg min-h-screen">
      <Suspense fallback={null}>
        <Welcome />
      </Suspense>
    </div>
  );
}

async function Welcome() {
  const user = await requireUser({ setup: true });
  if (user.onboarded) redirect("/");
  const lang = await getLang();
  // Vercel tells us the visitor's country; a good first guess for currency.
  const ipCountry = (await headers()).get("x-vercel-ip-country")?.toUpperCase() ?? "";
  const country = user.country ?? (COUNTRY_CURRENCY[ipCountry] ? ipCountry : lang === "sq" ? "XK" : "");
  const countries = Object.keys(COUNTRY_CURRENCY)
    .map((code) => ({ code, name: countryName(code, lang) }))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
  return (
    <LangProvider lang={lang}>
      <header className="flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5 font-bold">
          <span className="grid h-8 w-8 place-items-center rounded-[10px] bg-stone-900 text-sm font-extrabold text-white dark:bg-emerald-400 dark:text-stone-50">F</span>
          Finance
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 pt-4 pb-16">
        <WelcomeWizard name={user.name} lang={lang} countries={countries} countryCurrency={COUNTRY_CURRENCY} defaultCountry={country} currencies={currencyOptions(lang)} />
      </main>
    </LangProvider>
  );
}
