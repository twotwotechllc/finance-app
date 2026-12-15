import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { logIn } from "@/server/actions";

export const metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Log in</h1>
      <ActionForm action={logIn} className="space-y-3">
        <div>
          <label className="label" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className="input" />
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" className="input" />
        </div>
        <SubmitButton className="btn-primary w-full">Log in</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-center text-sm text-stone-500">
        New here? <Link href="/signup" className="font-medium text-emerald-700 hover:underline">Create an account</Link>
      </p>
    </>
  );
}
