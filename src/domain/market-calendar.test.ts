import { describe, expect, it } from "vitest";
import { describeSessionDay, nextTradingDay, sessionDay } from "@/domain/market-calendar";
import { marketPhase } from "@/domain/session-clock";

describe("NYSE calendar", () => {
  it("knows 2026 and 2027 full-day closures", () => {
    expect(sessionDay("2026-11-26")).toMatchObject({ kind: "holiday", name: "Thanksgiving Day", calendarKnown: true });
    expect(sessionDay("2026-07-03").kind).toBe("holiday");
    expect(sessionDay("2027-03-26")).toMatchObject({ kind: "holiday", name: "Good Friday" });
    expect(sessionDay("2027-12-24").kind).toBe("holiday");
  });

  it("knows early closes at 13:00 ET", () => {
    expect(sessionDay("2026-11-27")).toMatchObject({ kind: "early-close", closeEt: "13:00" });
    expect(sessionDay("2026-12-24")).toMatchObject({ kind: "early-close", closeEt: "13:00" });
    expect(sessionDay("2027-11-26").kind).toBe("early-close");
    expect(describeSessionDay(sessionDay("2026-12-24"))).toMatch(/early close 13:00 ET/);
  });

  it("treats ordinary weekdays as regular and weekends as weekend", () => {
    expect(sessionDay("2026-11-30")).toMatchObject({ kind: "regular", closeEt: "16:00" });
    expect(sessionDay("2026-11-28").kind).toBe("weekend");
  });

  it("says when a year is outside the data file instead of claiming it is open", () => {
    const day = sessionDay("2028-07-04");
    expect(day.calendarKnown).toBe(false);
    expect(describeSessionDay(sessionDay("2028-07-05"))).toMatch(/not loaded/);
  });

  it("finds the next trading day past weekends and holidays", () => {
    expect(nextTradingDay("2026-11-26").date).toBe("2026-11-27");
    expect(nextTradingDay("2026-12-25").date).toBe("2026-12-28");
    expect(nextTradingDay("2027-01-01").date).toBe("2027-01-04");
  });

  it("drives the market phase", () => {
    expect(marketPhase(new Date("2026-11-26T15:00:00Z"))).toBe("closed"); // Thanksgiving 10:00 ET
    expect(marketPhase(new Date("2026-11-27T17:59:00Z"))).toBe("regular"); // 12:59 ET early close day
    expect(marketPhase(new Date("2026-11-27T18:00:00Z"))).toBe("after"); // 13:00 ET
    expect(marketPhase(new Date("2026-11-27T22:00:00Z"))).toBe("closed"); // 17:00 ET
    expect(marketPhase(new Date("2026-11-30T15:00:00Z"))).toBe("regular");
  });
});
