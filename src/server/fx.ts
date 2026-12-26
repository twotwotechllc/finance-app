import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { accounts, exchangeRates, fxRates, personEntries } from "@/db/schema";
import { todayISO } from "@/lib/dates";

/**
 * Exchange rates.
 *
 * Market rates are stored in `fx_rates` as "1 EUR = rate units of currency", one row per day.
 * - Frankfurter (European Central Bank reference rates) for the ~30 currencies the ECB
 *   publishes, with full history, so a transaction converts at the rate of its own date.
 * - open.er-api.com as a fallback for every other currency (latest rate only).
 * A user can override any currency in Settings (`exchange_rates`: 1 unit = rate units of their
 * main currency); an override always wins.
 */

const ECB = new Set(
  "AUD BGN BRL CAD CHF CNY CZK DKK GBP HKD HUF IDR ILS INR ISK JPY KRW MXN MYR NOK NZD PHP PLN RON SEK SGD THB TRY USD ZAR".split(" "),
);

const TIMEOUT_MS = 4000;
const failedRecently = new Map<string, number>();

async function getJson(url: string) {
  const last = failedRecently.get(url.split("/").slice(0, 3).join("/"));
  if (last && Date.now() - last < 10 * 60_000) return null; // don't hammer a source that's down
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as unknown;
  } catch {
    failedRecently.set(url.split("/").slice(0, 3).join("/"), Date.now());
    return null;
  }
}

async function store(rows: { date: string; currency: string; rate: number; source: string }[]) {
  const clean = rows.filter((r) => Number.isFinite(r.rate) && r.rate > 0 && /^[A-Z]{3}$/.test(r.currency));
  for (let i = 0; i < clean.length; i += 500) {
    await db
      .insert(fxRates)
      .values(clean.slice(i, i + 500).map((r) => ({ ...r, rate: String(r.rate) })))
      .onConflictDoNothing();
  }
}

/** Fetch ECB rates for a single day or a date range (inclusive). */
async function fetchEcb(from: string, to = from) {
  const path = from === to ? from : `${from}..${to}`;
  const json = (await getJson(`https://api.frankfurter.app/${path}?from=EUR`)) as
    | { date?: string; rates?: Record<string, number | Record<string, number>> }
    | null;
  if (!json?.rates) return false;
  const rows: { date: string; currency: string; rate: number; source: string }[] = [];
  if (json.date) {
    for (const [c, r] of Object.entries(json.rates)) rows.push({ date: json.date, currency: c, rate: r as number, source: "ecb" });
  } else {
    for (const [d, day] of Object.entries(json.rates))
      for (const [c, r] of Object.entries(day as Record<string, number>)) rows.push({ date: d, currency: c, rate: r, source: "ecb" });
  }
  await store(rows);
  return true;
}

/** Latest rates for every currency (fallback source). */
async function fetchOpen() {
  const json = (await getJson("https://open.er-api.com/v6/latest/EUR")) as
    | { result?: string; time_last_update_unix?: number; rates?: Record<string, number> }
    | null;
  if (json?.result !== "success" || !json.rates) return false;
  const date = new Date((json.time_last_update_unix ?? Date.now() / 1000) * 1000).toISOString().slice(0, 10);
  await store(Object.entries(json.rates).map(([currency, rate]) => ({ date, currency, rate, source: "open-er-api" })));
  return true;
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}

/** Per currency: the closest stored market rate on or before `date` (else the first one after). */
async function lookup(currencies: string[], date: string) {
  if (currencies.length === 0) return new Map<string, { rate: number; date: string }>();
  const rows = await db.execute<{ currency: string; rate: string; date: string }>(sql`
    select distinct on (currency) currency, rate::text as rate, date::text as date
    from fx_rates
    where currency in ${currencies} and date <= ${date}
    order by currency, date desc`);
  const found = new Map(rows.map((r) => [r.currency, { rate: Number(r.rate), date: r.date }]));
  const missing = currencies.filter((c) => !found.has(c));
  if (missing.length) {
    const after = await db.execute<{ currency: string; rate: string; date: string }>(sql`
      select distinct on (currency) currency, rate::text as rate, date::text as date
      from fx_rates where currency in ${missing} order by currency, date asc`);
    for (const r of after) found.set(r.currency, { rate: Number(r.rate), date: r.date });
  }
  return found;
}

/**
 * Market rates "1 EUR = x currency" for a date, fetching what is missing or stale.
 * Never throws; currencies with no rate anywhere are simply absent.
 */
export async function marketRates(currencies: string[], date = todayISO(), opts: { fetch?: boolean } = {}) {
  const wanted = [...new Set(currencies.filter((c) => c !== "EUR"))];
  let found = await lookup(wanted, date);
  if (opts.fetch !== false) {
    const target = date > todayISO() ? todayISO() : date;
    const stale = (c: string) => {
      const f = found.get(c);
      return !f || f.date > target || daysBetween(f.date, target) > 4;
    };
    const staleEcb = wanted.filter((c) => ECB.has(c) && stale(c));
    const staleOther = wanted.filter((c) => !ECB.has(c) && stale(c));
    let fetched = false;
    if (staleEcb.length) fetched = (await fetchEcb(target)) || fetched;
    // The fallback only has today's rate, so only use it for recent dates or when we have nothing.
    if (staleOther.length && (daysBetween(target, todayISO()) <= 4 || staleOther.some((c) => !found.has(c))))
      fetched = (await fetchOpen()) || fetched;
    if (staleEcb.some((c) => !found.has(c)) && !fetched) fetched = await fetchOpen();
    if (fetched) found = await lookup(wanted, date);
  }
  const out = new Map<string, number>([["EUR", 1]]);
  for (const [c, v] of found) out.set(c, v.rate);
  return out;
}

/** Make sure ECB history covers a date range (used before importing many dated rows). */
export async function prefetchRange(from: string, to: string) {
  const [{ n }] = await db.execute<{ n: number }>(
    sql`select count(distinct date)::int as n from fx_rates where source = 'ecb' and date between ${from} and ${to}`,
  );
  const businessDays = Math.max(1, Math.floor((daysBetween(from, to) + 1) * (5 / 7)) - 2);
  if (n < businessDays) await fetchEcb(from, to > todayISO() ? todayISO() : to);
}

export type RateTable = Record<string, number>;

/**
 * Rates as "1 unit of currency = rate units of base", for the given currencies on a date.
 * Overrides from Settings win; the base currency itself is always 1.
 * Currencies without any known rate are left out (callers decide what to do).
 */
export async function ratesFor(userId: string, base: string, currencies: string[], date = todayISO(), opts: { fetch?: boolean } = {}) {
  const list = [...new Set(currencies)].filter((c) => c !== base);
  const table: RateTable = { [base]: 1 };
  if (list.length === 0) return table;
  const overrides = await db
    .select()
    .from(exchangeRates)
    .where(and(eq(exchangeRates.userId, userId), inArray(exchangeRates.currency, list)));
  for (const o of overrides) table[o.currency] = Number(o.rate);
  const need = list.filter((c) => table[c] === undefined);
  if (need.length) {
    const market = await marketRates([...need, base], date, opts);
    const baseRate = market.get(base);
    if (baseRate) {
      for (const c of need) {
        const r = market.get(c);
        if (r) table[c] = baseRate / r;
      }
    }
  }
  return table;
}

/** Every currency the user holds money in (accounts + people ledger). */
export async function userCurrencies(userId: string) {
  const [a, p] = await Promise.all([
    db.selectDistinct({ c: accounts.currency }).from(accounts).where(eq(accounts.userId, userId)),
    db.selectDistinct({ c: personEntries.currency }).from(personEntries).where(eq(personEntries.userId, userId)),
  ]);
  return [...new Set([...a, ...p].map((r) => r.c))];
}

/** Rates for all the user's currencies, today. */
export async function currentRates(userId: string, base: string) {
  return ratesFor(userId, base, await userCurrencies(userId));
}

export function convertWith(table: RateTable, minor: number, from: string) {
  const r = table[from];
  if (r === undefined) return null;
  return Math.round(minor * r);
}

/** Converts or throws a friendly error when no rate is known. */
export function mustConvert(table: RateTable, minor: number, from: string, base: string) {
  const v = convertWith(table, minor, from);
  if (v === null) throw new Error(`No exchange rate for ${from} → ${base} yet. Add one in Settings.`);
  return v;
}

const rateAt = (currency: ReturnType<typeof sql>, date: ReturnType<typeof sql>) => sql`(case when ${currency} = 'EUR' then 1::numeric else coalesce(
  (select f.rate from fx_rates f where f.currency = ${currency} and f.date <= ${date} order by f.date desc limit 1),
  (select f.rate from fx_rates f where f.currency = ${currency} order by f.date asc limit 1)) end)`;

/** Fetch the rate history needed to re-express a user's transactions in `base`. */
export async function prepareRates(userId: string, base: string) {
  const [range] = await db.execute<{ min: string | null; max: string | null }>(sql`
    select min(t.date)::text as min, max(t.date)::text as max from transactions t
    join accounts a on a.id = t.account_id where t.user_id = ${userId} and a.currency <> ${base}`);
  if (range?.min && range.max) {
    await prefetchRange(range.min, range.max);
    await marketRates([...(await userCurrencies(userId)), base]);
  }
}

type Exec = Pick<typeof db, "execute">;

/**
 * Re-express every transaction of a user in `base`, each at the rate of its own date
 * (or the user's override). Rows with no known rate keep their current value.
 * Call prepareRates() first; this only reads rates already stored.
 */
export async function recomputeBaseAmounts(userId: string, base: string, exec: Exec = db) {
  await exec.execute(sql`
    update transactions t set base_amount = t.amount
    from accounts a where a.id = t.account_id and t.user_id = ${userId} and a.currency = ${base}`);
  const factor = sql`coalesce(
    (select e.rate from exchange_rates e where e.user_id = ${userId} and e.currency = a.currency),
    ${rateAt(sql`${base}`, sql`t.date`)} / nullif(${rateAt(sql`a.currency`, sql`t.date`)}, 0))`;
  await exec.execute(sql`
    update transactions t set base_amount = round(t.amount * ${factor})
    from accounts a
    where a.id = t.account_id and t.user_id = ${userId} and a.currency <> ${base} and ${factor} is not null`);
}
