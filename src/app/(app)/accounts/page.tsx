import Link from "next/link";
import { Suspense } from "react";
import { ACCOUNT_TYPE_LABELS, Empty, Loading, Money, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { listAccounts, type AccountWithBalance } from "@/server/data";

export const metadata = { title: "Accounts" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <AccountsPage />
    </Suspense>
  );
}

async function AccountsPage() {
  const user = await requireUser();
  const t = await getT();
  const accounts = await listAccounts(user.id, { includeClosed: true });
  const open = accounts.filter((a) => !a.closed);
  const sections: [string, AccountWithBalance[]][] = [
    ["Budget accounts", open.filter((a) => a.onBudget)],
    ["Tracking accounts", open.filter((a) => !a.onBudget)],
    ["Closed", accounts.filter((a) => a.closed)],
  ];
  const netWorth = open.reduce((s, a) => s + a.baseBalance, 0);

  return (
    <>
      <PageHeader
        title={t("Accounts")}
        subtitle={<>{t("Net worth")} <Money value={netWorth} currency={user.baseCurrency} className="font-medium text-stone-800" /></>}
        actions={
          <>
            <Link href="/import" className="btn-secondary">{t("Import CSV")}</Link>
            <Link href="/accounts/new" className="btn-primary">{t("Add account")}</Link>
          </>
        }
      />
      {!accounts.length && (
        <Empty title={t("No accounts yet")}>
          {t("Add your bank accounts, cash, PayPal or Paysera wallets, cards and loans. You can type balances by hand or import a CSV.")}
        </Empty>
      )}
      <div className="space-y-6">
        {sections
          .filter(([, list]) => list.length)
          .map(([title, list]) => (
            <section key={title}>
              <h2 className="mb-2 text-sm font-medium text-stone-500">{t(title)}</h2>
              <div className="card divide-y divide-stone-100">
                {list.map((a) => (
                  <Link key={a.id} href={`/accounts/${a.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-stone-50">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{a.name}</div>
                      <div className="text-xs text-stone-500">
                        {t(ACCOUNT_TYPE_LABELS[a.type])}
                        {a.institution ? ` · ${a.institution}` : ""} · {a.currency}
                      </div>
                    </div>
                    <div className="text-right">
                      <Money value={a.balance} currency={a.currency} className={`font-medium ${a.balance < 0 ? "text-red-700" : ""}`} />
                      {a.currency !== user.baseCurrency && (
                        <div className="text-xs text-stone-500">
                          ≈ <Money value={a.baseBalance} currency={user.baseCurrency} />
                        </div>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
      </div>
    </>
  );
}
