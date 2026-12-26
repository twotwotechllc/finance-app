import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, ConfirmButton, SubmitButton } from "@/components/action-form";
import { Loading, Money, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { CurrencySelect, currencyOptions } from "@/components/currency-select";
import { getLang, getT } from "@/lib/i18n/server";
import { formatDate, todayISO } from "@/lib/dates";
import { addPersonEntry, deletePerson, deletePersonEntry } from "@/server/actions";
import { getPerson, listAccounts } from "@/server/data";

const KIND_TEXT = {
  lent: "I lent",
  borrowed: "I borrowed",
  repaid_to_me: "They paid me back",
  repaid_by_me: "I paid them back",
} as const;

export default function Page(props: PageProps<"/people/[id]">) {
  return (
    <Suspense fallback={<Loading />}>
      <PersonPage {...props} />
    </Suspense>
  );
}

async function PersonPage({ params }: PageProps<"/people/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  if (!user.pro) redirect("/people");
  const t = await getT();
  const lang = await getLang();
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const data = await getPerson(user.id, id);
  if (!data) notFound();
  const accounts = await listAccounts(user.id);
  const { person, entries } = data;
  const totals = new Map<string, number>();
  for (const e of entries) totals.set(e.currency, (totals.get(e.currency) ?? 0) + e.amount);

  return (
    <>
      <PageHeader
        title={person.name}
        subtitle={person.notes ?? undefined}
        actions={
          <ConfirmButton action={deletePerson} fields={{ id: person.id }} className="btn-danger" confirmText={`Delete ${person.name} and their history? Linked account transactions stay.`}>
            {t("Delete")}
          </ConfirmButton>
        }
      />
      <div className="mb-6 flex flex-wrap gap-3">
        {[...totals.entries()].filter(([, v]) => v !== 0).length === 0 && <div className="card px-4 py-3 text-sm text-stone-500">{t("All settled.")}</div>}
        {[...totals.entries()]
          .filter(([, v]) => v !== 0)
          .map(([c, v]) => (
            <div key={c} className={`card px-4 py-3 ${v > 0 ? "text-emerald-800" : "text-red-800"}`}>
              <div className="text-xs uppercase tracking-wide opacity-70">{v > 0 ? `${person.name} owes you` : `You owe ${person.name}`}</div>
              <Money value={Math.abs(v)} currency={c} className="text-2xl font-semibold" />
            </div>
          ))}
      </div>

      <ActionForm action={addPersonEntry} resetOnSuccess className="card mb-6 p-4">
        <input type="hidden" name="personId" value={person.id} />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <div className="col-span-2">
            <label className="label">{t("What happened")}</label>
            <select name="kind" className="input">
              {Object.entries(KIND_TEXT).map(([k, v]) => (
                <option key={k} value={k}>{t(v)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">{t("Date")}</label>
            <input type="date" name="date" defaultValue={todayISO()} required className="input" />
          </div>
          <div>
            <label className="label">{t("Amount")}</label>
            <input name="amount" inputMode="decimal" required className="input tabular" placeholder="0.00" />
          </div>
          <div>
            <label className="label">{t("Currency")}</label>
            <CurrencySelect name="currency" defaultValue={user.baseCurrency} options={currencyOptions(lang)} popularLabel={t("Popular")} allLabel={t("All currencies")} />
          </div>
          <div className="col-span-2 md:col-span-3">
            <label className="label">{t("Note")}</label>
            <input name="description" className="input" placeholder={t("e.g. Dinner, car repair")} />
          </div>
          <div className="col-span-2 md:col-span-3">
            <label className="label">{t("Money moved through account (optional)")}</label>
            <select name="accountId" className="input" defaultValue="">
              <option value="">{t("Don't record in an account")}</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
              ))}
            </select>
            <p className="mt-1 text-xs text-stone-500">{t("Also adds a transaction to that account, in the “Lending & borrowing” envelope. Uses the account's currency.")}</p>
          </div>
        </div>
        <div className="mt-3"><SubmitButton>{t("Save")}</SubmitButton></div>
      </ActionForm>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="border-b border-stone-200 bg-stone-50">
            <tr>
              <th className="th">{t("Date")}</th>
              <th className="th">{t("What")}</th>
              <th className="th">{t("Account")}</th>
              <th className="th text-right">{t("Amount")}</th>
              <th className="th" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {entries.map((e) => (
              <tr key={e.id}>
                <td className="td whitespace-nowrap text-stone-600">{formatDate(e.date, lang)}</td>
                <td className="td">
                  {t(KIND_TEXT[e.kind])}
                  {e.description && <div className="text-xs text-stone-500">{e.description}</div>}
                </td>
                <td className="td text-stone-600">{e.accountName ?? "—"}</td>
                <td className="td text-right"><Money value={e.amount} currency={e.currency} colored sign /></td>
                <td className="td text-right">
                  <ConfirmButton
                    action={deletePersonEntry}
                    fields={{ id: e.id, removeTransaction: "on" }}
                    confirmText={e.accountName ? t("Delete this entry and its account transaction?") : t("Delete this entry?")}
                    className="text-xs text-red-600 hover:text-red-800"
                  >
                    {t("Delete")}
                  </ConfirmButton>
                </td>
              </tr>
            ))}
            {!entries.length && (
              <tr><td colSpan={5} className="td py-8 text-center text-stone-500">{t("No entries yet.")}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
