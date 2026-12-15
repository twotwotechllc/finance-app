import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { signUp } from "@/server/actions";

export const metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Create your account</h1>
      <ActionForm action={signUp} className="space-y-3">
        <div>
          <label className="label" htmlFor="name">Name</label>
          <input id="name" name="name" required autoComplete="name" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="baseCurrency">Main currency</label>
          <select id="baseCurrency" name="baseCurrency" className="input" defaultValue="EUR">
            <option value="EUR">Euro (EUR)</option>
            <option value="USD">US dollar (USD)</option>
          </select>
          <p className="mt-1 text-xs text-stone-500">Your budget and reports use this currency. Accounts can be in either.</p>
        </div>
        <SubmitButton className="btn-primary w-full">Create account</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-center text-sm text-stone-500">
        Already have an account? <Link href="/login" className="font-medium text-emerald-700 hover:underline">Log in</Link>
      </p>
    </>
  );
}
