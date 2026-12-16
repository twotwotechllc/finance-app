"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { commitImport, type ImportResult } from "@/server/actions";
import { FORMAT_LABELS, guessMapping, normalizeRows, parseCsv, type CsvMapping, type ParsedCsv } from "@/lib/csv";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import type { Currency } from "@/db/schema";
import { useLang, useT } from "@/lib/i18n/client";

type AccountOpt = { id: string; name: string; currency: Currency };

const COLUMN_FIELDS: { key: keyof CsvMapping; label: string; optional: boolean }[] = [
  { key: "date", label: "Date", optional: false },
  { key: "payee", label: "Payee / name", optional: true },
  { key: "memo", label: "Description", optional: true },
  { key: "amount", label: "Amount (signed)", optional: true },
  { key: "debit", label: "Money out (debit)", optional: true },
  { key: "credit", label: "Money in (credit)", optional: true },
  { key: "direction", label: "Debit/credit marker", optional: true },
  { key: "currency", label: "Currency", optional: true },
  { key: "status", label: "Status", optional: true },
];

export function CsvImporter({ accounts, defaultAccountId }: { accounts: AccountOpt[]; defaultAccountId?: string }) {
  const t = useT();
  const lang = useLang();
  const [accountId, setAccountId] = useState(defaultAccountId ?? accounts[0]?.id ?? "");
  const [fileName, setFileName] = useState("");
  const [parsed, setParsed] = useState<ParsedCsv | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [pending, startTransition] = useTransition();
  const account = accounts.find((a) => a.id === accountId);

  const normalized = useMemo(
    () => (parsed && mapping && account ? normalizeRows(parsed, mapping, account.currency) : null),
    [parsed, mapping, account],
  );

  async function onFile(file: File) {
    setResult(null);
    setFileName(file.name);
    const buf = await file.arrayBuffer();
    // Most exports are UTF-8; fall back to Windows-1250 (common for Albanian/Balkan banks).
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("�")) text = new TextDecoder("windows-1250").decode(buf);
    const p = parseCsv(text);
    setParsed(p);
    setMapping(guessMapping(p));
  }

  const setCol = (key: keyof CsvMapping, value: string) =>
    setMapping((m) => (m ? { ...m, [key]: value === "" ? null : Number(value) } : m));

  if (!accounts.length) {
    return (
      <div className="card p-6 text-sm">
        <Link href="/accounts/new" className="font-medium text-emerald-700 underline">{t("Add an account first.")}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="card grid gap-4 p-4 md:grid-cols-2">
        <div>
          <label className="label">{t("Import into account")}</label>
          <select className="input" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t("CSV file")}</label>
          <input
            type="file"
            accept=".csv,.txt,text/csv"
            className="input"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
              e.target.value = ""; // allow picking the same file again
            }}
          />
          {fileName && <p className="mt-1 text-xs text-stone-500">{t("Loaded:")} {fileName}</p>}
        </div>
      </div>

      {parsed && mapping && (
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-medium">
              {t("Columns")} <span className="ml-2 rounded bg-stone-100 px-2 py-0.5 text-xs font-normal text-stone-600">{t("Detected:")} {t(FORMAT_LABELS[mapping.format])}</span>
            </h2>
            <span className="text-xs text-stone-500">{t("{n} rows in file", { n: parsed.rows.length })}</span>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {COLUMN_FIELDS.map((f) => (
              <div key={f.key}>
                <label className="label">{t(f.label)}</label>
                <select className="input" value={(mapping[f.key] as number | null) ?? ""} onChange={(e) => setCol(f.key, e.target.value)}>
                  {f.optional && <option value="">—</option>}
                  {parsed.headers.map((h, i) => (
                    <option key={i} value={i}>{h || t("Column {n}", { n: i + 1 })}</option>
                  ))}
                </select>
              </div>
            ))}
            <div>
              <label className="label">{t("Date format")}</label>
              <select className="input" value={mapping.dateFormat} onChange={(e) => setMapping({ ...mapping, dateFormat: e.target.value as CsvMapping["dateFormat"] })}>
                <option value="DMY">{t("Day/Month/Year")}</option>
                <option value="MDY">{t("Month/Day/Year")}</option>
                <option value="YMD">{t("Year-Month-Day")}</option>
              </select>
            </div>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={mapping.invert} onChange={(e) => setMapping({ ...mapping, invert: e.target.checked })} />
            {t("Flip signs (use if spending shows up as money in)")}
          </label>
          <p className="mt-2 text-xs text-stone-500">{t("Use either one signed Amount column, or separate Money out / Money in columns. Rows in another currency, pending rows and exact duplicates of earlier imports are skipped.")}</p>
        </div>
      )}

      {normalized && account && (
        <div className="card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <span className="font-medium">{t("{n} transactions ready", { n: normalized.rows.length })}</span>
              {normalized.skipped > 0 && <span className="text-stone-500"> · {t("{n} skipped", { n: normalized.skipped })}</span>}
              {normalized.errors.length > 0 && <span className="text-red-700"> · {t("{n} rows with problems", { n: normalized.errors.length })}</span>}
              <span className="text-stone-500">
                {" "}· {t("net")} {formatMoney(normalized.rows.reduce((s, r) => s + r.amount, 0), account.currency)}
              </span>
            </div>
            <button
              className="btn-primary"
              disabled={pending || !normalized.rows.length}
              onClick={() =>
                startTransition(async () => {
                  const r = await commitImport({
                    accountId,
                    fileName,
                    format: mapping!.format,
                    rows: normalized.rows.map(({ date, payee, memo, amount, hash }) => ({ date, payee, memo, amount, hash })),
                  });
                  setResult(r);
                  if (r.ok) {
                    setParsed(null);
                    setMapping(null);
                  }
                })
              }
            >
              {pending ? t("Importing…") : t("Import {n} transactions", { n: normalized.rows.length })}
            </button>
          </div>
          {normalized.errors.length > 0 && (
            <ul className="mb-3 max-h-32 overflow-y-auto rounded bg-red-50 p-2 text-xs text-red-800">
              {normalized.errors.slice(0, 50).map((e) => (
                <li key={e.line}>{t("Line")} {e.line}: {e.message}</li>
              ))}
            </ul>
          )}
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface">
                <tr>
                  <th className="th">{t("Date")}</th>
                  <th className="th">{t("Payee")}</th>
                  <th className="th">{t("Description")}</th>
                  <th className="th text-right">{t("Amount")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {normalized.rows.slice(0, 200).map((r) => (
                  <tr key={r.hash}>
                    <td className="td whitespace-nowrap">{formatDate(r.date, lang)}</td>
                    <td className="td">{r.payee}</td>
                    <td className="td text-stone-500">{r.memo}</td>
                    <td className={`td text-right tabular ${r.amount > 0 ? "text-emerald-700" : ""}`}>{formatMoney(r.amount, account.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {normalized.rows.length > 200 && <p className="p-2 text-center text-xs text-stone-500">{t("Showing the first 200 rows.")}</p>}
          </div>
        </div>
      )}

      {result && (
        <div className={`rounded-lg p-4 text-sm ${result.error ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-900"}`}>
          {result.error ? t(result.error) : (
            <>
              {t("Imported {n} transactions.", { n: result.imported ?? 0 })}{" "}
              {result.duplicates ? t("Skipped {n} already imported.", { n: result.duplicates }) + " " : ""}
              <Link href={`/accounts/${accountId}`} className="font-medium underline">{t("Open the account to categorize them")}</Link>.
            </>
          )}
        </div>
      )}
    </div>
  );
}
