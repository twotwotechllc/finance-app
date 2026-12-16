import type { Currency } from "@/db/schema";
import { currencyDigits } from "./currencies";

/**
 * Amounts are stored as integer hundredths of the currency unit for every currency
 * (cents for EUR, 1/100 yen for JPY). Display uses the currency's own decimal places.
 */
export function formatMoney(minor: number, currency: Currency, opts: { sign?: boolean } = {}) {
  const digits = currencyDigits(currency);
  return new Intl.NumberFormat("en-IE", {
    style: "currency",
    currency,
    minimumFractionDigits: Math.min(digits, 2),
    maximumFractionDigits: Math.min(digits, 2),
    signDisplay: opts.sign ? "exceptZero" : "auto",
  }).format(minor / 100);
}

/**
 * Parse a user-entered or CSV amount into integer minor units.
 * Accepts "1,234.56", "1.234,56", "-12,5", "(12.50)", "€ 12.50", "12.50 EUR".
 * Returns null when the text is not a number.
 */
export function parseAmount(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  // Strip currency symbols/codes and spaces (incl. non-breaking/thin spaces).
  s = s.replace(/[A-Za-z€$£\s  ']/g, "");
  if (s.startsWith("-") || s.startsWith("−")) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    negative = !negative;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let decimalSep: "." | "," | null = null;
  if (lastDot >= 0 && lastComma >= 0) {
    // Both present: whichever comes last is the decimal separator.
    decimalSep = lastDot > lastComma ? "." : ",";
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    // "1,234,567" (several) or "1.234" (exactly three digits after) are thousands
    // separators; bank exports show two decimals. "12.5" and "12,50" are decimals.
    const isThousands = parts.length > 2 || parts[1].length === 3;
    decimalSep = isThousands ? null : sep;
  }
  const normalized = decimalSep
    ? s.replace(decimalSep === "." ? /,/g : /\./g, "").replace(decimalSep, ".")
    : s.replace(/[.,]/g, "");
  const value = Number(normalized);
  if (!Number.isFinite(value)) return null;
  const minor = Math.round(value * 100);
  return negative ? -minor : minor;
}

/** Convert an amount with a known rate (units of target per 1 unit of source). */
export function convert(minor: number, rate: number) {
  return Math.round(minor * rate);
}

/** Convert with a rate table (currency → units of base per 1 unit). Unknown rates count as 1. */
export function toBase(minor: number, from: Currency, base: Currency, rates: Partial<Record<Currency, number>>): number {
  if (from === base) return minor;
  return Math.round(minor * (rates[from] ?? 1));
}

/** Minor units → decimal string for form inputs, e.g. -1250 → "-12.50". */
export function toInputValue(minor: number | null | undefined) {
  if (minor === null || minor === undefined) return "";
  return (minor / 100).toFixed(2);
}
