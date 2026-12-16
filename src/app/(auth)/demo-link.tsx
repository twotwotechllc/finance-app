import type { T } from "@/lib/i18n";
import { startDemo } from "@/server/demo";

export function DemoLink({ t }: { t: T }) {
  return (
    <form action={startDemo} className="mt-5 text-sm text-stone-600">
      {t("Just curious?")}{" "}
      <button className="font-semibold text-emerald-700 hover:underline">{t("Try the demo with sample data →")}</button>
    </form>
  );
}
