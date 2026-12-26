import { describe, expect, it } from "vitest";
import { formatMoney, parseAmount, toBase } from "@/lib/money";

describe("parseAmount", () => {
  it.each([
    ["12.50", 1250],
    ["-12.50", -1250],
    ["1,234.56", 123456],
    ["1.234,56", 123456],
    ["-1 234,56", -123456],
    ["12,5", 1250],
    ["(45.00)", -4500],
    ["€ 9.99", 999],
    ["9.99 EUR", 999],
    ["1.234", 123400],
    ["1,000,000", 100000000],
    ["0.5", 50],
    ["+3", 300],
    ["25.00-", -2500],
  ])("%s → %d", (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it("rejects text", () => {
    expect(parseAmount("abc")).toBeNull();
    expect(parseAmount("")).toBeNull();
  });
});

describe("money helpers", () => {
  it("converts to base currency", () => {
    expect(toBase(1000, "USD", "EUR", { USD: 0.92 })).toBe(920);
    expect(toBase(1000, "EUR", "EUR", {})).toBe(1000);
  });
  it("formats", () => {
    expect(formatMoney(123456, "EUR")).toBe("€1,234.56");
    expect(formatMoney(-500, "USD")).toBe("-US$5.00");
  });
});
