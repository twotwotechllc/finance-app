/** Every currency the runtime knows (ISO 4217), with names and decimal places. */

export const ALL_CURRENCIES: string[] = (() => {
  try {
    return Intl.supportedValuesOf("currency");
  } catch {
    return ["EUR", "USD", "GBP", "CHF", "ALL", "MKD", "RSD", "BAM", "TRY", "SEK", "NOK", "DKK", "PLN", "CZK", "HUF", "RON", "BGN", "CAD", "AUD", "JPY", "CNY"];
  }
})();

/** Shown first in pickers. */
export const POPULAR_CURRENCIES = ["EUR", "USD", "GBP", "CHF", "ALL", "MKD", "RSD", "TRY", "SEK", "NOK", "CAD", "AUD"];

export function isCurrency(code: unknown): code is string {
  return typeof code === "string" && ALL_CURRENCIES.includes(code);
}

export function currencyName(code: string, language = "en") {
  try {
    return new Intl.DisplayNames([language], { type: "currency" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/** Decimal places used when displaying the currency (JPY 0, EUR 2, KWD 3). */
export function currencyDigits(code: string) {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency: code }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Country (ISO 3166 alpha-2) → its usual currency, for the setup screen. */
export const COUNTRY_CURRENCY: Record<string, string> = {
  XK: "EUR", AL: "ALL", MK: "MKD", RS: "RSD", ME: "EUR", BA: "BAM", HR: "EUR", SI: "EUR", TR: "TRY",
  DE: "EUR", AT: "EUR", CH: "CHF", FR: "EUR", IT: "EUR", ES: "EUR", PT: "EUR", NL: "EUR", BE: "EUR", LU: "EUR",
  IE: "EUR", FI: "EUR", GR: "EUR", CY: "EUR", MT: "EUR", EE: "EUR", LV: "EUR", LT: "EUR", SK: "EUR",
  GB: "GBP", SE: "SEK", NO: "NOK", DK: "DKK", PL: "PLN", CZ: "CZK", HU: "HUF", RO: "RON", BG: "BGN",
  US: "USD", CA: "CAD", AU: "AUD", NZ: "NZD", JP: "JPY", CN: "CNY", IN: "INR", AE: "AED", SA: "SAR",
  BR: "BRL", MX: "MXN", ZA: "ZAR", SG: "SGD", HK: "HKD", KR: "KRW", IL: "ILS",
};

export const COUNTRIES = Object.keys(COUNTRY_CURRENCY);

export function countryName(code: string, language = "en") {
  try {
    return new Intl.DisplayNames([language], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function flag(country: string) {
  return country
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}
