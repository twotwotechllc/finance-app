import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { reconvertAll, updateSettings } from "@/server/actions";
import { getRates } from "@/server/data";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <Suspense fallback={<Loading />}>
      <SettingsPage />
    </Suspense>
  );
}

async function SettingsPage() {
  const user = await requireUser();
  const rates = await getRates(user.id);
  const other = user.baseCurrency === "EUR" ? "USD" : "EUR";
  const reconvert = async () => {
    "use server";
    await reconvertAll();
  };

  return (
    <>
      <PageHeader title="Settings" />
      <div className="card max-w-xl p-6">
        <ActionForm action={updateSettings} className="space-y-4">
          <div>
            <label className="label">Name</label>
            <input name="name" defaultValue={user.name} className="input" />
          </div>
          <div>
            <label className="label">Main currency</label>
            <select name="baseCurrency" defaultValue={user.baseCurrency} className="input">
              <option value="EUR">Euro (EUR)</option>
              <option value="USD">US dollar (USD)</option>
            </select>
            <p className="mt-1 text-xs text-stone-500">The budget and reports are shown in this currency.</p>
          </div>
          <div>
            <label className="label">Exchange rate: 1 {other} = ? {user.baseCurrency}</label>
            <input name="rate" defaultValue={rates[other] ?? ""} inputMode="decimal" className="input tabular" />
            <p className="mt-1 text-xs text-stone-500">
              Used to convert {other} transactions when you add them. If you switch the main currency, enter the rate for the new direction (1 {user.baseCurrency} = ? {other}). Automatic daily rates come later.
            </p>
          </div>
          <SubmitButton>Save settings</SubmitButton>
        </ActionForm>
        <form action={reconvert} className="mt-6 border-t border-stone-200 pt-4">
          <p className="mb-2 text-sm text-stone-500">Re-convert every past {other} transaction with the current rate (changes historic reports).</p>
          <button className="btn-secondary">Re-convert all</button>
        </form>
      </div>
    </>
  );
}
