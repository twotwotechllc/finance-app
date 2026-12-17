"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/lib/i18n/client";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/budget", label: "Budget" },
  { href: "/accounts", label: "Accounts" },
  { href: "/transactions", label: "Transactions" },
  { href: "/debts", label: "Debts & loans" },
  { href: "/people", label: "Lent & borrowed" },
  { href: "/import", label: "Import CSV" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export function Nav() {
  return <NavLinks pathname={usePathname()} />;
}

/** Plain links without an active state; the shell renders this until the URL is known. */
export function NavLinks({ pathname }: { pathname: string }) {
  const t = useT();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {LINKS.map((l) => {
        const active = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
        return (
          <Link
            key={l.href}
            href={l.href}
            className={`whitespace-nowrap rounded-md px-3 py-2 text-sm ${
              active ? "bg-emerald-50 font-medium text-emerald-800" : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            {t(l.label)}
          </Link>
        );
      })}
    </nav>
  );
}
