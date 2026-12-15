import { describe, expect, it } from "vitest";
import { simulatePayoff } from "@/lib/debt";

describe("simulatePayoff", () => {
  it("pays off a zero-interest debt in balance / payment months", () => {
    const r = simulatePayoff([{ id: "a", name: "A", balance: 1000_00, apr: 0, minimumPayment: 100_00 }], 0, "avalanche");
    expect(r.months).toBe(10);
    expect(r.totalInterest).toBe(0);
  });

  it("charges interest and extra payments shorten the payoff", () => {
    const debt = [{ id: "a", name: "A", balance: 5000_00, apr: 12, minimumPayment: 150_00 }];
    const slow = simulatePayoff(debt, 0, "avalanche");
    const fast = simulatePayoff(debt, 100_00, "avalanche");
    expect(slow.months).toBeGreaterThan(fast.months!);
    expect(slow.totalInterest).toBeGreaterThan(fast.totalInterest);
  });

  it("avalanche costs no more interest than snowball", () => {
    const debts = [
      { id: "card", name: "Card", balance: 3000_00, apr: 22, minimumPayment: 90_00 },
      { id: "small", name: "Small", balance: 800_00, apr: 5, minimumPayment: 30_00 },
    ];
    const av = simulatePayoff(debts, 200_00, "avalanche");
    const sb = simulatePayoff(debts, 200_00, "snowball");
    expect(av.totalInterest).toBeLessThanOrEqual(sb.totalInterest);
    expect(sb.payoffMonthIndex.get("small")!).toBeLessThan(av.payoffMonthIndex.get("small")!);
  });

  it("reports never when the payment doesn't cover interest", () => {
    const r = simulatePayoff([{ id: "a", name: "A", balance: 10000_00, apr: 24, minimumPayment: 100_00 }], 0, "avalanche");
    expect(r.months).toBeNull();
  });
});
