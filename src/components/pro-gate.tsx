import Link from "next/link";
import type { T } from "@/lib/i18n";

/** Shown in place of a Pro feature on the Free plan. */
export function ProGate({ t, title, text }: { t: T; title: string; text: string }) {
  return (
    <div className="card mx-auto mt-6 max-w-xl p-8 text-center">
      <div className="text-3xl">🔒</div>
      <h2 className="mt-3 text-lg font-semibold">{title}</h2>
      <p className="mt-2 text-sm text-stone-500">{text}</p>
      <Link href="/plan" className="btn-primary mt-5">{t("See Pro plans")}</Link>
    </div>
  );
}
