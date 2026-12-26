import { describe, expect, it } from "vitest";
import { ALL_CURRENCIES, COUNTRY_CURRENCY, currencyDigits, isCurrency } from "@/lib/currencies";
import { translator } from "@/lib/i18n";
import { sq } from "@/lib/i18n/sq";
import { formatMoney } from "@/lib/money";
import { TEMPLATES, templateGroups, templateSize } from "@/lib/templates";

describe("currencies", () => {
  it("knows the world's currencies", () => {
    expect(ALL_CURRENCIES.length).toBeGreaterThan(100);
    for (const c of ["EUR", "USD", "ALL", "MKD", "RSD", "CHF", "GBP", "JPY"]) expect(isCurrency(c)).toBe(true);
    expect(isCurrency("XXQ")).toBe(false);
  });
  it("every country maps to a real currency", () => {
    for (const c of Object.values(COUNTRY_CURRENCY)) expect(isCurrency(c)).toBe(true);
  });
  it("formats with each currency's own decimals", () => {
    expect(currencyDigits("JPY")).toBe(0);
    expect(formatMoney(123400, "JPY")).toBe("JP¥1,234");
    expect(formatMoney(123456, "ALL")).toContain("1,235"); // the lek is shown without decimals
    expect(formatMoney(123456, "MKD")).toContain("1,234.56");
  });
});

describe("translations", () => {
  it("falls back to English and fills placeholders", () => {
    const t = translator("sq");
    expect(t("Log in")).toBe("Hyr");
    expect(t("Not a real key")).toBe("Not a real key");
    expect(t("Hi {name}", { name: "Bujar" })).toBe("Përshëndetje, Bujar");
    expect(translator("en")("Hi {name}", { name: "Bujar" })).toBe("Hi Bujar");
  });
  it("keeps every placeholder in the Albanian text", () => {
    for (const [en, al] of Object.entries(sq)) {
      const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
      expect(vars(al), en).toBe(vars(en));
    }
  });
});

describe("budget templates", () => {
  it("have the advertised sizes in both languages", () => {
    expect(templateSize("minimal").categories).toBeLessThan(12);
    expect(templateSize("standard").categories).toBeGreaterThanOrEqual(18);
    expect(templateSize("detailed").categories).toBeGreaterThanOrEqual(40);
    expect(templateSize("empty").categories).toBe(0);
    for (const key of Object.keys(TEMPLATES) as (keyof typeof TEMPLATES)[]) {
      const en = templateGroups(key, "en").flatMap((g) => g.categories);
      const al = templateGroups(key, "sq").flatMap((g) => g.categories);
      expect(new Set(en).size).toBe(en.length);
      expect(new Set(al).size).toBe(al.length);
    }
  });
});
