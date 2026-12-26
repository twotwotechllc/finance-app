import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { and, eq, gt, sql } from "drizzle-orm";
import { io } from "next/cache";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";

const COOKIE = "fa_session";
const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  jar.delete(COOKIE);
}

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  baseCurrency: string;
  country: string | null;
  language: string;
  onboarded: boolean;
  isDemo: boolean;
  focus: string[];
  /** "pro" = paying (or demo), "trial" = in the free 14-day Pro trial, "free" = Free plan. */
  plan: "pro" | "trial" | "free";
  /** Whether Pro features are unlocked (paying, trial or demo). */
  pro: boolean;
  trialEndsAt: Date;
  hasSubscription: boolean;
};

/** The signed-in user, or null. Deduplicated per request. */
export const getOptionalUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      baseCurrency: users.baseCurrency,
      country: users.country,
      language: users.language,
      onboarded: sql<boolean>`${users.onboardedAt} is not null`,
      isDemo: users.isDemo,
      focus: users.focus,
      plan: sql<"pro" | "trial" | "free">`case when ${users.isDemo} or ${users.proUntil} > now() then 'pro' when ${users.trialEndsAt} > now() then 'trial' else 'free' end`,
      trialEndsAt: users.trialEndsAt,
      hasSubscription: sql<boolean>`${users.paddleSubscriptionId} is not null`,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, hashToken(token)), gt(sessions.expiresAt, sql`now()`)))
    .limit(1);
  return row ? { ...row, pro: row.plan !== "free" } : null;
});

/**
 * The signed-in user; redirects to /login when there is none, and to the welcome setup
 * until it is finished (pass `setup: true` on the setup screens themselves).
 */
export async function requireUser(opts: { setup?: boolean } = {}): Promise<SessionUser> {
  // Pages that need a user are per-request: this also lets them read the clock (today's date).
  await io();
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  if (!user.onboarded && !opts.setup) redirect("/welcome");
  return user;
}
