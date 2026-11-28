import { PLAN10_RULES, PLAN10_SETTINGS } from "@/domain/plan-rules";
import type { ExitReason, JournalInput } from "@/domain/journal";

/** The journal form keeps every field as typed text; blanks stay unknown, never zero. */
export type JournalForm = {
  sessionDate: string;
  ticker: string;
  right: "call" | "put";
  contract: string;
  contracts: string;
  plannedEntryPrice: string;
  plannedEntryTime: string;
  actualEntryPrice: string;
  actualEntryTime: string;
  targetPct: string;
  commission: string;
  cutPcts: string;
  exitPrice: string;
  exitDate: string;
  exitTime: string;
  exitReason: ExitReason | "";
  netLiqAtEntry: string;
  bidAtEntry: string;
  askAtEntry: string;
  newsDay: boolean;
  chasedMarked: boolean;
  notes: string;
};

export function emptyJournalForm(sessionDate: string, ticker = "TSLA"): JournalForm {
  return {
    sessionDate,
    ticker,
    right: "call",
    contract: "",
    contracts: "1",
    plannedEntryPrice: "",
    plannedEntryTime: "",
    actualEntryPrice: "",
    actualEntryTime: "",
    targetPct: String(PLAN10_RULES.targetPct),
    commission: String(PLAN10_RULES.commissionDollars),
    cutPcts: PLAN10_SETTINGS.cutPcts.join(", "),
    exitPrice: "",
    exitDate: "",
    exitTime: "",
    exitReason: "",
    netLiqAtEntry: "",
    bidAtEntry: "",
    askAtEntry: "",
    newsDay: false,
    chasedMarked: false,
    notes: "",
  };
}

/** Blank → null; anything else → Number (NaN is left for the schema to reject with a message). */
function num(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

function text(raw: string): string | null {
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

/** Shape the form for the server schema. Validation happens there (and in the schema tests). */
export function formToPayload(form: JournalForm): Record<string, unknown> {
  return {
    sessionDate: form.sessionDate.trim(),
    ticker: form.ticker.trim(),
    right: form.right,
    contract: form.contract.trim(),
    contracts: num(form.contracts),
    plannedEntryPrice: num(form.plannedEntryPrice),
    plannedEntryTime: text(form.plannedEntryTime),
    actualEntryPrice: num(form.actualEntryPrice),
    actualEntryTime: text(form.actualEntryTime),
    targetPct: num(form.targetPct) ?? PLAN10_RULES.targetPct,
    commission: num(form.commission) ?? PLAN10_RULES.commissionDollars,
    cutPcts: form.cutPcts
      .split(/[,\s]+/)
      .filter(Boolean)
      .map((part) => num(part)),
    exitPrice: num(form.exitPrice),
    exitDate: text(form.exitDate),
    exitTime: text(form.exitTime),
    exitReason: form.exitReason === "" ? null : form.exitReason,
    netLiqAtEntry: num(form.netLiqAtEntry),
    bidAtEntry: num(form.bidAtEntry),
    askAtEntry: num(form.askAtEntry),
    newsDay: form.newsDay,
    chasedMarked: form.chasedMarked,
    notes: form.notes,
  };
}

function show(value: number | null): string {
  return value === null ? "" : String(value);
}

export function inputToForm(input: JournalInput): JournalForm {
  return {
    sessionDate: input.sessionDate,
    ticker: input.ticker,
    right: input.right,
    contract: input.contract,
    contracts: String(input.contracts),
    plannedEntryPrice: show(input.plannedEntryPrice),
    plannedEntryTime: input.plannedEntryTime ?? "",
    actualEntryPrice: String(input.actualEntryPrice),
    actualEntryTime: input.actualEntryTime,
    targetPct: String(input.targetPct),
    commission: String(input.commission),
    cutPcts: input.cutPcts.join(", "),
    exitPrice: show(input.exitPrice),
    exitDate: input.exitDate ?? "",
    exitTime: input.exitTime ?? "",
    exitReason: input.exitReason ?? "",
    netLiqAtEntry: show(input.netLiqAtEntry),
    bidAtEntry: show(input.bidAtEntry),
    askAtEntry: show(input.askAtEntry),
    newsDay: input.newsDay,
    chasedMarked: input.chasedMarked,
    notes: input.notes,
  };
}
