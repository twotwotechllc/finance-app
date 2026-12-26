import { NextResponse, type NextRequest } from "next/server";
import { getOptionalUser } from "@/lib/auth";
import { isMonthKey } from "@/lib/dates";
import { listTransactions } from "@/server/data";

/** CSV cell: quote when needed, and neutralise leading =,+,-,@ so spreadsheets don't run it as a formula. */
function cell(v: string | number | null | undefined) {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
const amount = (minor: number) => (minor / 100).toFixed(2);

/** Download transactions as CSV. Takes the same filters as the Transactions page (account, category, month, q). */
export async function GET(req: NextRequest) {
  const user = await getOptionalUser();
  if (!user) return NextResponse.redirect(new URL("/login", req.url));
  const sp = req.nextUrl.searchParams;
  const month = sp.get("month");
  const id = (k: string) => {
    const v = sp.get(k) ?? "";
    return /^[0-9a-f-]{36}$/i.test(v) ? v : undefined;
  };
  const rows = await listTransactions(user.id, {
    accountId: id("account"),
    categoryId: id("category"),
    month: isMonthKey(month) ? month : undefined,
    search: sp.get("q")?.slice(0, 100) || undefined,
    limit: 100_000,
  });
  const header = ["Date", "Account", "Payee", "Category", "Memo", "Amount", "Currency", `Amount (${user.baseCurrency})`, "Cleared", "Transfer"];
  const lines = rows.map((r) =>
    [r.date, r.accountName, r.payee, r.categoryName, r.memo, amount(r.amount), r.currency, amount(r.baseAmount), r.cleared ? "yes" : "no", r.transferAccountId ? "yes" : "no"]
      .map(cell)
      .join(","),
  );
  // BOM so Excel opens UTF-8 (ë, ç, €) correctly.
  const body = "\uFEFF" + [header.map(cell).join(","), ...lines].join("\r\n") + "\r\n";
  const name = `transactions${month && isMonthKey(month) ? "-" + month : ""}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
