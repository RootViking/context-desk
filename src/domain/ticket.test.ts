import { describe, expect, it } from "vitest";
import { entryWindow, formatCountdown, ticketMath } from "@/domain/ticket";

describe("ticket math", () => {
  it("sizes from 10% of Net Liq and shows the LIMIT with commission and the cuts", () => {
    const t = ticketMath({ netLiq: 2500, premium: 0.5, bid: 0.49, ask: 0.51, contracts: null });
    expect(t.budget).toBe(250);
    expect(t.maxContracts).toBe(5);
    expect(t.contracts).toBe(5);
    expect(t.premiumTotal).toBeCloseTo(250);
    // $250 × 1.10 = $275 + $2 = $277 ÷ 500 = 0.554 → 0.56
    expect(t.limit?.limitPrice).toBe(0.56);
    expect(t.cuts.map((c) => c.price)).toEqual([0.45, 0.42]);
    expect(t.cuts[0].lossDollars).toBeCloseTo(25);
    expect(t.spreadWide).toBe(false);
    expect(t.warnings).toEqual([]);
  });

  it("matches the course example at one contract", () => {
    expect(ticketMath({ netLiq: 1000, premium: 0.5, bid: null, ask: null, contracts: 1 }).limit?.limitPrice).toBe(0.57);
  });

  it("warns when one contract is over budget, a typed size is too big, or the spread is wide", () => {
    const big = ticketMath({ netLiq: 517, premium: 0.6, bid: 0.5, ask: 0.6, contracts: null });
    expect(big.maxContracts).toBe(0);
    expect(big.contracts).toBeNull();
    expect(big.limit).toBeNull();
    expect(big.warnings.join(" ")).toMatch(/more than 10% of Net Liq/);
    expect(big.warnings.join(" ")).toMatch(/Spread 18\.2%/);
    const over = ticketMath({ netLiq: 2500, premium: 0.5, bid: null, ask: null, contracts: 8 });
    expect(over.warnings.join(" ")).toMatch(/more than the 5/);
  });

  it("leaves size unknown without Net Liq instead of guessing", () => {
    const t = ticketMath({ netLiq: null, premium: 1.2, bid: null, ask: null, contracts: null });
    expect(t.maxContracts).toBeNull();
    expect(t.limit).toBeNull();
    expect(t.cuts).toHaveLength(2);
    expect(t.warnings.join(" ")).toMatch(/Net Liq is blank/);
  });
});

describe("entry window", () => {
  it("counts down to 09:30 ET and then the 15 minutes left", () => {
    const before = entryWindow(new Date("2026-11-30T14:20:00Z")); // 09:20 EST Monday
    expect(before.state).toBe("before-open");
    expect(before.secondsToOpen).toBe(600);
    const open = entryWindow(new Date("2026-11-30T14:40:00Z")); // 09:40
    expect(open.state).toBe("open");
    expect(open.secondsLeft).toBe(300);
  });

  it("points at the next trading day after the window, skipping weekends and holidays", () => {
    const after = entryWindow(new Date("2026-11-25T15:00:00Z")); // Wed 10:00 → Thanksgiving is closed → Fri
    expect(after.state).toBe("after-window");
    expect(after.session.date).toBe("2026-11-27");
    expect(after.session.kind).toBe("early-close");
    const holiday = entryWindow(new Date("2026-11-26T14:00:00Z"));
    expect(holiday.state).toBe("no-session-today");
    expect(holiday.session.date).toBe("2026-11-27");
    const weekend = entryWindow(new Date("2026-11-28T15:00:00Z")); // Saturday
    expect(weekend.session.date).toBe("2026-11-30");
    expect(weekend.opensAt).toBe("2026-11-30T14:30:00.000Z");
  });

  it("handles daylight time", () => {
    const summer = entryWindow(new Date("2026-07-06T13:35:00Z")); // 09:35 EDT
    expect(summer.state).toBe("open");
    expect(summer.secondsLeft).toBe(600);
  });

  it("formats countdowns", () => {
    expect(formatCountdown(9)).toBe("0:09");
    expect(formatCountdown(754)).toBe("12:34");
    expect(formatCountdown(3 * 3600 + 4 * 60)).toBe("3h 04m");
    expect(formatCountdown(2 * 86_400 + 3600)).toBe("2d 1h 00m");
  });
});
