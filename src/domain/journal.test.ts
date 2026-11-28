import { describe, expect, it } from "vitest";
import { entryFlags, entryPlan, journalInputSchema, journalStats, newestFirst, realizedPnl, type JournalEntry, type JournalInput } from "@/domain/journal";

function input(over: Partial<JournalInput> = {}): JournalInput {
  return journalInputSchema.parse({
    sessionDate: "2026-11-30",
    ticker: "tsla",
    right: "call",
    contract: "TSLA 2026-12-04 350C",
    contracts: 1,
    plannedEntryPrice: 0.5,
    plannedEntryTime: "09:35",
    actualEntryPrice: 0.5,
    actualEntryTime: "09:36",
    exitPrice: null,
    exitDate: null,
    exitTime: null,
    exitReason: null,
    netLiqAtEntry: 1000,
    bidAtEntry: 0.49,
    askAtEntry: 0.51,
    newsDay: false,
    chasedMarked: false,
    ...over,
  });
}

let n = 0;
function entry(over: Partial<JournalInput> = {}, createdAt = "2026-11-30T14:36:00.000Z"): JournalEntry {
  n += 1;
  return { id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, createdAt, updatedAt: createdAt, input: input(over) };
}

const ids = (flags: { id: string }[]) => flags.map((f) => f.id);

describe("journal schema", () => {
  it("normalizes the ticker and fills plan defaults from the notes and settings", () => {
    const parsed = input();
    expect(parsed.ticker).toBe("TSLA");
    expect(parsed.targetPct).toBe(10);
    expect(parsed.commission).toBe(2);
    expect(parsed.cutPcts).toEqual([10, 15]);
    expect(parsed.notes).toBe("");
  });

  it("rejects bad times, dates, prices, and unknown fields", () => {
    const base = { ...input() };
    expect(journalInputSchema.safeParse({ ...base, actualEntryTime: "9:36" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, sessionDate: "2026-02-30" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, actualEntryPrice: 0 }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, contracts: 1.5 }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, broker: "send" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, bidAtEntry: 0.6, askAtEntry: 0.5 }).success).toBe(false);
  });

  it("requires exit price and time together", () => {
    const base = { ...input() };
    expect(journalInputSchema.safeParse({ ...base, exitPrice: 0.57 }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, exitTime: "09:50" }).success).toBe(false);
    expect(journalInputSchema.safeParse({ ...base, exitPrice: 0.57, exitTime: "09:50", exitReason: "target" }).success).toBe(true);
    expect(journalInputSchema.safeParse({ ...base, exitPrice: 0, exitTime: "15:59", exitReason: "expired" }).success).toBe(true);
  });
});

describe("entry plan", () => {
  it("shows the LIMIT with commission and the cut prices", () => {
    const plan = entryPlan(input());
    expect(plan.limitPrice).toBe(0.57);
    expect(plan.cuts).toEqual([
      { pct: 10, price: 0.45 },
      { pct: 15, price: 0.42 },
    ]);
    expect(plan.premium).toBeCloseTo(50);
    expect(plan.spreadPct).toBeCloseTo(4);
  });
});

describe("rule-break flags", () => {
  it("gives a clean in-window trade no flags", () => {
    const e = entry();
    expect(entryFlags(e, [e])).toEqual([]);
  });

  it("flags an exit below the deepest planned cut", () => {
    const e = entry({ exitPrice: 0.3, exitTime: "10:30", exitReason: "cut" });
    expect(ids(entryFlags(e, [e]))).toContain("held-past-stop");
    const ok = entry({ exitPrice: 0.43, exitTime: "10:30", exitReason: "cut" });
    expect(ids(entryFlags(ok, [ok]))).not.toContain("held-past-stop");
  });

  it("flags a chase by the user's mark or by fill vs plan", () => {
    const marked = entry({ chasedMarked: true });
    expect(ids(entryFlags(marked, [marked]))).toContain("chased");
    const computed = entry({ plannedEntryPrice: 0.5, actualEntryPrice: 0.56 });
    expect(ids(entryFlags(computed, [computed]))).toContain("chased");
    const within = entry({ plannedEntryPrice: 0.5, actualEntryPrice: 0.52 });
    expect(ids(entryFlags(within, [within]))).not.toContain("chased");
    expect(ids(entryFlags(within, [within], { chaseTolerancePct: 2 }))).toContain("chased");
  });

  it("flags an entry after 09:45 ET", () => {
    const at945 = entry({ actualEntryTime: "09:45" });
    expect(ids(entryFlags(at945, [at945]))).not.toContain("late-entry");
    const late = entry({ actualEntryTime: "09:46" });
    expect(ids(entryFlags(late, [late]))).toContain("late-entry");
  });

  it("flags the second trade of a day, not the first", () => {
    const first = entry({ actualEntryTime: "09:35" });
    const second = entry({ actualEntryTime: "09:40", ticker: "NVDA" });
    const otherDay = entry({ sessionDate: "2026-12-01" });
    const all = [second, first, otherDay];
    expect(ids(entryFlags(first, all))).not.toContain("second-trade");
    expect(ids(entryFlags(second, all))).toContain("second-trade");
    expect(ids(entryFlags(otherDay, all))).not.toContain("second-trade");
  });

  it("flags a news day, a 10%+ spread, and premium over 10% of Net Liq", () => {
    const e = entry({ newsDay: true, bidAtEntry: 0.45, askAtEntry: 0.55, contracts: 3, netLiqAtEntry: 1000 });
    expect(ids(entryFlags(e, [e])).sort()).toEqual(["news-day", "oversized", "wide-spread"]);
    const noNetLiq = entry({ contracts: 30, netLiqAtEntry: null });
    expect(ids(entryFlags(noNetLiq, [noNetLiq]))).not.toContain("oversized");
  });

  it("cites a source on every flag", () => {
    const e = entry({ newsDay: true, chasedMarked: true, actualEntryTime: "10:00", exitPrice: 0.1, exitTime: "11:00", exitReason: "other" });
    for (const flag of entryFlags(e, [e])) expect(flag.source.length).toBeGreaterThan(5);
  });
});

describe("stats and P/L", () => {
  it("computes realized P/L after the recorded commission", () => {
    expect(realizedPnl(input({ exitPrice: 0.57, exitTime: "09:50", exitReason: "target" }))).toBeCloseTo(5);
    expect(realizedPnl(input())).toBeNull();
  });

  it("counts trades, flags, wins, losses, and open trades from history", () => {
    const win = entry({ exitPrice: 0.57, exitTime: "09:50", exitReason: "target" });
    const loss = entry({ sessionDate: "2026-12-01", exitPrice: 0.3, exitTime: "11:00", exitReason: "cut" });
    const open = entry({ sessionDate: "2026-12-02", newsDay: true, netLiqAtEntry: null });
    const stats = journalStats([win, loss, open]);
    expect(stats).toMatchObject({ trades: 3, open: 1, closed: 2, wins: 1, losses: 1, tradesWithFlags: 2, totalFlags: 2, netLiqMissing: 1 });
    expect(stats.realizedPnl).toBeCloseTo(5 + -22);
    expect(stats.flagCounts).toEqual({ "held-past-stop": 1, "news-day": 1 });
  });

  it("lists newest first", () => {
    const a = entry({ sessionDate: "2026-11-30" });
    const b = entry({ sessionDate: "2026-12-01" });
    expect(newestFirst([a, b]).map((e) => e.id)).toEqual([b.id, a.id]);
  });
});
