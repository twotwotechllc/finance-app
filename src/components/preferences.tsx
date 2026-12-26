"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LANGUAGES, type Lang } from "@/lib/i18n";
import { useLang, useT } from "@/lib/i18n/client";
import { setLanguage } from "@/server/actions";

/** Light/dark switch. The current state is shown purely with CSS, so it never mismatches on load. */
export function ThemeToggle({ className = "", darkLocked = false }: { className?: string; darkLocked?: boolean }) {
  const t = useT();
  const router = useRouter();
  function set(dark: boolean) {
    if (dark && darkLocked) return router.push("/plan");
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("theme", dark ? "dark" : "light");
    } catch {}
  }
  const pill = "flex h-7 w-7 items-center justify-center rounded-full transition-colors";
  return (
    <div role="group" aria-label={t("Theme")} className={`inline-flex items-center gap-0.5 rounded-full border border-stone-200 bg-surface p-0.5 ${className}`}>
      <button type="button" onClick={() => set(false)} title={t("Light")} aria-label={t("Light")} className={`${pill} bg-emerald-700 text-white dark:bg-transparent dark:text-stone-500`}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      </button>
      <button type="button" onClick={() => set(true)} title={darkLocked ? t("Dark mode is part of Pro") : t("Dark")} aria-label={t("Dark")} className={`${pill} text-stone-500 dark:bg-emerald-700 dark:text-stone-50`}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      </button>
    </div>
  );
}

export function LanguageSwitch({ className = "" }: { className?: string }) {
  const lang = useLang();
  const t = useT();
  const [pending, start] = useTransition();
  return (
    <div role="group" aria-label={t("Language")} className={`inline-flex items-center gap-0.5 rounded-full border border-stone-200 bg-surface p-0.5 text-xs font-medium ${pending ? "opacity-60" : ""} ${className}`}>
      {LANGUAGES.map((l) => (
        <button
          key={l.code}
          type="button"
          title={l.label}
          onClick={() => {
            if (l.code === lang) return;
            document.documentElement.lang = l.code;
            start(() => setLanguage(l.code as Lang));
          }}
          className={`h-7 rounded-full px-2.5 uppercase ${l.code === lang ? "bg-emerald-700 text-white dark:text-stone-50" : "text-stone-500 hover:text-stone-800"}`}
        >
          {l.code}
        </button>
      ))}
    </div>
  );
}

/**
 * Keeps the Free-plan theme rule in a cookie the <head> script can read before paint
 * (Free = light mode only), and switches dark mode off if the trial just ended.
 */
export function PlanSync({ free }: { free: boolean }) {
  useEffect(() => {
    document.cookie = free ? "fa_free=1; path=/; max-age=31536000; samesite=lax" : "fa_free=; path=/; max-age=0; samesite=lax";
    if (free) document.documentElement.classList.remove("dark");
  }, [free]);
  return null;
}
