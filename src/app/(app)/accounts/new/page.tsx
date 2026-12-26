import Link from "next/link";
import { Suspense } from "react";
import { AccountForm } from "@/components/account-form";
import { currencyOptions } from "@/components/currency-select";
import { Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { todayISO } from "@/lib/dates";
import { getLang, getT } from "@/lib/i18n/server";

export const metadata = { title: "Add account" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <NewAccount />
    </Suspense>
  );
}

async function NewAccount() {
  const user = await requireUser();
  const t = await getT();
  return (
    <>
      <PageHeader title={t("Add account")} actions={<Link href="/accounts" className="btn-ghost">{t("Cancel")}</Link>} />
      <div className="card max-w-3xl p-6">
        <AccountForm today={todayISO()} baseCurrency={user.baseCurrency} currencies={currencyOptions(await getLang())} pro={user.pro} />
      </div>
    </>
  );
}
