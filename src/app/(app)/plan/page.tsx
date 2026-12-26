import { Suspense } from "react";
import { Loading, PageHeader } from "@/components/ui";
import { UpgradeButtons } from "@/components/upgrade-buttons";
import { requireUser } from "@/lib/auth";
import { getLang, getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/dates";
import { checkoutEnabled, paddleConfig } from "@/lib/paddle";
import { FREE_LIMITS, PRICES, trialDaysLeft } from "@/lib/plan";

export const metadata = { title: "Plan" };

export default function Page(props: PageProps<"/plan">) {
  return (
    <Suspense fallback={<Loading />}>
      <PlanPage {...props} />
    </Suspense>
  );
}

const eur = (n: number) => `€${n.toFixed(2)}`;

async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const sp = await searchParams;
  const user = await requireUser();
  const [t, lang] = await Promise.all([getT(), getLang()]);
  const c = paddleConfig();
  const config = checkoutEnabled() ? { env: c.env, clientToken: c.clientToken, priceMonthly: c.priceMonthly, priceYearly: c.priceYearly } : null;
  const days = trialDaysLeft(user.trialEndsAt);
  const saving = Math.round((1 - PRICES.yearly / (PRICES.monthly * 12)) * 100);

  const free = [
    t("Up to {n} accounts", { n: FREE_LIMITS.accounts }),
    t("Up to {n} envelopes", { n: FREE_LIMITS.envelopes }),
    t("One currency"),
    t("CSV import and export"),
    t("Reports for the last {n} months", { n: FREE_LIMITS.reportMonths }),
    t("Light mode"),
  ];
  const pro = [
    t("Unlimited accounts and envelopes"),
    t("Loans, credit cards and the payoff planner"),
    t("Lent & borrowed with friends and family"),
    t("Accounts in any currency"),
    t("Full report history"),
    t("Dark mode"),
    t("Bank connection (coming soon)"),
  ];

  let status: string;
  if (user.isDemo) status = t("The demo includes every Pro feature.");
  else if (user.plan === "pro") status = t("You're on Pro. Thank you for supporting the app!");
  else if (user.plan === "trial") status = t("You're on the free Pro trial: {n} days left (until {date}). No card needed. After that you move to Free unless you upgrade, and nothing is deleted.", { n: days, date: formatDate(user.trialEndsAt.toISOString().slice(0, 10), lang) });
  else status = t("You're on the Free plan. Your data is all still here. Upgrade to unlock everything again.");

  return (
    <>
      <PageHeader title={t("Plan")} subtitle={status} />
      {sp.success && <p className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">{t("Payment received. Pro unlocks within a minute. Refresh the page if it hasn't yet.")}</p>}
      {sp.error === "portal" && <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{t("Couldn't open the subscription page. Please try again later.")}</p>}
      <div className="grid max-w-4xl gap-5 md:grid-cols-2">
        <section className={`card p-6 ${user.plan === "free" ? "ring-2 ring-stone-300" : ""}`}>
          <h2 className="text-lg font-semibold">{t("Free")}</h2>
          <p className="mt-1 text-3xl font-semibold">€0</p>
          <p className="text-sm text-stone-500">{t("Forever")}</p>
          <ul className="mt-5 space-y-2 text-sm">
            {free.map((f) => (
              <li key={f} className="flex gap-2"><span className="text-stone-400">✓</span>{f}</li>
            ))}
          </ul>
        </section>
        <section className={`card p-6 ${user.plan !== "free" ? "ring-2 ring-emerald-600" : "border-emerald-300"}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Pro</h2>
            {user.plan === "trial" && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">{t("{n} days left", { n: days })}</span>}
          </div>
          <p className="mt-1 text-3xl font-semibold">
            {eur(PRICES.monthly)} <span className="text-base font-normal text-stone-500">{t("/ month")}</span>
          </p>
          <p className="text-sm text-stone-500">{t("or {p} a year (save {s}%)", { p: eur(PRICES.yearly), s: saving })}</p>
          <ul className="mt-5 space-y-2 text-sm">
            {pro.map((f) => (
              <li key={f} className="flex gap-2"><span className="text-emerald-600">✓</span>{f}</li>
            ))}
          </ul>
          <div className="mt-6">
            {user.isDemo ? null : user.plan === "pro" && user.hasSubscription ? (
              <a href="/api/paddle/portal" className="btn-secondary">{t("Manage subscription")}</a>
            ) : (
              <UpgradeButtons
                config={config}
                user={{ id: user.id, email: user.email }}
                labels={{ monthly: t("{p} monthly", { p: eur(PRICES.monthly) }), yearly: t("{p} yearly", { p: eur(PRICES.yearly) }) }}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-stone-500">{t("Payments are handled securely by Paddle, our reseller. Prices include VAT where it applies. Cancel anytime.")}</p>
        </section>
      </div>
    </>
  );
}
