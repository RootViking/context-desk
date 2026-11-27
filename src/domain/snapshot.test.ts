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
