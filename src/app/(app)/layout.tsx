import Link from "next/link";
import { Suspense } from "react";
import { Nav, NavLinks } from "@/components/nav";
import { LanguageSwitch, ThemeToggle } from "@/components/preferences";
import { Loading } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";
import { logOut } from "@/server/actions";
import { leaveDemo } from "@/server/demo";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<Frame aside={<NavLinks pathname="" />}><Loading /></Frame>}>
      <WithLang>{children}</WithLang>
    </Suspense>
  );
}

function Frame({ aside, banner, children }: { aside: React.ReactNode; banner?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      {banner}
      <div className="mx-auto flex min-h-screen max-w-7xl flex-col md:flex-row">
        <aside className="border-b border-stone-200 p-4 md:sticky md:top-0 md:h-screen md:w-56 md:shrink-0 md:border-r md:border-b-0">
          <Link href="/" className="mb-4 flex items-center gap-2 px-3 text-lg font-semibold tracking-tight">
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-stone-900 text-sm font-extrabold text-white dark:bg-emerald-400 dark:text-stone-50">F</span>
            Finance
          </Link>
          {aside}
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-8">{children}</main>
      </div>
    </>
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
          <>
            <Suspense fallback={<NavLinks pathname="" />}>
              <Nav />
            </Suspense>
            <div className="mt-6 hidden border-t border-stone-200 pt-4 md:block">
              <div className="px-3 text-sm">
                <div className="truncate font-medium">{user.name}</div>
                {!user.isDemo && <div className="truncate text-xs text-stone-500">{user.email}</div>}
                <form action={logOut}>
                  <button className="mt-2 text-xs text-stone-500 hover:text-stone-800">{t("Log out")}</button>
                </form>
              </div>
            </div>
            <div className="mt-4 flex items-center gap-2 px-3 md:mt-6">
              <LanguageSwitch />
              <ThemeToggle />
            </div>
          </>
        }
      >
        <Suspense fallback={<Loading />}>{children}</Suspense>
      </Frame>
    </LangProvider>
  );
}
