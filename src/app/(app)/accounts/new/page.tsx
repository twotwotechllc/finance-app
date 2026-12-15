import Link from "next/link";
import { AccountForm } from "@/components/account-form";
import { PageHeader } from "@/components/ui";
import { todayISO } from "@/lib/dates";
import { connection } from "next/server";
import { Suspense } from "react";

export const metadata = { title: "Add account" };

export default function Page() {
  return (
    <>
      <PageHeader title="Add account" actions={<Link href="/accounts" className="btn-ghost">Cancel</Link>} />
      <div className="card max-w-3xl p-6">
        <Suspense fallback={null}>
          <Form />
        </Suspense>
      </div>
    </>
  );
}

async function Form() {
  await connection(); // "today" must be computed per request
  return <AccountForm today={todayISO()} />;
}
