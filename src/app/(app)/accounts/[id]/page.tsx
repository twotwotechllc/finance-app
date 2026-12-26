import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AccountForm } from "@/components/account-form";
import { currencyOptions } from "@/components/currency-select";
import { ConfirmButton } from "@/components/action-form";
import { TransactionForm } from "@/components/transaction-form";
import { TransactionTable } from "@/components/transaction-table";
import { ACCOUNT_TYPE_LABELS, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getLang, getT } from "@/lib/i18n/server";
import { todayISO } from "@/lib/dates";
import { deleteAccount } from "@/server/actions";
import { getAccount, getFormOptions, listAccounts, listTransactions } from "@/server/data";

export default function Page(props: PageProps<"/accounts/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <AccountPage {...props} />
    </Suspense>
  );
}

async function AccountPage({ params }: PageProps<"/accounts/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const t = await getT();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const account = await getAccount(user.id, id);
  if (!account) notFound();
  const [all, rows, options] = await Promise.all([
    listAccounts(user.id, { includeClosed: true }),
    listTransactions(user.id, { accountId: id, limit: 1000 }),
    getFormOptions(user.id),
  ]);
  const summary = all.find((a) => a.id === id)!;
  const isDebt = account.type === "loan" || account.type === "credit_card";

  return (
    <>
      <PageHeader
        title={account.name}
        subtitle={`${t(ACCOUNT_TYPE_LABELS[account.type])}${account.institution ? ` · ${account.institution}` : ""} · ${account.currency} · ${account.onBudget ? t("In budget") : t("Tracking only")}${account.closed ? ` · ${t("Closed")}` : ""}`}
        actions={
          <>
            <Link href={`/import?account=${account.id}`} className="btn-secondary">{t("Import CSV")}</Link>
            <ConfirmButton action={deleteAccount} fields={{ id: account.id }} className="btn-danger" confirmText={t("Delete this account and all of its transactions? This can't be undone.")}>
              {t("Delete")}
            </ConfirmButton>
          </>
        }
      />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label={isDebt ? t("Owed") : t("Balance")}>
          <Money value={isDebt ? -summary.balance : summary.balance} currency={account.currency} />
        </Stat>
        <Stat label={t("Cleared")}>
          <Money value={summary.clearedBalance} currency={account.currency} />
        </Stat>
        <Stat label={t("Transactions")}>{summary.transactionCount}</Stat>
      </div>

      <section className="card mb-6 p-4">
        <h2 className="mb-3 text-sm font-medium">{t("Add transaction")}</h2>
        <TransactionForm accounts={options.accounts.length ? options.accounts : [{ id: account.id, name: account.name, currency: account.currency, onBudget: account.onBudget }]} groups={options.groups} initial={{ accountId: account.id, date: todayISO() }} lockAccount />
      </section>

      <TransactionTable rows={rows} accounts={options.accounts} groups={options.groups} showAccount={false} />

      <details className="card mt-8 p-4">
        <summary className="cursor-pointer text-sm font-medium">{t("Account settings")}</summary>
        <div className="mt-4">
          <AccountForm today={todayISO()} baseCurrency={user.baseCurrency} currencies={currencyOptions(await getLang())} account={account} />
        </div>
      </details>
    </>
  );
}
