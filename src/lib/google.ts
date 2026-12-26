import "server-only";

/** Where Google sends the user back. APP_URL wins (set it in production); otherwise the request's own origin. */
export function googleRedirectUri(requestUrl: string) {
  const base = process.env.APP_URL?.replace(/\/$/, "") || new URL(requestUrl).origin;
  return `${base}/api/auth/google/callback`;
}

export const OAUTH_STATE_COOKIE = "fa_oauth_state";

/** Values pasted into a dashboard often pick up spaces, quotes or line breaks; Google then answers "invalid_client". */
const clean = (v: string | undefined) => (v ?? "").trim().replace(/^["']|["']$/g, "").trim();
export const googleClientId = () => clean(process.env.GOOGLE_CLIENT_ID);
export const googleClientSecret = () => clean(process.env.GOOGLE_CLIENT_SECRET);
