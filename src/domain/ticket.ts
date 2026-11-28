import { spreadRead } from "@/domain/chain-parse";
import { addDays, nextTradingDay, sessionDay, type SessionDay } from "@/domain/market-calendar";
import { floorCent, limitSellTarget, PLAN10_RULES, PLAN10_SETTINGS, type LimitTarget } from "@/domain/plan-rules";
import { easternLocalToIso, sessionDateET } from "@/domain/time";

/**
 * Open-trade ticket math: size from Net Liq, the LIMIT sell, and the cut prices.
 * Every input is typed by the user; nothing is sent anywhere.
 */

export type TicketInput = {
  netLiq: number | null;
  /** Option price per share you expect to pay (the ask or your limit buy). */
  premium: number | null;
  bid: number | null;
  ask: number | null;
  /** Contracts you plan to buy; null means "use the max". */
  contracts: number | null;
  commission?: number;
  targetPct?: number;
  cutPcts?: readonly number[];
};

export type TicketMath = {
  budget: number | null;
  costPerContract: number | null;
  maxContracts: number | null;
  contracts: number | null;
  premiumTotal: number | null;
  limit: LimitTarget | null;
  cuts: { pct: number; price: number; lossDollars: number }[];
  spreadPct: number | null;
  spreadWide: boolean | null;
  warnings: string[];
};

export function ticketMath(input: TicketInput): TicketMath {
  const warnings: string[] = [];
  const cutPcts = [...(input.cutPcts ?? PLAN10_SETTINGS.cutPcts)].sort((a, b) => a - b);
  const budget = input.netLiq !== null && input.netLiq > 0 ? input.netLiq * (PLAN10_RULES.maxPremiumPctOfNetLiq / 100) : null;
  const costPerContract = input.premium !== null && input.premium > 0 ? input.premium * PLAN10_RULES.contractMultiplier : null;
  const maxContracts = budget !== null && costPerContract !== null ? Math.floor(budget / costPerContract + 1e-9) : null;
  if (maxContracts === 0) warnings.push("One contract costs more than 10% of Net Liq. The plan says skip it.");
  const contracts = input.contracts ?? (maxContracts !== null && maxContracts > 0 ? maxContracts : null);
  if (input.contracts !== null && maxContracts !== null && input.contracts > maxContracts) {
    warnings.push(`${input.contracts} contracts is more than the ${maxContracts} that 10% of Net Liq allows.`);
  }
  const premiumTotal = costPerContract !== null && contracts !== null ? costPerContract * contracts : null;
  const limit =
    input.premium !== null && input.premium > 0 && contracts !== null && contracts >= 1
      ? limitSellTarget({ debit: input.premium, contracts, commission: input.commission, targetPct: input.targetPct })
      : null;
  const cuts =
    input.premium !== null && input.premium > 0
      ? cutPcts.map((pct) => {
          const price = floorCent(input.premium! * (1 - pct / 100));
          return { pct, price, lossDollars: contracts !== null ? (input.premium! - price) * PLAN10_RULES.contractMultiplier * contracts : 0 };
        })
      : [];
  const spread = spreadRead(input.bid, input.ask);
  const spreadWide = spread.spreadPct === null ? null : spread.spreadPct >= PLAN10_RULES.maxSpreadPct;
  if (spreadWide) warnings.push(`Spread ${spread.spreadPct!.toFixed(1)}% is 10% or more. The notes say never buy it.`);
  if (input.netLiq === null) warnings.push("Net Liq is blank, so size is unknown.");
  return { budget, costPerContract, maxContracts, contracts, premiumTotal, limit, cuts, spreadPct: spread.spreadPct, spreadWide, warnings };
}

export type EntryWindowState = "before-open" | "open" | "after-window" | "no-session-today";

export type EntryWindow = {
  state: EntryWindowState;
  /** The session the countdown points at (today, or the next trading day). */
  session: SessionDay;
  opensAt: string;
  closesAt: string;
  /** Seconds until the window opens (before-open / no-session-today), else 0. */
  secondsToOpen: number;
  /** Seconds left in the window while open, else 0. */
  secondsLeft: number;
};

function windowFor(date: string): { opensAt: string; closesAt: string } {
  const endMinutes = 9 * 60 + 30 + PLAN10_RULES.entryWindowMinutes;
  const end = `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`;
  const open = easternLocalToIso(`${date}T09:30`);
  const close = easternLocalToIso(`${date}T${end}`);
  if (!open.ok || !close.ok) throw new Error(`No Eastern 09:30 on ${date}`);
  return { opensAt: open.iso, closesAt: close.iso };
}

/**
 * The 09:30–09:45 ET Plan 10% window ("primeros 15 minutos", Planes de Inversion.md),
 * skipping NYSE holidays and weekends from the calendar file.
 */
export function entryWindow(now: Date): EntryWindow {
  const today = sessionDateET(now);
  const day = sessionDay(today);
  const ms = now.getTime();
  if (day.kind === "regular" || day.kind === "early-close") {
    const { opensAt, closesAt } = windowFor(today);
    const open = Date.parse(opensAt);
    const close = Date.parse(closesAt);
    if (ms < open) return { state: "before-open", session: day, opensAt, closesAt, secondsToOpen: Math.ceil((open - ms) / 1000), secondsLeft: 0 };
    if (ms < close) return { state: "open", session: day, opensAt, closesAt, secondsToOpen: 0, secondsLeft: Math.ceil((close - ms) / 1000) };
  }
  const next = nextTradingDay(day.kind === "weekend" || day.kind === "holiday" ? today : addDays(today, 1));
  const { opensAt, closesAt } = windowFor(next.date);
  const state: EntryWindowState = day.kind === "weekend" || day.kind === "holiday" ? "no-session-today" : "after-window";
  return { state, session: next, opensAt, closesAt, secondsToOpen: Math.ceil((Date.parse(opensAt) - ms) / 1000), secondsLeft: 0 };
}

/** "2d 3h 04m", "12:34", or "0:09" for a countdown. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const days = Math.floor(s / 86_400);
  const hours = Math.floor((s % 86_400) / 3600);
  const minutes = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (days > 0) return `${days}d ${hours}h ${String(minutes).padStart(2, "0")}m`;
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}
