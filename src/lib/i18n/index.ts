import { sq } from "./sq";

/**
 * Translations. The English text itself is the key, so a missing translation shows English.
 * `{name}` placeholders are filled from `vars`.
 */
export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "sq", label: "Shqip" },
] as const;
export type Lang = (typeof LANGUAGES)[number]["code"];
export const LANG_COOKIE = "fa_lang";

const DICTS: Record<Lang, Record<string, string>> = { en: {}, sq };

export function isLang(v: unknown): v is Lang {
  return v === "en" || v === "sq";
}

export type T = (text: string, vars?: Record<string, string | number>) => string;

export function translator(lang: Lang): T {
  const dict = DICTS[lang];
  return (text, vars) => {
    let out = dict[text] ?? text;
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  };
}

/** Locale used for dates and numbers. */
export function localeOf(lang: Lang) {
  return lang === "sq" ? "sq-AL" : "en-GB";
}
