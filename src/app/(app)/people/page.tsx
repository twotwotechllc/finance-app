import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Empty, Loading, Money, PageHeader, Stat } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { toBase } from "@/lib/money";
import { createPerson } from "@/server/actions";
import { getRates, listPeopleWithBalances } from "@/server/data";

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
  const [list, rates] = await Promise.all([listPeopleWithBalances(user.id), getRates(user.id)]);
  const cur = user.baseCurrency;
  const conv = (v: number, c: "EUR" | "USD") => (c === cur || rates[c] ? toBase(v, c, cur, rates) : 0);
  const all = list.flatMap((p) => p.balances);
  const owedToMe = all.filter((b) => b.amount > 0).reduce((s, b) => s + conv(b.amount, b.currency), 0);
  const iOwe = all.filter((b) => b.amount < 0).reduce((s, b) => s + conv(-b.amount, b.currency), 0);

  return (
    <>
      <PageHeader title="Lent & borrowed" subtitle="Keep track of money between you and friends, family or colleagues." />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Others owe me"><span className="text-emerald-700"><Money value={owedToMe} currency={cur} /></span></Stat>
        <Stat label="I owe others"><span className="text-red-700"><Money value={iOwe} currency={cur} /></span></Stat>
        <Stat label="Net"><Money value={owedToMe - iOwe} currency={cur} colored /></Stat>
      </div>

      <ActionForm action={createPerson} resetOnSuccess className="card mb-6 flex flex-wrap items-end gap-2 p-4">
        <div>
          <label className="label">Add a person</label>
          <input name="name" required placeholder="Name" className="input w-56" />
        </div>
        <div className="flex-1">
          <label className="label">Notes</label>
          <input name="notes" placeholder="Optional" className="input" />
        </div>
        <SubmitButton>Add</SubmitButton>
      </ActionForm>

      {!list.length ? (
        <Empty title="Nobody here yet">Add someone, then record money you lent them or borrowed from them, and repayments.</Empty>
      ) : (
        <div className="card divide-y divide-stone-100">
          {list.map((p) => (
            <Link key={p.id} href={`/people/${p.id}`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-stone-50">
              <div>
                <div className="font-medium">{p.name}</div>
                <div className="text-xs text-stone-500">{p.lastActivity ? `Last activity ${formatDate(p.lastActivity)}` : "No entries yet"}</div>
              </div>
              <div className="text-right text-sm">
                {!p.balances.length && <span className="text-stone-500">Settled</span>}
                {p.balances.map((b) => (
                  <div key={b.currency} className={b.amount > 0 ? "text-emerald-700" : "text-red-700"}>
                    {b.amount > 0 ? "Owes you " : "You owe "}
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
