import Link from "next/link";
import { Suspense } from "react";
import { CollapseButton, Nav, NavLinks } from "@/components/nav";
import { PlanSync, ThemeToggle } from "@/components/preferences";
import { trialDaysLeft } from "@/lib/plan";
import { Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { logOut } from "@/server/actions";
import { leaveDemo } from "@/server/demo";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <Frame aside={<NavLinks pathname="" />}>
          <Loading />
        </Frame>
      }
    >
      <WithLang>{children}</WithLang>
    </Suspense>
  );
}

function Frame({ aside, footer, banner, children }: { aside: React.ReactNode; footer?: React.ReactNode; banner?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid-bg min-h-screen">
      {banner}
      <div className="flex min-h-screen flex-col md:flex-row">
        <aside className="border-b border-stone-200 bg-surface/85 p-4 backdrop-blur-sm md:sticky md:top-0 md:flex md:h-screen md:w-68 md:shrink-0 md:flex-col md:border-r md:border-b-0 md:px-4 md:py-6 md:transition-[width] md:collapsed:w-21 md:collapsed:px-3.5">
          <div className="mb-4 flex items-center justify-between gap-2 md:mb-0 md:collapsed:flex-col md:collapsed:gap-3.5">
            <Link href="/" className="flex items-center gap-2.5 px-2 text-lg font-semibold tracking-tight md:text-[22px] md:collapsed:px-0">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-stone-900 text-base font-extrabold text-white md:h-9 md:w-9 md:text-lg dark:bg-emerald-400 dark:text-stone-50">
                F
              </span>
              <span className="md:collapsed:sr-only">Finance</span>
            </Link>
            <CollapseButton />
          </div>
          {aside}
          {footer}
        </aside>
        <main className="min-w-0 flex-1 p-4 md:px-11 md:py-9">{children}</main>
      </div>
    </div>
  );
}

async function WithLang({ children }: { children: React.ReactNode }) {
  const [lang, t, user] = await Promise.all([getLang(), getT(), requireUser()]);
  const banner = user.isDemo ? (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">
      <span>{t("You're exploring the demo with sample data. It's deleted after a day.")}</span>
      <form action={leaveDemo}>
        <button className="font-semibold underline underline-offset-2">{t("Create your own account →")}</button>
      </form>
    </div>
  ) : null;
  return (
    <LangProvider lang={lang}>
      <Frame
        banner={banner}
        aside={
          <Suspense fallback={<NavLinks pathname="" />}>
            <Nav locked={user.pro ? [] : ["/debts", "/people"]} />
          </Suspense>
        }
        footer={
          <div className="md:mt-auto">
            <PlanSync free={!user.pro} />
            {user.plan !== "pro" && (
              <Link
                href="/plan"
                title={
                  user.plan === "trial"
                    ? t("Pro trial: {n} days left", {
                        n: trialDaysLeft(user.trialEndsAt),
                      })
                    : t("Upgrade to Pro")
                }
                className="mt-4 hidden rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900 hover:border-emerald-400 md:mb-4 md:block md:collapsed:px-0 md:collapsed:text-center"
              >
                <span className="md:collapsed:hidden">
                  {user.plan === "trial" ? (
                    <>
                      <span className="font-semibold">{t("Pro trial")}</span> ·{" "}
                      {t("{n} days left", {
                        n: trialDaysLeft(user.trialEndsAt),
                      })}
                      <span className="mt-0.5 block text-xs text-emerald-800">{t("See plans →")}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-semibold">{t("Free plan")}</span>
                      <span className="mt-0.5 block text-xs text-emerald-800">{t("Upgrade to Pro →")}</span>
                    </>
                  )}
                </span>
                <span className="hidden md:collapsed:inline" aria-hidden>
                  ⭐
                </span>
              </Link>
            )}
            <div className="mt-4 flex items-center gap-3 px-2 md:mt-0 md:block md:border-t md:border-stone-200 md:px-2 md:pt-4 md:collapsed:px-0 md:collapsed:text-center">
              <div className="flex min-w-0 flex-1 items-center gap-2.5 md:collapsed:justify-center">
                <span
                  title={user.name}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-700 text-sm font-semibold text-white dark:text-stone-50"
                >
                  {user.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="min-w-0 text-sm md:collapsed:hidden">
                  <div className="truncate font-semibold">{user.name}</div>
                  {!user.isDemo && <div className="truncate text-xs text-stone-500">{user.email}</div>}
                </div>
              </div>
              <div className="flex items-center gap-3 md:mt-3 md:collapsed:flex-col">
                <ThemeToggle className="md:collapsed:flex-col" darkLocked={!user.pro} />
                <form action={logOut} className="md:ml-auto md:collapsed:ml-0">
                  <button title={t("Log out")} className="text-[13px] text-stone-500 hover:text-stone-800">
                    <span className="md:collapsed:hidden">{t("Log out")}</span>
                    <svg
                      className="hidden h-5 w-5 md:collapsed:inline"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      aria-hidden
                    >
                      <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3" />
                    </svg>
                  </button>
                </form>
              </div>
            </div>
          </div>
        }
      >
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </Frame>
    </LangProvider>
  );
}
