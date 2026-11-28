import { describe, expect, it } from "vitest";
import { ceilCent, floorCent, limitSellTarget, PLAN10_RULES, PLAN10_SOURCES } from "@/domain/plan-rules";

describe("Plan 10% LIMIT target", () => {
  it("matches the worked example in Planes de Inversion.md: $50 → $55 → +$2 → $0.57", () => {
    const t = limitSellTarget({ debit: 0.5, contracts: 1 });
    expect(t.costTotal).toBeCloseTo(50);
    expect(t.targetTotal).toBeCloseTo(55);
    expect(t.targetWithCommission).toBeCloseTo(57);
    expect(t.limitPrice).toBe(0.57);
    expect(t.expression).toBe("$0.50 × 100 = $50.00; × 1.10 = $55.00; + $2.00 commission = $57.00; ÷ 100 = LIMIT $0.57");
  });

  it("spreads the one-order commission across contracts and rounds up to the cent", () => {
    const t = limitSellTarget({ debit: 1.1, contracts: 4 });
    expect(t.targetWithCommission).toBeCloseTo(486);
    expect(t.perShareExact).toBeCloseTo(1.215);
    expect(t.limitPrice).toBe(1.22);
    expect(t.expression).toMatch(/rounded up/);
  });

  it("accepts a different commission or percent", () => {
    expect(limitSellTarget({ debit: 0.5, contracts: 1, commission: 0 }).limitPrice).toBe(0.55);
    expect(limitSellTarget({ debit: 0.85, contracts: 1, targetPct: 35 }).targetWithCommission).toBeCloseTo(116.75);
  });

  it("refuses inputs that would invent a price", () => {
    expect(() => limitSellTarget({ debit: 0, contracts: 1 })).toThrow();
    expect(() => limitSellTarget({ debit: 1, contracts: 0 })).toThrow();
    expect(() => limitSellTarget({ debit: 1, contracts: 1.5 })).toThrow();
    expect(() => limitSellTarget({ debit: 1, contracts: 1, commission: -1 })).toThrow();
  });

  it("rounds cents without float drift", () => {
    expect(ceilCent(0.57)).toBe(0.57);
    expect(ceilCent(0.57 + 1e-12)).toBe(0.57);
    expect(ceilCent(0.5701)).toBe(0.58);
    expect(floorCent(0.45)).toBe(0.45);
    expect(floorCent(0.4499)).toBe(0.44);
  });

  it("cites a note for every Plan 10% number", () => {
    for (const key of Object.keys(PLAN10_RULES) as (keyof typeof PLAN10_RULES)[]) {
      expect(PLAN10_SOURCES[key].file.length).toBeGreaterThan(0);
    }
  });
});
