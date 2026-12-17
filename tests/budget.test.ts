import { describe, expect, it } from "vitest";
import { computeBudgetMonth } from "@/lib/budget";

describe("computeBudgetMonth", () => {
  const base = {
    categoryIds: ["food", "rent"],
    assignments: [
      { categoryId: "food", month: "2026-11", amount: 300_00 },
      { categoryId: "rent", month: "2026-11", amount: 500_00 },
      { categoryId: "food", month: "2026-12", amount: 250_00 },
      { categoryId: "food", month: "2027-01", amount: 999_00 },
    ],
    activity: [
      { categoryId: "food", month: "2026-11", amount: -350_00 },
      { categoryId: "rent", month: "2026-11", amount: -500_00 },
      { categoryId: "food", month: "2026-12", amount: -100_00 },
    ],
    incomeThroughMonth: 1200_00,
  };

  it("carries balances forward, including overspending", () => {
    const b = computeBudgetMonth({ ...base, month: "2026-12" });
    const food = b.envelopes.get("food")!;
    expect(food.assigned).toBe(250_00);
    expect(food.activity).toBe(-100_00);
    // 300 - 350 + 250 - 100
    expect(food.available).toBe(100_00);
    expect(b.envelopes.get("rent")!.available).toBe(0);
  });

  it("computes ready to assign without future months", () => {
    const b = computeBudgetMonth({ ...base, month: "2026-12" });
    expect(b.readyToAssign).toBe(1200_00 - 1050_00);
  });

  it("keeps money conserved: available + ready = income + activity", () => {
    const b = computeBudgetMonth({ ...base, month: "2026-12" });
    expect(b.totalAvailable + b.readyToAssign).toBe(1200_00 - 950_00);
  });
});
