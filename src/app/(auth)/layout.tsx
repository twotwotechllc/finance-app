import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle, LanguageSwitch } from "@/components/preferences";
import { LangProvider } from "@/lib/i18n/client";
import { getLang, getT } from "@/lib/i18n/server";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-bg relative flex min-h-screen items-center justify-center px-4 py-16">
      <Suspense fallback={<div className="h-[560px] w-full max-w-[420px]" />}>
        <Shell>{children}</Shell>
      </Suspense>
    </main>
  );
}

async function Shell({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  const t = await getT();
  return (
    <LangProvider lang={lang}>
      <div className="absolute top-5 right-5 flex items-center gap-2">
        <LanguageSwitch />
        <ThemeToggle />
      </div>
      <div className="w-full max-w-[420px] text-center">
        <Link href="/login" className="mx-auto grid h-13 w-13 place-items-center rounded-2xl bg-stone-900 text-2xl font-extrabold text-white dark:bg-emerald-400 dark:text-stone-50">
          F
        </Link>
        <div className="mt-3.5 text-[22px] font-bold">Finance</div>
        <p className="mt-1 text-[15px] text-stone-500">{t("Know your numbers, free your mind.")}</p>
        {children}
        <div className="mt-6 flex justify-center gap-4 text-xs text-stone-400">
          <span>🔒 {t("Encrypted")}</span>
          <span>🇪🇺 {t("EU data")}</span>
          <span>{t("No bank login needed")}</span>
        </div>
      </div>
    </LangProvider>
  );
}
