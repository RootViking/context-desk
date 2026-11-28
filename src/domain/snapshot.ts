import type { AnalysisEvent } from "@/domain/analysis";
import { narrate } from "@/domain/analysis";
import type { Candle, Timeframe } from "@/domain/bars";
import { contractCandidate, type ContractCandidate } from "@/domain/candidate";
import type { ChainContract, ChainUnderlying } from "@/domain/chain-parse";
import { nextFomcDate } from "@/domain/coverage";
import { readDirection, type DirectionRead } from "@/domain/direction";
import type { FomcMeeting } from "@/domain/fed-parse";
import { classifyFreshness } from "@/domain/freshness";
import { bollinger, sma } from "@/domain/indicators";
import { PULSE_SYMBOLS, pulseRow, type PulseRow } from "@/domain/pulse";
import { applyQuoteToCandles, PROVIDER_LABEL, stampAge, type Quote, type StampAge } from "@/domain/quote";
import { marketPhase, type MarketPhase } from "@/domain/session-clock";
import { sessionDateET } from "@/domain/time";
import { eventRisk, filterWire, type EventRisk, type WireItem } from "@/domain/wire";
import { entryFlags, entryPlan, isOpen, type JournalEntry } from "@/domain/journal";
import { entryWindow, type EntryWindowState } from "@/domain/ticket";
import { describeSessionDay, sessionDay } from "@/domain/market-calendar";

export type SnapshotTrade = {
  id: string;
  ticker: string;
  right: "call" | "put";
  contract: string;
  contracts: number;
  fill: number;
  enteredAt: string;
  sessionDate: string;
  limitPrice: number;
  limitExpression: string;
  cuts: { pct: number; price: number }[];
  flags: string[];
};

export type SnapshotTrades = {
  /** Null when the journal could not be read; the error says why. */
  open: SnapshotTrade[] | null;
  todayCount: number | null;
  todayFlags: string[];
  error: string | null;
};

/** Open journal entries with their LIMIT and cut prices, and today's count, for the in-trade view. */
export function tradeSummary(entries: JournalEntry[] | null, error: string | null, sessionDate: string): SnapshotTrades {
  if (!entries) return { open: null, todayCount: null, todayFlags: [], error: error ?? "Journal not read." };
  const today = entries.filter((entry) => entry.input.sessionDate === sessionDate);
  const open = entries.filter(isOpen).map((entry) => {
    const plan = entryPlan(entry.input);
    return {
      id: entry.id,
      ticker: entry.input.ticker,
      right: entry.input.right,
      contract: entry.input.contract,
      contracts: entry.input.contracts,
      fill: entry.input.actualEntryPrice,
      enteredAt: entry.input.actualEntryTime,
      sessionDate: entry.input.sessionDate,
      limitPrice: plan.limitPrice,
      limitExpression: plan.limitExpression,
      cuts: plan.cuts,
      flags: entryFlags(entry, entries).map((flag) => flag.label),
    };
  });
  const todayFlags = [...new Set(today.flatMap((entry) => entryFlags(entry, entries).map((flag) => flag.label)))];
  return { open, todayCount: today.length, todayFlags, error: null };
}

/**
 * One compact JSON answer for a thin client, such as the installable desktop app.
 * Everything here is computed from the same loaders and rules the desk uses.
 * It carries each feed's measured stamp age and the same "interpretation, not a signal" notes.
 */
export type DeskSnapshot = {
  symbol: string;
  at: string;
  phase: MarketPhase;
  sessionDate: string;
  quote: { price: number; time: string; provider: string; bid: number | null; ask: number | null; age: StampAge } | null;
  quoteError: string | null;
  barsAge: StampAge;
  read: {
    combinedScore: number;
    bias: DirectionRead["bias"];
    confidence: DirectionRead["confidence"];
    headline: string;
    entry: DirectionRead["entry"];
    frames: { tf: Timeframe; label: string; score: number; bias: DirectionRead["bias"]; pctB: number | null; volatility: string; bandwidthPct: number | null; maStack: string; candle: string; stochK: number | null }[];
    components: { name: string; weight: number; score: number }[];
    disclaimer: string;
  };
  narrative: string[];
  events: AnalysisEvent[];
  candidate: Omit<ContractCandidate, "contract" | "alternates"> & { occ: string | null; alternates: { occ: string; strike: number; right: string; bid: number | null; ask: number | null }[] };
  chain: { loaded: boolean; age: StampAge | null; error: string | null };
  risk: EventRisk;
  wire: { retrievedAt: string | null; items: Pick<WireItem, "id" | "title" | "url" | "publisher" | "publishedAt" | "symbols" | "macroCue" | "tone">[]; brokenFeeds: number };
  pulse: (PulseRow & { provider: string | null; age: StampAge })[];
  trades: SnapshotTrades;
  entryWindow: { state: EntryWindowState; session: string; opensAt: string; closesAt: string; secondsToOpen: number; secondsLeft: number; dayLine: string };
  chart: { time: number; open: number; high: number; low: number; close: number; volume: number | null; upper: number | null; mid: number | null; lower: number | null; ma20: number | null; ma40: number | null }[];
  notes: string[];
};

export type SnapshotInput = {
  symbol: string;
  now: Date;
  candles: Record<Timeframe, Candle[]>;
  barsStamp: string | null;
  quote: Quote | null;
  quoteError: string | null;
  pulseQuotes: Record<string, Quote | null>;
  chain: { underlying: ChainUnderlying | null; contracts: ChainContract[]; retrievedAt: string; timestampIso: string | null } | null;
  chainError: string | null;
  fomcMeetings: FomcMeeting[];
  fomcError: string | null;
  wire: { retrievedAt: string; items: WireItem[]; brokenFeeds: number } | null;
  events: AnalysisEvent[];
  accountSize: number | null;
  journal?: { entries: JournalEntry[] | null; error: string | null };
};

export function buildSnapshot(input: SnapshotInput): { snapshot: DeskSnapshot; read: DirectionRead } {
  const { symbol, now } = input;
  const phase = marketPhase(now);
  const sessionDate = sessionDateET(now);
  const candles: Record<Timeframe, Candle[]> = {
    "15m": applyQuoteToCandles(input.candles["15m"], input.quote, 900),
    "1h": applyQuoteToCandles(input.candles["1h"], input.quote, 3600),
    "1d": applyQuoteToCandles(input.candles["1d"], input.quote, 86_400),
  };
  const read = readDirection(candles);
  const candidate = contractCandidate({
    read,
    chain: input.chain ? { underlying: input.chain.underlying, contracts: input.chain.contracts, retrievedAt: input.chain.retrievedAt } : null,
    accountSize: input.accountSize,
  });
  const fomc = nextFomcDate(input.fomcMeetings, sessionDate, input.fomcError);
  const wireItems = input.wire?.items ?? [];
  const fresh = (item: WireItem) => classifyFreshness(item.publishedAt, null, now).freshness === "fresh";
  const risk = eventRisk({
    sessionDate,
    fomcDate: fomc.state === "dated" ? fomc.meeting.startDate : null,
    fomcKnown: fomc.state === "dated",
    earningsDate: null,
    namedFreshCount: wireItems.filter((item) => item.symbols.includes(symbol) && fresh(item)).length,
    macroFreshCount: wireItems.filter((item) => item.macroCue !== null && fresh(item)).length,
  });
  const named = filterWire(wireItems, "symbol", symbol);
  const watch = filterWire(wireItems, "watchlist", symbol).filter((item) => !item.symbols.includes(symbol));
  const macro = filterWire(wireItems, "macro", symbol).filter((item) => item.symbols.length === 0);
  const wirePick = [...named.slice(0, 8), ...watch.slice(0, 6), ...macro.slice(0, 6)].map((item) => ({
    id: item.id,
    title: item.title,
    url: item.url,
    publisher: item.publisher,
    publishedAt: item.publishedAt,
    symbols: item.symbols,
    macroCue: item.macroCue,
    tone: item.tone,
  }));
  const m15 = candles["15m"];
  const closes = m15.map((c) => c.close);
  const bands = bollinger(closes);
  const ma20 = sma(closes, 20);
  const ma40 = sma(closes, 40);
  const from = Math.max(0, m15.length - 160);
  const chart = m15.slice(from).map((c, k) => {
    const i = from + k;
    const b = bands[i];
    return { ...c, upper: b?.upper ?? null, mid: b?.mid ?? null, lower: b?.lower ?? null, ma20: ma20[i], ma40: ma40[i] };
  });
  const pulse = PULSE_SYMBOLS.map((member) => {
    const q = member === symbol ? input.quote : (input.pulseQuotes[member] ?? null);
    const row = pulseRow(member, q, member === symbol ? m15 : null);
    return { ...row, provider: q ? PROVIDER_LABEL[q.provider] : null, age: stampAge(q?.time ?? null, now, phase) };
  });
  const { contract, alternates, ...rest } = candidate;
  const snapshot: DeskSnapshot = {
    symbol,
    at: now.toISOString(),
    phase,
    sessionDate,
    quote: input.quote
      ? { price: input.quote.price, time: input.quote.time, provider: PROVIDER_LABEL[input.quote.provider], bid: input.quote.bid, ask: input.quote.ask, age: stampAge(input.quote.time, now, phase) }
      : null,
    quoteError: input.quoteError,
    barsAge: stampAge(input.barsStamp, now, phase),
    read: {
      combinedScore: read.combinedScore,
      bias: read.bias,
      confidence: read.confidence,
      headline: read.headline,
      entry: read.entry,
      frames: (["15m", "1h", "1d"] as Timeframe[]).map((tf) => {
        const r = read.reads[tf];
        return { tf, label: r.label, score: r.score, bias: r.bias, pctB: r.bands?.pctB ?? null, volatility: r.volatility, bandwidthPct: r.bandwidthPercentile, maStack: r.maStack, candle: r.candle, stochK: r.stochK };
      }),
      components: read.reads["15m"].components.map((c) => ({ name: c.name, weight: c.weight, score: Math.round(c.score) })),
      disclaimer: read.disclaimer,
    },
    narrative: narrate(read),
    events: input.events,
    candidate: {
      ...rest,
      occ: contract?.occ ?? null,
      alternates: alternates.map((c) => ({ occ: c.occ, strike: c.strike, right: c.right, bid: c.bid, ask: c.ask })),
    },
    chain: { loaded: input.chain !== null, age: input.chain ? stampAge(input.chain.timestampIso, now, phase) : null, error: input.chainError },
    risk,
    wire: { retrievedAt: input.wire?.retrievedAt ?? null, items: wirePick, brokenFeeds: input.wire?.brokenFeeds ?? 0 },
    pulse,
    trades: tradeSummary(input.journal?.entries ?? null, input.journal ? input.journal.error : "Journal not read.", sessionDate),
    entryWindow: (() => {
      const w = entryWindow(now);
      return { state: w.state, session: w.session.date, opensAt: w.opensAt, closesAt: w.closesAt, secondsToOpen: w.secondsToOpen, secondsLeft: w.secondsLeft, dayLine: describeSessionDay(sessionDay(sessionDate)) };
    })(),
    chart,
    notes: [
      "Earnings dates are kept in the desk’s browser workspace, so this snapshot reads them as Unknown.",
      "Cboe’s chain is 15-minute delayed by Cboe; its stamp age is shown. Not a quote for an order.",
      "Every read here is interpretation of bars, not a signal. Orders stay on the Thinkorswim phone.",
    ],
  };
  return { snapshot, read };
}
