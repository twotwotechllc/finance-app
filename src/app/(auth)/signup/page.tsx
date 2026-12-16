import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthCard } from "@/components/auth-card";
import { getOptionalUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { signUp } from "@/server/actions";
import { DemoLink } from "../demo-link";

export const metadata = { title: "Sign up" };

export default function SignupPage(props: PageProps<"/signup">) {
  return (
    <Suspense fallback={<div className="auth-card h-96" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/signup">) {
  if (await getOptionalUser()) redirect("/");
  const t = await getT();
  const { error } = await searchParams;
  return (
    <>
      <AuthCard tab="signup" t={t} error={typeof error === "string" ? error : undefined}>
        <ActionForm action={signUp} className="space-y-4">
          <div>
            <label className="label" htmlFor="name">{t("Your name")}</label>
            <input id="name" name="name" required autoComplete="name" className="auth-input" />
          </div>
          <div>
            <label className="label" htmlFor="email">{t("Email")}</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="auth-input" />
          </div>
          <div>
            <label className="label" htmlFor="password">{t("Password")}</label>
            <input id="password" name="password" type="password" required minLength={8} autoComplete="new-password" className="auth-input" />
          </div>
          <div>
            <label className="label" htmlFor="confirm">{t("Confirm password")}</label>
            <input id="confirm" name="confirm" type="password" required minLength={8} autoComplete="new-password" className="auth-input" />
          </div>
          <SubmitButton className="auth-btn">{t("Create account")}</SubmitButton>
        </ActionForm>
      </AuthCard>
      <DemoLink t={t} />
    </>
  );
}
