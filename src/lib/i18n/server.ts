import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isLang, LANG_COOKIE, translator, type Lang } from ".";

/** The visitor's language: cookie, then the browser's Accept-Language, then English. */
export const getLang = cache(async (): Promise<Lang> => {
  const c = (await cookies()).get(LANG_COOKIE)?.value;
  if (isLang(c)) return c;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*sq\b/i.test(accept) ? "sq" : "en";
});

export async function getT() {
  return translator(await getLang());
}

export async function setLangCookie(lang: Lang) {
  (await cookies()).set(LANG_COOKIE, lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
}
