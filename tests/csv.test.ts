import { describe, expect, it } from "vitest";
import { guessMapping, normalizeRows, parseCsv, parseDate } from "@/lib/csv";

describe("parseDate", () => {
  it("reads common formats", () => {
    expect(parseDate("2026-12-05", "DMY")).toBe("2026-12-05");
    expect(parseDate("05.12.2026", "DMY")).toBe("2026-12-05");
    expect(parseDate("12/05/2026", "MDY")).toBe("2026-12-05");
    expect(parseDate("31/02/2026", "DMY")).toBeNull();
  });
});

describe("PayPal export", () => {
  const csv = [
    '"Date","Time","TimeZone","Name","Type","Status","Currency","Gross","Fee","Net","From Email Address","To Email Address","Transaction ID","Balance Impact"',
    '"12/03/2026","10:00:00","CET","Spotify","Preapproved Payment Bill User Payment","Completed","EUR","-10.99","0.00","-10.99","a","b","1","Debit"',
    '"12/04/2026","10:00:00","CET","Client Ltd","Payment Received","Completed","USD","200.00","-7.00","193.00","a","b","2","Credit"',
    '"12/05/2026","10:00:00","CET","Shop","Express Checkout Payment","Pending","EUR","-5.00","0.00","-5.00","a","b","3","Debit"',
    '"13/12/2026","10:00:00","CET","Friend","Payment Received","Completed","EUR","20,00","0,00","20,00","a","b","4","Credit"',
  ].join("\n");

  it("detects PayPal, keeps completed rows in the account currency", () => {
    const parsed = parseCsv(csv);
    const m = guessMapping(parsed);
    expect(m.format).toBe("paypal");
    expect(m.dateFormat).toBe("DMY");
    const { rows, skipped } = normalizeRows(parsed, m, "EUR");
    expect(rows.map((r) => [r.date, r.payee, r.amount])).toEqual([
      ["2026-03-12", "Spotify", -1099],
      ["2026-12-13", "Friend", 2000],
    ]);
    expect(skipped).toBe(2); // USD row + pending row
  });
});

describe("Kosovo bank style export", () => {
  const csv = [
    "ProCredit Bank;Statement",
    "Llogaria;1110000000000000",
    "",
    "Data;Data e valutës;Përshkrimi;Debi;Kredi;Bilanci",
    "01.12.2026;01.12.2026;PAGESA ME KARTELE VIVA FRESH;23,40;;976,60",
    "02.12.2026;02.12.2026;PAGA DHJETOR;;1.250,00;2.226,60",
    "02.12.2026;02.12.2026;PAGESA ME KARTELE VIVA FRESH;23,40;;2.203,20",
    "Bilanci përfundimtar;;;;;2.203,20",
  ].join("\n");

  it("finds the header row, reads debit/credit columns and decimal commas", () => {
    const parsed = parseCsv(csv);
    const m = guessMapping(parsed);
    expect(m.format).toBe("kosovo-bank");
    const { rows, errors } = normalizeRows(parsed, m, "EUR");
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.date, r.memo, r.amount])).toEqual([
      ["2026-12-01", "PAGESA ME KARTELE VIVA FRESH", -2340],
      ["2026-12-02", "PAGA DHJETOR", 125000],
      ["2026-12-02", "PAGESA ME KARTELE VIVA FRESH", -2340],
    ]);
  });

  it("gives identical rows distinct fingerprints that are stable across imports", () => {
    const a = normalizeRows(parseCsv(csv), guessMapping(parseCsv(csv)), "EUR").rows;
    const b = normalizeRows(parseCsv(csv), guessMapping(parseCsv(csv)), "EUR").rows;
    expect(new Set(a.map((r) => r.hash)).size).toBe(3);
    expect(a.map((r) => r.hash)).toEqual(b.map((r) => r.hash));
  });
});

describe("signed amount with direction column", () => {
  it("applies D/C markers", () => {
    const csv = "Date,Recipient / Payer,Amount,Currency,Credit/Debit,Payment purpose\n2026-12-01,Shop,15.00,EUR,D,Order 1\n2026-12-02,Boss,100.00,EUR,C,Salary";
    const parsed = parseCsv(csv);
    const m = guessMapping(parsed);
    const { rows } = normalizeRows(parsed, m, "EUR");
    expect(rows.map((r) => [r.payee, r.memo, r.amount])).toEqual([
      ["Shop", "Order 1", -1500],
      ["Boss", "Salary", 10000],
    ]);
  });
});
