import { diffReads, type AnalysisEvent } from "@/domain/analysis";
import type { Timeframe } from "@/domain/bars";
import type { DirectionRead } from "@/domain/direction";
import { PULSE_SYMBOLS } from "@/domain/pulse";
import type { Quote } from "@/domain/quote";
import { buildSnapshot, type DeskSnapshot } from "@/domain/snapshot";
import { easternLocalToIso } from "@/domain/time";
import { loadBars } from "@/server/bars-client";
import { loadChain } from "@/server/chain-client";
import { loadFed } from "@/server/fed-client";
import { loadQuote } from "@/server/quote-client";
import { loadWire } from "@/server/wire-client";
import { JournalStore } from "@/server/journal-store";

const journalStore = new JournalStore();

/** Last read and the change log per symbol, kept in this server process only. */
const memory = new Map<string, { read: DirectionRead | null; events: AnalysisEvent[] }>();

export function clearSnapshotMemory(): void {
  memory.clear();
}

function cboeStampIso(text: string | null): string | null {
  if (!text) return null;
  const local = text.trim().replace(" ", "T").slice(0, 16);
  const result = easternLocalToIso(local);
  return result.ok ? result.iso : null;
}

export async function loadDeskSnapshot(
  fetchImpl: typeof fetch,
  symbol: string,
  options: { withChain: boolean; accountSize: number | null; now?: Date },
): Promise<DeskSnapshot> {
  const now = options.now ?? new Date();
  const tfs: Timeframe[] = ["15m", "1h", "1d"];
  const [bars, quote, pulse, wire, fed, chain, journal] = await Promise.all([
    Promise.all(tfs.map((tf) => loadBars(fetchImpl, symbol, tf))),
    loadQuote(fetchImpl, symbol),
    Promise.all(PULSE_SYMBOLS.filter((s) => s !== symbol).map((s) => loadQuote(fetchImpl, s))),
    loadWire(fetchImpl),
    loadFed(fetchImpl),
    options.withChain ? loadChain(fetchImpl, symbol) : Promise.resolve(null),
    journalStore.read(),
  ]);
  const candles = { "15m": [], "1h": [], "1d": [] } as Record<Timeframe, (typeof bars)[number]["candles"]>;
  bars.forEach((load, i) => {
    if (load.state === "ok") candles[tfs[i]] = load.candles;
  });
  const pulseQuotes: Record<string, Quote | null> = {};
  for (const load of pulse) pulseQuotes[load.symbol] = load.state === "ok" ? load.quote : null;
  const slot = memory.get(symbol) ?? { read: null, events: [] };
  const { snapshot, read } = buildSnapshot({
    symbol,
    now,
    candles,
    barsStamp: bars[0].meta?.regularMarketTime ?? null,
    quote: quote.state === "ok" ? quote.quote : null,
    quoteError: quote.state === "error" ? quote.error : null,
    pulseQuotes,
    chain:
      chain && chain.state === "ok"
        ? { underlying: chain.underlying, contracts: chain.contracts, retrievedAt: chain.retrievedAt, timestampIso: cboeStampIso(chain.timestamp) }
        : null,
    chainError: chain && chain.state === "error" ? chain.error : null,
    fomcMeetings: fed.calendar.data,
    fomcError: fed.calendar.error,
    wire: { retrievedAt: wire.retrievedAt, items: wire.items, brokenFeeds: wire.feeds.filter((f) => f.state === "error").length },
    events: slot.events,
    accountSize: options.accountSize,
    journal: journal.ok ? { entries: journal.value.entries, error: null } : { entries: null, error: journal.error },
  });
  if (read.reads["15m"].bars > 0) {
    const fresh = diffReads(slot.read, read, symbol, now.toISOString());
    const events = [...fresh.reverse(), ...slot.events].slice(0, 100);
    memory.set(symbol, { read, events });
    snapshot.events = events;
  }
  return snapshot;
}
