"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { accounts, categoryGroups, transactions, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { isCurrency } from "@/lib/currencies";
import { todayISO } from "@/lib/dates";
import { isLang } from "@/lib/i18n";
import { getLang, getT, setLangCookie } from "@/lib/i18n/server";
import { parseAmount } from "@/lib/money";
import { FOCUS_AREAS, TEMPLATES, type TemplateKey } from "@/lib/templates";
import { mustConvert, ratesFor } from "./fx";
import { applyTemplate } from "./seed";

export type SetupResult = { error?: string };

/** The welcome setup is one form split into four steps on the client; this saves it all at once. */
export async function completeSetup(_: SetupResult, fd: FormData): Promise<SetupResult> {
  let next = "/";
  try {
    const user = await requireUser({ setup: true });
    const t = await getT();
    const lang = await getLang();
    const data = Object.fromEntries(fd.entries()) as Record<string, string>;
    if (data.skip) data.accountChoice = "later";
    const input = z
      .object({
        country: z.string().regex(/^[A-Z]{2}$/).optional().or(z.literal("")),
        baseCurrency: z.string().refine(isCurrency, t("Pick a currency")),
        template: z.enum(Object.keys(TEMPLATES) as [TemplateKey, ...TemplateKey[]]),
        accountChoice: z.enum(["account", "import", "later"]),
        accountName: z.string().trim().max(100).optional(),
        accountType: z.enum(["checking", "savings", "cash", "wallet", "credit_card", "loan"]).optional(),
        accountCurrency: z.string().optional(),
        accountBalance: z.string().optional(),
      })
      .parse(data);
    const focus = fd.getAll("focus").map(String).filter((f) => (FOCUS_AREAS as readonly string[]).includes(f));

    let account: { name: string; type: NonNullable<typeof input.accountType>; currency: string; balance: number } | null = null;
    if (input.accountChoice === "account") {
      const name = input.accountName?.trim();
      if (!name) return { error: t("Give your account a name, or choose Later") };
      const cur = input.accountCurrency && isCurrency(input.accountCurrency) ? input.accountCurrency : input.baseCurrency;
      const parsed = input.accountBalance?.trim() ? parseAmount(input.accountBalance) : 0;
      if (parsed === null) return { error: t("Balance is not a number") };
      const type = input.accountType ?? "checking";
      const isDebt = type === "loan" || type === "credit_card";
      account = { name, type, currency: cur, balance: isDebt ? -Math.abs(parsed) : parsed };
    }
    let openingBase = 0;
    if (account?.balance) {
      const table = account.currency === input.baseCurrency ? { [input.baseCurrency]: 1 } : await ratesFor(user.id, input.baseCurrency, [account.currency]);
      openingBase = mustConvert(table, account.balance, account.currency, input.baseCurrency);
    }

    let accountId: string | null = null;
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ country: input.country || null, baseCurrency: input.baseCurrency, focus, language: lang, onboardedAt: new Date() })
        .where(eq(users.id, user.id));
      // Running the setup twice (e.g. back button) must not duplicate envelopes.
      const existing = await tx.select({ id: categoryGroups.id }).from(categoryGroups).where(eq(categoryGroups.userId, user.id)).limit(1);
      if (!existing.length) await applyTemplate(tx, user.id, input.template, lang);
      if (account) {
        const onBudget = account.type !== "loan";
        const [acc] = await tx
          .insert(accounts)
          .values({ userId: user.id, name: account.name, type: account.type, currency: account.currency, onBudget })
          .returning({ id: accounts.id });
        accountId = acc.id;
        if (account.balance) {
          await tx.insert(transactions).values({
            userId: user.id,
            accountId: acc.id,
            date: todayISO(),
            payee: t("Starting balance"),
            isStartingBalance: true,
            isIncome: onBudget && account.balance > 0,
            amount: account.balance,
            baseAmount: openingBase,
            cleared: true,
          });
        }
      }
    });
    if (isLang(lang)) await setLangCookie(lang);
    next = input.accountChoice === "import" ? "/import" : accountId ? "/budget" : "/";
  } catch (e) {
    if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "Invalid input" };
    if (e instanceof Error && !("digest" in e)) return { error: e.message };
    throw e;
  }
  refresh();
  redirect(next);
}
