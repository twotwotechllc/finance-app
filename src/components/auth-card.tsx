import Link from "next/link";
import type { ReactNode } from "react";
import { googleClientId, googleClientSecret } from "@/lib/google";
import type { T } from "@/lib/i18n";

const GOOGLE_ICON = (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

export const googleEnabled = () => Boolean(googleClientId() && googleClientSecret());

const ERRORS: Record<string, string> = {
  google: "Google sign-in didn't work. Please try again.",
  google_off: "Google sign-in isn't set up yet.",
  google_email: "Your Google account has no verified email.",
};

export function AuthCard({ tab, t, error, children }: { tab: "login" | "signup"; t: T; error?: string; children: ReactNode }) {
  const tabCls = (on: boolean) =>
    `flex-1 rounded-[9px] py-2 text-center text-sm font-medium ${on ? "bg-surface text-stone-900 shadow-sm" : "text-stone-500 hover:text-stone-800"}`;
  const enabled = googleEnabled();
  const googleLabel = tab === "login" ? t("Continue with Google") : t("Sign up with Google");
  return (
    <div className="auth-card">
      <div className="mb-5 flex rounded-xl bg-stone-100 p-1 dark:bg-stone-50">
        <Link href="/login" className={tabCls(tab === "login")} aria-current={tab === "login" ? "page" : undefined}>
          {t("Log in")}
        </Link>
        <Link href="/signup" className={tabCls(tab === "signup")} aria-current={tab === "signup" ? "page" : undefined}>
          {t("Sign up")}
        </Link>
      </div>
      {enabled ? (
        <a href="/api/auth/google" className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-surface px-4 py-3 text-[15px] font-medium hover:bg-stone-100">
          {GOOGLE_ICON}
          {googleLabel}
        </a>
      ) : (
        <button type="button" disabled title={t("Google sign-in isn't set up yet.")} className="flex w-full cursor-not-allowed items-center justify-center gap-2.5 rounded-xl border border-stone-200 bg-surface px-4 py-3 text-[15px] font-medium opacity-50">
          {GOOGLE_ICON}
          {googleLabel}
        </button>
      )}
      {error && ERRORS[error] && <p className="mt-3 text-sm text-red-700" role="alert">{t(ERRORS[error])}</p>}
      <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
        <span className="h-px flex-1 bg-stone-200" />
        {t("or with email")}
        <span className="h-px flex-1 bg-stone-200" />
      </div>
      {children}
    </div>
  );
}
