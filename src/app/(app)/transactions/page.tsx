import { Suspense } from "react";
import { TransactionForm } from "@/components/transaction-form";
import { TransactionTable } from "@/components/transaction-table";
import { Loading, Money, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { isMonthKey, todayISO } from "@/lib/dates";
import { getFormOptions, listTransactions } from "@/server/data";

export const metadata = { title: "Transactions" };

export default function Page(props: PageProps<"/transactions">) {
  return (
    <Suspense fallback={<Loading />}>
      <TransactionsPage {...props} />
    </Suspense>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function TransactionsPage({ searchParams }: PageProps<"/transactions">) {
  const sp = await searchParams;
  const user = await requireUser();
  const t = await getT();
  const accountId = one(sp.account);
  const categoryId = one(sp.category);
  const month = one(sp.month);
  const search = one(sp.q).slice(0, 100);
  const uuidRe = /^[0-9a-f-]{36}$/i;

  const [rows, options] = await Promise.all([
    listTransactions(user.id, {
      accountId: uuidRe.test(accountId) ? accountId : undefined,
      categoryId: uuidRe.test(categoryId) ? categoryId : undefined,
      month: isMonthKey(month) ? month : undefined,
      search: search || undefined,
    }),
    getFormOptions(user.id),
  ]);
  const inflow = rows.filter((r) => r.baseAmount > 0 && !r.transferAccountId).reduce((s, r) => s + r.baseAmount, 0);
  const outflow = rows.filter((r) => r.baseAmount < 0 && !r.transferAccountId).reduce((s, r) => s + r.baseAmount, 0);

  return (
    <>
      <PageHeader
        title={t("Transactions")}
        actions={
          <a
            href={`/api/export/transactions?${new URLSearchParams(Object.entries({ account: accountId, category: categoryId, month, q: search }).filter(([, v]) => v)).toString()}`}
            className="btn-secondary"
            download
          >
            ⬇ {t("Export CSV")}
          </a>
        }
        subtitle={
          <>
            {t("{n} shown", { n: rows.length })} · {t("in")} <Money value={inflow} currency={user.baseCurrency} /> · {t("out")} <Money value={outflow} currency={user.baseCurrency} /> {t("(transfers excluded)")}
          </>
        }
      />
      <section className="card mb-4 p-4">
        <h2 className="mb-3 text-sm font-medium">{t("Add transaction")}</h2>
        <TransactionForm accounts={options.accounts} groups={options.groups} initial={{ date: todayISO() }} />
      </section>

      <form className="mb-4 flex flex-wrap items-end gap-2">
        <div>
          <label className="label">{t("Account")}</label>
          <select name="account" defaultValue={accountId} className="input w-auto">
            <option value="">{t("All accounts")}</option>
            {options.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t("Category")}</label>
          <select name="category" defaultValue={categoryId} className="input w-auto">
            <option value="">{t("All categories")}</option>
            {options.groups.map((g) => (
              <optgroup key={g.id} label={g.name}>
                {g.categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t("Month")}</label>
          <input type="month" name="month" defaultValue={month} className="input w-auto" />
        </div>
        <div>
          <label className="label">{t("Search")}</label>
          <input name="q" defaultValue={search} placeholder={t("Payee or memo")} className="input w-48" />
        </div>
        <button className="btn-secondary">{t("Filter")}</button>
      </form>

      <TransactionTable rows={rows} accounts={options.accounts} groups={options.groups} />
    </>
  );
}
