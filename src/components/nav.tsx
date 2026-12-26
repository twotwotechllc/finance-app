"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

const LINKS = [
  { href: "/", label: "Overview", icon: "🏠" },
  { href: "/budget", label: "Budget", icon: "📊" },
  { href: "/accounts", label: "Accounts", icon: "🏦" },
  { href: "/transactions", label: "Transactions", icon: "🧾" },
  { href: "/debts", label: "Debts & loans", icon: "💳" },
  { href: "/people", label: "Lent & borrowed", icon: "🤝" },
  { href: "/import", label: "Import CSV", icon: "📄" },
  { href: "/reports", label: "Reports", icon: "📈" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export function Nav({ locked = [] }: { locked?: string[] }) {
  return <NavLinks pathname={usePathname()} locked={locked} />;
}

/** Plain links without an active state; the shell renders this until the URL is known. */
export function NavLinks({ pathname, locked = [] }: { pathname: string; locked?: string[] }) {
  const t = useT();
  return (
    <nav className="flex gap-1 overflow-x-auto md:mt-7 md:flex-col md:overflow-visible">
      {LINKS.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            title={t(l.label)}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm md:rounded-[10px] md:px-3.5 md:py-3 md:text-[16.5px] md:collapsed:justify-center md:collapsed:px-0 ${
              active ? "bg-emerald-50 font-semibold text-emerald-800" : "text-stone-700 hover:bg-stone-100"
            }`}
          >
            <span aria-hidden className="hidden w-6 text-center text-lg md:inline">{l.icon}</span>
            <span className="md:collapsed:sr-only">{t(l.label)}</span>
            {locked.includes(l.href) && (
              <span title={t("Part of Pro")} className="ml-auto text-xs opacity-60 md:collapsed:hidden">
                🔒
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

/** Collapses the sidebar to icons. State lives in a class on <html> (set before paint) plus localStorage. */
export function CollapseButton() {
  const t = useT();
  function toggle() {
    const on = document.documentElement.classList.toggle("nav-collapsed");
    try {
      localStorage.setItem("nav", on ? "collapsed" : "open");
    } catch {}
  }
  return (
    <button
      type="button"
      onClick={toggle}
      title={t("Collapse or expand the menu")}
      aria-label={t("Collapse or expand the menu")}
      className="hidden h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-stone-200 bg-surface text-stone-600 hover:bg-stone-100 hover:text-stone-900 md:grid"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
        <rect x="3" y="4" width="18" height="16" rx="3" />
        <path d="M9 4v16" />
      </svg>
    </button>
  );
}
