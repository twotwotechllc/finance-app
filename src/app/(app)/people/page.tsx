import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Empty, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { ProGate } from "@/components/pro-gate";
import { getT } from "@/lib/i18n/server";
import { formatDate } from "@/lib/dates";
import { convertWith, currentRates } from "@/server/fx";
import { createPerson } from "@/server/actions";
import { listPeopleWithBalances } from "@/server/data";

export const metadata = { title: "Lent & borrowed" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <PeoplePage />
    </Suspense>
  );
}

async function PeoplePage() {
  const user = await requireUser();
  if (!user.pro) {
    const t = await getT();
    return <ProGate t={t} title={t("Lent & borrowed is part of Pro")} text={t("Keep track of money you lend to or borrow from friends and family, and who still owes whom. Upgrade to Pro to use it.")} />;
  }
  const t = await getT();
  const [list, rates] = await Promise.all([listPeopleWithBalances(user.id), currentRates(user.id, user.baseCurrency)]);
  const cur = user.baseCurrency;
  const conv = (v: number, c: string) => convertWith(rates, v, c) ?? 0;
  const all = list.flatMap((p) => p.balances);
  const owedToMe = all.filter((b) => b.amount > 0).reduce((s, b) => s + conv(b.amount, b.currency), 0);
  const iOwe = all.filter((b) => b.amount < 0).reduce((s, b) => s + conv(-b.amount, b.currency), 0);

  return (
    <>
      <PageHeader title={t("Lent & borrowed")} subtitle={t("Keep track of money between you and friends, family or colleagues.")} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label={t("Others owe me")}><span className="text-emerald-700"><Money value={owedToMe} currency={cur} /></span></Stat>
        <Stat label={t("I owe others")}><span className="text-red-700"><Money value={iOwe} currency={cur} /></span></Stat>
        <Stat label={t("Net")}><Money value={owedToMe - iOwe} currency={cur} colored /></Stat>
      </div>

      <ActionForm action={createPerson} resetOnSuccess className="card mb-6 flex flex-wrap items-end gap-2 p-4">
        <div>
          <label className="label">{t("Add a person")}</label>
          <input name="name" required placeholder={t("Name")} className="input w-56" />
        </div>
        <div className="flex-1">
          <label className="label">{t("Notes")}</label>
          <input name="notes" placeholder={t("Optional")} className="input" />
        </div>
        <SubmitButton>{t("Add")}</SubmitButton>
      </ActionForm>

      {!list.length ? (
        <Empty title={t("Nobody here yet")}>{t("Add someone, then record money you lent them or borrowed from them, and repayments.")}</Empty>
      ) : (
        <div className="card divide-y divide-stone-100">
          {list.map((p) => (
            <Link key={p.id} href={`/people/${p.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-stone-50">
              <div>
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-stone-500">{p.lastActivity ? `Last activity ${formatDate(p.lastActivity)}` : "No entries yet"}</div>
              </div>
              <div className="text-right text-sm">
                {!p.balances.length && <span className="text-stone-500">{t("Settled")}</span>}
                {p.balances.map((b) => (
                  <div key={b.currency} className={b.amount > 0 ? "text-emerald-700" : "text-red-700"}>
                    {b.amount > 0 ? t("owes you") : t("you owe")}{" "}
                    <Money value={Math.abs(b.amount)} currency={b.currency} className="font-medium" />
                  </div>
                ))}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
