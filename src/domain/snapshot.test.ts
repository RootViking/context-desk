import { describe, expect, it } from "vitest";
import type { Candle } from "@/domain/bars";
import { buildSnapshot } from "@/domain/snapshot";

function trend(n: number): Candle[] {
  return Array.from({ length: n }, (_, i) => {
    const close = 100 + i * 0.8;
    return { time: 1_794_840_000 + i * 900, open: close - 0.3, high: close + 0.5, low: close - 0.5, close, volume: 1000 };
  });
}

describe("snapshot", () => {
  it("builds a compact read with Unknowns kept Unknown", () => {
    const up = trend(200);
    const { snapshot } = buildSnapshot({
      symbol: "SPY",
      now: new Date("2026-11-27T15:00:00.000Z"),
      candles: { "15m": up, "1h": up, "1d": up },
      barsStamp: null,
      quote: null,
      quoteError: "Quote unavailable.",
      pulseQuotes: {},
      chain: null,
      chainError: null,
      fomcMeetings: [],
      fomcError: "Not retrieved.",
      wire: null,
      events: [],
      accountSize: null,
    });
    expect(snapshot.read.bias).toBe("bullish");
    expect(snapshot.candidate.side).toBe("call");
    expect(snapshot.candidate.strike).toBeNull();
    expect(snapshot.risk.level).toBe("unknown");
    expect(snapshot.barsAge.grade).toBe("unknown");
    expect(snapshot.chart.length).toBe(160);
    expect(snapshot.chart.at(-1)!.upper).not.toBeNull();
    expect(snapshot.pulse.map((p) => p.symbol)).toEqual(["SPY", "QQQ", "TSLA", "SPCX", "NVDA", "META"]);
    expect(snapshot.notes.some((n) => /Earnings/.test(n))).toBe(true);
  });
});

describe("snapshot trades", () => {
  it("lists open trades with LIMIT and cuts and counts today's trades", async () => {
    const { tradeSummary } = await import("@/domain/snapshot");
    const base = {
      sessionDate: "2026-11-30", ticker: "TSLA", right: "call" as const, contract: "TSLA 2026-12-04 350C", contracts: 1,
      plannedEntryPrice: 0.5, plannedEntryTime: "09:35", actualEntryPrice: 0.5, actualEntryTime: "09:36",
      targetPct: 10, commission: 2, cutPcts: [10, 15], exitPrice: null, exitDate: null, exitTime: null, exitReason: null,
      netLiqAtEntry: 5000, bidAtEntry: 0.49, askAtEntry: 0.51, newsDay: false, chasedMarked: false, notes: "",
    };
    const entry = { id: "00000000-0000-4000-8000-000000000001", createdAt: "2026-11-30T14:36:00.000Z", updatedAt: "2026-11-30T14:36:00.000Z", input: base };
    const summary = tradeSummary([entry], null, "2026-11-30");
    expect(summary.open).toHaveLength(1);
    expect(summary.open![0].limitPrice).toBe(0.57);
    expect(summary.open![0].cuts.map((c) => c.price)).toEqual([0.45, 0.42]);
    expect(summary.todayCount).toBe(1);
    expect(tradeSummary(null, "data/journal.json is not valid JSON.", "2026-11-30")).toMatchObject({ open: null, todayCount: null });
  });
});
