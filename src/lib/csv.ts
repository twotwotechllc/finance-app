/**
 * Bank/wallet CSV import (pure, runs on client and server).
 *
 * Flow: parse the file → guess a column mapping from the header row (with presets for
 * PayPal and keyword lists in English and Albanian for local banks such as ProCredit Bank
 * Kosovo and BPB) → the user can correct the mapping → rows are normalized into
 * { date, payee, memo, amount } with a fingerprint for de-duplication.
 */
import Papa from "papaparse";
import { parseAmount } from "./money";

export type DateFormat = "YMD" | "DMY" | "MDY";

export type CsvMapping = {
  format: string; // preset id, for display/history
  date: number;
  dateFormat: DateFormat;
  payee: number | null;
  memo: number | null;
  /** Either a single signed amount column… */
  amount: number | null;
  /** …or separate debit (money out) and credit (money in) columns. */
  debit: number | null;
  credit: number | null;
  /** Optional column that says "D"/"C" (debit/credit) for an unsigned amount column. */
  direction: number | null;
  /** Optional currency column: rows in another currency are skipped. */
  currency: number | null;
  /** Optional status column: rows whose status is not completed are skipped. */
  status: number | null;
  /** Flip every sign (for exports that show spending as positive). */
  invert: boolean;
};

export type ParsedCsv = { headers: string[]; rows: string[][]; headerRow: number };

export type NormalizedRow = {
  line: number;
  date: string;
  payee: string;
  memo: string;
  amount: number;
  hash: string;
};

export type RowError = { line: number; message: string };

export function parseCsv(text: string): ParsedCsv {
  const clean = text.replace(/^\uFEFF/, "");
  // Papa's delimiter sniffing is confused by decimal commas in ";"-separated bank files,
  // so try each delimiter and keep the one that yields a recognizable header row.
  let best: ParsedCsv | null = null;
  let bestScore = -1;
  for (const delimiter of [";", ",", "\t", "|"]) {
    const result = Papa.parse<string[]>(clean, { delimiter, skipEmptyLines: "greedy" });
    const all = (result.data as string[][]).map((r) => r.map((c) => (c ?? "").trim()));
    const candidate = pickHeader(all);
    const g = guessColumns(candidate.headers);
    const found = g.date !== null && (g.amount !== null || g.debit !== null || g.credit !== null);
    const score = (found ? 1000 : 0) + candidate.headers.length;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }
  return best!;
}

function pickHeader(all: string[][]): ParsedCsv {
  // Some bank exports put a title/account block above the table: use the first row that
  // looks like a header (has a date-like and an amount-like column name).
  let headerRow = 0;
  for (let i = 0; i < Math.min(all.length, 25); i++) {
    const g = guessColumns(all[i]);
    if (g.date !== null && (g.amount !== null || g.debit !== null || g.credit !== null)) {
      headerRow = i;
      break;
    }
  }
  const headers = all[headerRow] ?? [];
  const rows = all.slice(headerRow + 1).filter((r) => r.some((c) => c !== ""));
  return { headers, rows, headerRow };
}

// ─── Column guessing ───────────────────────────────────────────────────────

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // ë → e, ç → c
    .replace(/[^a-z0-9/ ]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/ ?\/ ?/g, "/")
    .trim();

const KEYWORDS = {
  date: ["transaction date", "booking date", "date", "data e transaksionit", "data e regjistrimit", "data", "datum", "date and time", "data dhe ora"],
  valueDate: ["value date", "data e valutes", "valuta"],
  payee: ["name", "payee", "merchant", "recipient payer", "recipient/payer", "counterparty", "beneficiary", "perfituesi", "marresi", "paguesi", "emri", "partneri"],
  memo: ["description", "details", "payment purpose", "purpose", "memo", "narrative", "reference", "pershkrimi", "pershkrim", "detajet", "qellimi", "arsyeja", "pershkrimi i transaksionit", "subject", "item title", "type"],
  amount: ["net", "amount", "shuma", "vlera", "amount and currency", "sum", "iznos"],
  debit: ["debit", "debi", "money out", "withdrawal", "dalje", "terheqje", "paid out"],
  credit: ["credit", "kredi", "money in", "deposit", "hyrje", "depozite", "paid in"],
  direction: ["credit/debit", "debit/credit", "d/c", "c/d", "dr/cr", "debit/kredit", "kredi/debi", "lloji d/k", "d/k"],
  currency: ["currency", "valuta e llogarise", "monedha", "valuta"],
  status: ["status", "statusi"],
};

function findColumn(headers: string[], keywords: string[], exclude: Set<number>) {
  const h = headers.map(norm);
  // Exact matches first, in keyword priority order, then "contains" matches.
  for (const k of keywords) {
    const i = h.findIndex((x, idx) => !exclude.has(idx) && x === k);
    if (i >= 0) return i;
  }
  for (const k of keywords) {
    if (k.length < 4) continue;
    const i = h.findIndex((x, idx) => !exclude.has(idx) && x.includes(k));
    if (i >= 0) return i;
  }
  return null;
}

export function guessColumns(headers: string[]) {
  const used = new Set<number>();
  const take = (keys: string[]) => {
    const i = findColumn(headers, keys, used);
    if (i !== null) used.add(i);
    return i;
  };
  const direction = take(KEYWORDS.direction);
  const date = take(KEYWORDS.date);
  take(KEYWORDS.valueDate); // reserve so it is not mistaken for something else
  const debit = take(KEYWORDS.debit);
  const credit = take(KEYWORDS.credit);
  const amount = take(KEYWORDS.amount);
  const status = take(KEYWORDS.status);
  const payee = take(KEYWORDS.payee);
  const memo = take(KEYWORDS.memo);
  const currency = take(KEYWORDS.currency);
  return { date, debit, credit, amount, status, payee, memo, currency, direction };
}

export function detectFormatName(headers: string[]): string {
  const h = headers.map(norm);
  const has = (x: string) => h.includes(x);
  if (has("gross") && has("net") && (has("balance impact") || has("transaction id"))) return "paypal";
  if (h.some((x) => x.includes("paysera"))) return "paysera";
  if (h.some((x) => x.includes("pershkrim") || x === "debi" || x === "kredi")) return "kosovo-bank";
  return "generic";
}

export const FORMAT_LABELS: Record<string, string> = {
  paypal: "PayPal activity export",
  paysera: "Paysera statement",
  "kosovo-bank": "Kosovo bank statement (ProCredit / BPB style)",
  generic: "Generic CSV",
};

export function guessMapping(parsed: ParsedCsv): CsvMapping {
  const format = detectFormatName(parsed.headers);
  const g = guessColumns(parsed.headers);
  const hasSplit = g.debit !== null || g.credit !== null;
  const mapping: CsvMapping = {
    format,
    date: g.date ?? 0,
    dateFormat: "DMY",
    payee: g.payee,
    memo: g.memo,
    amount: hasSplit && g.amount !== null && norm(parsed.headers[g.amount]) !== "net" ? null : g.amount,
    debit: g.debit,
    credit: g.credit,
    direction: g.direction,
    currency: g.currency,
    status: format === "paypal" ? g.status : null,
    invert: false,
  };
  if (mapping.amount !== null) {
    mapping.debit = null;
    mapping.credit = null;
  }
  mapping.dateFormat = guessDateFormat(parsed.rows.map((r) => r[mapping.date] ?? ""));
  return mapping;
}

// ─── Dates ─────────────────────────────────────────────────────────────────

export function guessDateFormat(samples: string[]): DateFormat {
  let firstOver12 = false;
  let secondOver12 = false;
  for (const raw of samples.slice(0, 200)) {
    const s = raw.trim();
    if (/^\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(s)) return "YMD";
    const m = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})/);
    if (!m) continue;
    if (Number(m[1]) > 12) firstOver12 = true;
    if (Number(m[2]) > 12) secondOver12 = true;
  }
  if (secondOver12 && !firstOver12) return "MDY";
  return "DMY"; // Europe-first default
}

export function parseDate(raw: string, format: DateFormat): string | null {
  const s = raw.trim();
  let y: number, m: number, d: number;
  const ymd = s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  const other = s.match(/^(\d{1,2})[-./](\d{1,2})[-./](\d{2,4})/);
  if (ymd) {
    [y, m, d] = [Number(ymd[1]), Number(ymd[2]), Number(ymd[3])];
  } else if (other) {
    const a = Number(other[1]);
    const b = Number(other[2]);
    y = Number(other[3]);
    if (y < 100) y += 2000;
    [d, m] = format === "MDY" ? [b, a] : [a, b];
  } else {
    return null;
  }
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// ─── Normalization ─────────────────────────────────────────────────────────

const DONE_STATUSES = ["completed", "complete", "success", "successful", "done", "e kryer", "kryer", "perfunduar"];

function isDebitMarker(v: string) {
  const x = norm(v);
  return ["d", "dr", "debit", "debi", "dalje", "-"].includes(x);
}

export function normalizeRows(
  parsed: ParsedCsv,
  mapping: CsvMapping,
  accountCurrency: string,
): { rows: NormalizedRow[]; errors: RowError[]; skipped: number } {
  const rows: NormalizedRow[] = [];
  const errors: RowError[] = [];
  let skipped = 0;
  const seen = new Map<string, number>();
  const cell = (r: string[], i: number | null) => (i === null ? "" : (r[i] ?? "").trim());

  parsed.rows.forEach((r, idx) => {
    const line = parsed.headerRow + idx + 2; // 1-based line in the file
    if (mapping.status !== null) {
      const st = norm(cell(r, mapping.status));
      if (st && !DONE_STATUSES.includes(st)) {
        skipped++;
        return;
      }
    }
    if (mapping.currency !== null) {
      const cur = cell(r, mapping.currency).toUpperCase();
      if (cur && /^[A-Z]{3}$/.test(cur) && cur !== accountCurrency) {
        skipped++;
        return;
      }
    }
    const date = parseDate(cell(r, mapping.date), mapping.dateFormat);
    if (!date) {
      // Footer lines such as "Closing balance" have no date: skip them quietly.
      if (r.filter(Boolean).length <= 3) skipped++;
      else errors.push({ line, message: `Can't read the date "${cell(r, mapping.date)}"` });
      return;
    }

    let amount: number | null = null;
    if (mapping.amount !== null) {
      amount = parseAmount(cell(r, mapping.amount));
      if (amount !== null && mapping.direction !== null && isDebitMarker(cell(r, mapping.direction))) {
        amount = -Math.abs(amount);
      }
    } else {
      const debit = parseAmount(cell(r, mapping.debit));
      const credit = parseAmount(cell(r, mapping.credit));
      if (debit !== null || credit !== null) {
        amount = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
      }
    }
    if (amount === null) {
      errors.push({ line, message: "No amount on this row" });
      return;
    }
    if (amount === 0) {
      skipped++;
      return;
    }
    if (mapping.invert) amount = -amount;

    const payee = cell(r, mapping.payee).slice(0, 200);
    const memo = cell(r, mapping.memo).slice(0, 500);
    const base = `${date}|${amount}|${(payee || memo).toLowerCase().replace(/\s+/g, " ")}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    rows.push({ line, date, payee, memo, amount, hash: `${base}|${n}` });
  });

  return { rows, errors, skipped };
}
