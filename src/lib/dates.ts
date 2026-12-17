/** Month keys are "YYYY-MM". Dates are "YYYY-MM-DD" strings (no time zone). */

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth() {
  return todayISO().slice(0, 7);
}

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function isMonthKey(s: string | undefined | null): s is string {
  return !!s && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
}

export function addMonths(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${pad((idx % 12) + 1)}`;
}

export function monthStart(month: string) {
  return `${month}-01`;
}

export function monthEnd(month: string) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${pad(last)}`;
}

/*
 * Month names are spelled out here instead of using the browser's Intl data: browsers ship
 * different (or no) Albanian data, and server and browser must render the same text.
 */
const MONTHS = {
  en: {
    long: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    short: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
  sq: {
    long: ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"],
    short: ["jan", "shk", "mar", "pri", "maj", "qer", "korr", "gush", "sht", "tet", "nën", "dhj"],
  },
};
const names = (lang?: string) => (lang === "sq" ? MONTHS.sq : MONTHS.en);

export function monthLabel(month: string, style: "long" | "short" = "long", lang?: string) {
  const [y, m] = month.split("-").map(Number);
  return `${names(lang)[style][m - 1]} ${y}`;
}

export function monthsBetween(from: string, to: string) {
  const out: string[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) out.push(m);
  return out;
}

export function formatDate(iso: string, lang?: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${pad(d)} ${names(lang).short[m - 1]} ${y}`;
}
