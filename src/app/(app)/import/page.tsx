import { Suspense } from "react";
import { ConfirmButton } from "@/components/action-form";
import { CsvImporter } from "@/components/csv-importer";
import { Loading, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { undoImport } from "@/server/actions";
import { listAccounts, listImports } from "@/server/data";

export const metadata = { title: "Import CSV" };

export default function Page(props: PageProps<"/import">) {
  return (
    <Suspense fallback={<Loading />}>
      <ImportPage {...props} />
    </Suspense>
  );
}

async function ImportPage({ searchParams }: PageProps<"/import">) {
  const sp = await searchParams;
  const user = await requireUser();
  const [accounts, history] = await Promise.all([listAccounts(user.id), listImports(user.id)]);
  const account = typeof sp.account === "string" ? sp.account : undefined;

  return (
    <>
      <PageHeader
        title="Import CSV"
        subtitle="Upload a statement exported from your bank, PayPal or Paysera. Columns are detected automatically and you can adjust them before importing."
      />
      <CsvImporter accounts={accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency }))} defaultAccountId={account} />

      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-2 text-sm font-medium text-stone-500">Recent imports</h2>
          <div className="card divide-y divide-stone-100">
            {history.map(({ imp, accountName }) => (
              <div key={imp.id} className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
                <div>
                  <span className="font-medium">{imp.fileName}</span>
                  <span className="text-stone-500"> → {accountName} · {imp.imported} imported, {imp.skipped} duplicates · {imp.createdAt.toLocaleString("en-GB")}</span>
                </div>
                <ConfirmButton action={undoImport} fields={{ id: imp.id }} className="text-xs text-red-600 hover:underline" confirmText="Remove all transactions from this import?">
                  Undo
                </ConfirmButton>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
