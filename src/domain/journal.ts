import { z } from "zod";
import { spreadRead } from "@/domain/chain-parse";
import { floorCent, limitSellTarget, PLAN10_RULES, PLAN10_SETTINGS } from "@/domain/plan-rules";
import { isSessionDate } from "@/domain/time";

/**
 * Trade journal: what was planned versus what happened, with rule-break flags.
 * History only. Nothing here forecasts a trade or talks to a broker.
 * Rule numbers come from `plan-rules.ts` (each cites its Option Millionaire note);
 * numbers the notes do not give are `JournalSettings`, labeled as Sadiel's own.
 */

export const JOURNAL_SCHEMA = "context-desk.journal.v1";
export const MAX_ENTRIES = 5000;

const price = z.number().finite().positive().max(100_000);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, 24-hour Eastern time.");
const sessionDate = z.string().refine(isSessionDate, "Use a real YYYY-MM-DD date.");

export const EXIT_REASONS = ["target", "cut", "time", "news", "rule-break", "expired", "other"] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];
export const EXIT_REASON_LABEL: Record<ExitReason, string> = {
  target: "LIMIT target filled",
  cut: "Planned cut",
  time: "Time / end of window",
  news: "News",
  "rule-break": "Broke a rule (explain in notes)",
  expired: "Expired",
  other: "Other (see notes)",
};

/** What the user types. Validated on the server before anything is written. */
export const journalInputSchema = z
  .object({
    sessionDate,
    ticker: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z.]{0,5}$/, "Ticker is 1–6 letters."),
    right: z.enum(["call", "put"]),
    contract: z.string().trim().min(1, "Describe the contract, e.g. TSLA 2026-12-04 350C.").max(60),
    contracts: z.number().int().min(1).max(10_000),
    plannedEntryPrice: price.nullable(),
    plannedEntryTime: clock.nullable(),
    actualEntryPrice: price,
    actualEntryTime: clock,
    targetPct: z.number().finite().min(0).max(1000).default(PLAN10_RULES.targetPct),
    commission: z.number().finite().min(0).max(1000).default(PLAN10_RULES.commissionDollars),
    cutPcts: z.array(z.number().finite().gt(0).lt(100)).min(1).max(3).default([...PLAN10_SETTINGS.cutPcts]),
    exitPrice: z.number().finite().min(0).max(100_000).nullable(),
    exitDate: sessionDate.nullable(),
    exitTime: clock.nullable(),
    exitReason: z.enum(EXIT_REASONS).nullable(),
    netLiqAtEntry: z.number().finite().positive().max(1e9).nullable(),
    bidAtEntry: z.number().finite().min(0).max(100_000).nullable(),
    askAtEntry: z.number().finite().positive().max(100_000).nullable(),
    newsDay: z.boolean(),
    chasedMarked: z.boolean(),
    notes: z.string().max(2000).default(""),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.bidAtEntry !== null && value.askAtEntry !== null && value.askAtEntry < value.bidAtEntry) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["askAtEntry"], message: "Ask is below bid." });
    }
    if (value.exitPrice !== null && value.exitTime === null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["exitTime"], message: "Add the exit time with the exit price." });
    }
    if (value.exitPrice === null && (value.exitTime !== null || value.exitReason !== null)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["exitPrice"], message: "Add the exit price, or clear the exit time and reason." });
    }
    if (value.exitDate !== null && value.exitDate < value.sessionDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["exitDate"], message: "Exit date is before the entry date." });
    }
  });

export type JournalInput = z.output<typeof journalInputSchema>;

export const journalEntrySchema = z
  .object({
    id: z.string().uuid(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    input: journalInputSchema,
  })
  .strict();

export type JournalEntry = z.output<typeof journalEntrySchema>;

export const journalFileSchema = z
  .object({
    schema: z.literal(JOURNAL_SCHEMA),
    entries: z.array(journalEntrySchema).max(MAX_ENTRIES),
  })
  .strict();

export type JournalFile = z.output<typeof journalFileSchema>;

export function emptyJournal(): JournalFile {
  return { schema: JOURNAL_SCHEMA, entries: [] };
}

/** Numbers the notes do not give. Shown in the UI as "your setting". */
export type JournalSettings = {
  /** Entry this many percent above the planned entry counts as a chase. Not from the notes. */
  chaseTolerancePct: number;
};

export const DEFAULT_JOURNAL_SETTINGS: JournalSettings = { chaseTolerancePct: 5 };

export type FlagId = "held-past-stop" | "chased" | "late-entry" | "second-trade" | "news-day" | "wide-spread" | "oversized";

export type Flag = { id: FlagId; label: string; detail: string; source: string };

export type EntryPlan = {
  limitPrice: number;
  limitExpression: string;
  /** Contract price at each planned cut, rounded down to the cent. */
  cuts: { pct: number; price: number }[];
  premium: number;
  spreadPct: number | null;
};

export function entryPlan(input: JournalInput): EntryPlan {
  const target = limitSellTarget({
    debit: input.actualEntryPrice,
    contracts: input.contracts,
    targetPct: input.targetPct,
    commission: input.commission,
  });
  const cuts = [...input.cutPcts].sort((a, b) => a - b).map((pct) => ({ pct, price: floorCent(input.actualEntryPrice * (1 - pct / 100)) }));
  const spread = spreadRead(input.bidAtEntry, input.askAtEntry);
  return {
    limitPrice: target.limitPrice,
    limitExpression: target.expression,
    cuts,
    premium: input.actualEntryPrice * PLAN10_RULES.contractMultiplier * input.contracts,
    spreadPct: spread.spreadPct,
  };
}

const NOTE_PLANES = "Planes de Inversion.md";
const NOTE_SETTING = "Your setting (not in the notes)";

function entryWindowEnd(): string {
  const minutes = 9 * 60 + 30 + PLAN10_RULES.entryWindowMinutes;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Sort key: entry date, then entry time, then when it was logged. */
function chronological(a: JournalEntry, b: JournalEntry): number {
  return (
    a.input.sessionDate.localeCompare(b.input.sessionDate) ||
    a.input.actualEntryTime.localeCompare(b.input.actualEntryTime) ||
    a.createdAt.localeCompare(b.createdAt)
  );
}

/** Rule-break flags for one entry, judged against the whole journal (for the one-trade-a-day rule). */
export function entryFlags(entry: JournalEntry, all: JournalEntry[], settings: JournalSettings = DEFAULT_JOURNAL_SETTINGS): Flag[] {
  const input = entry.input;
  const plan = entryPlan(input);
  const flags: Flag[] = [];
  const deepest = plan.cuts[plan.cuts.length - 1];
  if (input.exitPrice !== null && input.exitPrice < deepest.price) {
    flags.push({
      id: "held-past-stop",
      label: "Held past the stop",
      detail: `Exit ${input.exitPrice.toFixed(2)} is below the −${deepest.pct}% cut at ${deepest.price.toFixed(2)}.`,
      source: `Cut levels: ${NOTE_SETTING}. "No permitas que tus trades se vayan a cero" (${NOTE_PLANES}).`,
    });
  }
  const chaseLine = input.plannedEntryPrice === null ? null : input.plannedEntryPrice * (1 + settings.chaseTolerancePct / 100);
  if (input.chasedMarked || (chaseLine !== null && input.actualEntryPrice > chaseLine + 1e-9)) {
    flags.push({
      id: "chased",
      label: "Chased the move",
      detail: input.chasedMarked
        ? "You marked this entry as chasing an extended move."
        : `Filled ${input.actualEntryPrice.toFixed(2)} vs planned ${input.plannedEntryPrice!.toFixed(2)}, more than ${settings.chaseTolerancePct}% above plan.`,
      source: `Chase tolerance: ${NOTE_SETTING}.`,
    });
  }
  const windowEnd = entryWindowEnd();
  if (input.actualEntryTime > windowEnd) {
    flags.push({
      id: "late-entry",
      label: "After the first 15 minutes",
      detail: `Entered ${input.actualEntryTime} ET, after ${windowEnd} ET.`,
      source: `"en los primeros 15 minutos del mercado" (${NOTE_PLANES}).`,
    });
  }
  const sameDay = all.filter((other) => other.input.sessionDate === input.sessionDate).sort(chronological);
  const position = sameDay.findIndex((other) => other.id === entry.id);
  if (position > 0) {
    flags.push({
      id: "second-trade",
      label: `Trade #${position + 1} today`,
      detail: `${sameDay.length} trades on ${input.sessionDate}; the plan allows ${PLAN10_RULES.tradesPerDay}.`,
      source: `"Una operación diaria" (${NOTE_PLANES}).`,
    });
  }
  if (input.newsDay) {
    flags.push({
      id: "news-day",
      label: "News day",
      detail: "Marked as a FED / earnings / news day.",
      source: `"Noticia mata strategia" (Checklist Antes de Invertir.md).`,
    });
  }
  if (plan.spreadPct !== null && plan.spreadPct >= PLAN10_RULES.maxSpreadPct) {
    flags.push({
      id: "wide-spread",
      label: "Spread 10%+",
      detail: `Bid/ask spread ${plan.spreadPct.toFixed(1)}% of the midpoint.`,
      source: `"NUNCA DEBO COMPRAR UN CONTRATO CUANDO HAY UNA DIFERENCIA DEL BID AND ASK PRICE DE 10%" (Options.md).`,
    });
  }
  if (input.netLiqAtEntry !== null) {
    const cap = input.netLiqAtEntry * (PLAN10_RULES.maxPremiumPctOfNetLiq / 100);
    if (plan.premium > cap + 1e-9) {
      flags.push({
        id: "oversized",
        label: "Premium over 10% of Net Liq",
        detail: `Premium $${plan.premium.toFixed(2)} vs 10% of $${input.netLiqAtEntry.toFixed(2)} = $${cap.toFixed(2)}.`,
        source: `"Respetar siempre el 10% de la cuenta" (Reglas que Respeto y Sigo.md).`,
      });
    }
  }
  return flags;
}

/** Realized P/L in dollars after the commission recorded on the entry, or null while open. */
export function realizedPnl(input: JournalInput): number | null {
  if (input.exitPrice === null) return null;
  const gross = (input.exitPrice - input.actualEntryPrice) * PLAN10_RULES.contractMultiplier * input.contracts;
  return gross - input.commission;
}

export type JournalStats = {
  trades: number;
  open: number;
  closed: number;
  wins: number;
  losses: number;
  tradesWithFlags: number;
  totalFlags: number;
  flagCounts: Partial<Record<FlagId, number>>;
  realizedPnl: number;
  netLiqMissing: number;
};

/** Counts over what was logged. History only, no forecasts. */
export function journalStats(entries: JournalEntry[], settings: JournalSettings = DEFAULT_JOURNAL_SETTINGS): JournalStats {
  const stats: JournalStats = { trades: entries.length, open: 0, closed: 0, wins: 0, losses: 0, tradesWithFlags: 0, totalFlags: 0, flagCounts: {}, realizedPnl: 0, netLiqMissing: 0 };
  for (const entry of entries) {
    const pnl = realizedPnl(entry.input);
    if (pnl === null) stats.open += 1;
    else {
      stats.closed += 1;
      stats.realizedPnl += pnl;
      if (pnl > 0) stats.wins += 1;
      else if (pnl < 0) stats.losses += 1;
    }
    if (entry.input.netLiqAtEntry === null) stats.netLiqMissing += 1;
    const flags = entryFlags(entry, entries, settings);
    if (flags.length) stats.tradesWithFlags += 1;
    stats.totalFlags += flags.length;
    for (const flag of flags) stats.flagCounts[flag.id] = (stats.flagCounts[flag.id] ?? 0) + 1;
  }
  return stats;
}

/** Newest first for the list view. */
export function newestFirst(entries: JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => chronological(b, a));
}

export function isOpen(entry: JournalEntry): boolean {
  return entry.input.exitPrice === null;
}

/** Turn zod issues into short lines for the form. */
export function issueLines(error: z.ZodError): string[] {
  return error.issues.slice(0, 12).map((issue) => `${issue.path.join(".") || "entry"}: ${issue.message}`);
}
