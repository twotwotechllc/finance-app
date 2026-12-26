import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { googleClientId, googleClientSecret, googleRedirectUri, OAUTH_STATE_COOKIE } from "@/lib/google";

/** Step 1 of "Sign in with Google": send the user to Google's consent screen. */
export async function GET(req: NextRequest) {
  const clientId = googleClientId();
  if (!clientId || !googleClientSecret()) return NextResponse.redirect(new URL("/login?error=google_off", req.url));
  const state = randomBytes(24).toString("base64url");
  (await cookies()).set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleRedirectUri(req.url),
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  }).toString();
  return NextResponse.redirect(url);
}
