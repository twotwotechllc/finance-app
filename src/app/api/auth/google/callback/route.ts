import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession } from "@/lib/auth";
import { googleRedirectUri, OAUTH_STATE_COOKIE } from "@/lib/google";
import { getLang } from "@/lib/i18n/server";

type GoogleProfile = { sub: string; email?: string; email_verified?: boolean; name?: string; given_name?: string };

/** Step 2: Google sends the user back with a code; exchange it, then sign in or create the account. */
export async function GET(req: NextRequest) {
  const fail = (code = "google") => NextResponse.redirect(new URL(`/login?error=${code}`, req.url));
  const jar = await cookies();
  const expected = jar.get(OAUTH_STATE_COOKIE)?.value;
  jar.delete(OAUTH_STATE_COOKIE);
  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  if (!code || !state || !expected || state !== expected) return fail();

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID ?? "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        redirect_uri: googleRedirectUri(req.url),
        grant_type: "authorization_code",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!tokenRes.ok) return fail();
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) return fail();
    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { authorization: `Bearer ${access_token}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!profileRes.ok) return fail();
    const profile = (await profileRes.json()) as GoogleProfile;
    if (!profile.sub) return fail();
    if (!profile.email || !profile.email_verified) return fail("google_email");
    const email = profile.email.toLowerCase();

    let [user] = await db.select({ id: users.id }).from(users).where(eq(users.googleId, profile.sub));
    if (!user) {
      // Same verified email as an existing account: link Google to it.
      [user] = await db.update(users).set({ googleId: profile.sub }).where(eq(users.email, email)).returning({ id: users.id });
    }
    if (!user) {
      [user] = await db
        .insert(users)
        .values({ name: profile.given_name || profile.name || email.split("@")[0], email, googleId: profile.sub, language: await getLang() })
        .returning({ id: users.id });
    }
    await createSession(user.id);
  } catch {
    return fail();
  }
  return NextResponse.redirect(new URL("/", req.url));
}
