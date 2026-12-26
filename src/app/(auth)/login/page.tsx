import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { AuthCard } from "@/components/auth-card";
import { getOptionalUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";
import { logIn } from "@/server/actions";
import { DemoLink } from "../demo-link";

export const metadata = { title: "Log in" };

export default function LoginPage(props: PageProps<"/login">) {
  return (
    <Suspense fallback={<div className="auth-card h-96" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/login">) {
  if (await getOptionalUser()) redirect("/");
  const t = await getT();
  const { error } = await searchParams;
  return (
    <>
      <AuthCard tab="login" t={t} error={typeof error === "string" ? error : undefined}>
        <ActionForm action={logIn} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">{t("Email")}</label>
            <input id="email" name="email" type="email" required autoComplete="email" className="auth-input" />
          </div>
          <div>
            <label className="label" htmlFor="password">{t("Password")}</label>
            <input id="password" name="password" type="password" required autoComplete="current-password" className="auth-input" />
          </div>
          <SubmitButton className="auth-btn">{t("Log in")}</SubmitButton>
        </ActionForm>
      </AuthCard>
      <DemoLink t={t} />
    </>
  );
}
