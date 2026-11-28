"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useAccountSize } from "@/components/candidate-panel";
import { Button } from "@/components/ui/button";
import type { useJournal } from "@/components/use-journal";
import { describeSessionDay } from "@/domain/market-calendar";
import { PLAN10_RULES, PLAN10_SETTINGS } from "@/domain/plan-rules";
import { entryWindow, formatCountdown, ticketMath, type EntryWindow } from "@/domain/ticket";
import { formatInstantEt, isoToEasternLocal, sessionDateET } from "@/domain/time";

type Journal = ReturnType<typeof useJournal>;

function parse(raw: string): number | null {
  const trimmed = raw.trim().replace(/[$,]/g, "");
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function money(value: number | null): string {
  return value === null ? "Unknown" : `$${value.toFixed(2)}`;
}

function useNow(intervalMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function Countdown({ window: w }: { window: EntryWindow }) {
  const label =
    w.state === "open"
      ? `Entry window open · ${formatCountdown(w.secondsLeft)} left (closes ${formatInstantEt(w.closesAt)})`
      : w.state === "before-open"
        ? `Entry window opens in ${formatCountdown(w.secondsToOpen)} (09:30 ET)`
        : w.state === "after-window"
          ? `Today's 09:30–09:45 window has passed. Next: ${w.session.date} in ${formatCountdown(w.secondsToOpen)}`
          : `No NYSE session today. Next window: ${w.session.date} 09:30 ET, in ${formatCountdown(w.secondsToOpen)}`;
  return (
    <div className={`countdown countdown-${w.state}`}>
      <p className="mono" aria-live="off">{label}</p>
      <p className="meta">
        {describeSessionDay(w.session)} · First {PLAN10_RULES.entryWindowMinutes} minutes per Planes de Inversion.md.
      </p>
    </div>
  );
}

function Input({ label, value, onChange, hint, inputMode = "decimal", type = "text", placeholder }: { label: string; value: string; onChange: (v: string) => void; hint?: string; inputMode?: "decimal" | "numeric" | "text"; type?: "text" | "time"; placeholder?: string }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">{label}</label>
      <input id={id} className="control mono" type={type} inputMode={inputMode} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint ? <p id={`${id}-hint`} className="hint">{hint}</p> : null}
    </div>
  );
}

/**
 * Open-trade ticket: Net Liq → max contracts at 10%, LIMIT sell (+10% + commission), cut prices,
 * and the 09:30–09:45 ET countdown. "Open trade" writes a journal entry; it does not place an order.
 */
export function TicketPanel({ journal, defaultTicker = "TSLA" }: { journal: Journal; defaultTicker?: string }) {
  const [netLiq, setNetLiq, netLiqRaw] = useAccountSize();
  const [premium, setPremium] = useState("");
  const [bid, setBid] = useState("");
  const [ask, setAsk] = useState("");
  const [contracts, setContracts] = useState("");
  const [ticker, setTicker] = useState(defaultTicker);
  const [right, setRight] = useState<"call" | "put">("call");
  const [contract, setContract] = useState("");
  const [fill, setFill] = useState("");
  const [fillTime, setFillTime] = useState("");
  const [newsDay, setNewsDay] = useState(false);
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const rightId = useId();
  const newsId = useId();

  const contractsTyped = contracts.trim() ? Number(contracts) : null;
  const math = useMemo(
    () =>
      ticketMath({
        netLiq,
        premium: parse(premium),
        bid: parse(bid),
        ask: parse(ask),
        contracts: contractsTyped !== null && Number.isInteger(contractsTyped) && contractsTyped > 0 ? contractsTyped : null,
      }),
    [netLiq, premium, bid, ask, contractsTyped],
  );
  const win = now ? entryWindow(now) : null;
  const openCount = (journal.entries ?? []).filter((entry) => entry.input.exitPrice === null).length;
  const todayCount = now ? (journal.entries ?? []).filter((entry) => entry.input.sessionDate === sessionDateET(now)).length : 0;

  async function openTrade(event: React.FormEvent) {
    event.preventDefault();
    const fillPrice = parse(fill) ?? parse(premium);
    const at = now ?? new Date();
    const payload = {
      sessionDate: sessionDateET(at),
      ticker,
      right,
      contract,
      contracts: math.contracts,
      plannedEntryPrice: parse(premium),
      plannedEntryTime: null,
      actualEntryPrice: fillPrice,
      actualEntryTime: fillTime.trim() || (isoToEasternLocal(at.toISOString()) ?? "").slice(11, 16),
      targetPct: PLAN10_RULES.targetPct,
      commission: PLAN10_RULES.commissionDollars,
      cutPcts: [...PLAN10_SETTINGS.cutPcts],
      exitPrice: null,
      exitDate: null,
      exitTime: null,
      exitReason: null,
      netLiqAtEntry: netLiq,
      bidAtEntry: parse(bid),
      askAtEntry: parse(ask),
      newsDay,
      chasedMarked: false,
      notes: "Opened from the ticket.",
    };
    setBusy(true);
    const result = await journal.save(payload, null);
    setBusy(false);
    if (result.ok) {
      setErrors([]);
      setStatus(`Logged ${result.entry.input.ticker} as an open trade in the journal. The banner stays up until you close it.`);
      setFill("");
      setFillTime("");
    } else {
      setStatus("");
      setErrors([result.error, ...result.issues]);
    }
  }

  return (
    <section className="panel ticket" aria-labelledby="ticket-title">
      <h2 id="ticket-title">Open-trade ticket</h2>
      <p className="meta">Plan 10% math from what you type. Not an order — place it yourself on Thinkorswim.</p>
      {win ? <Countdown window={win} /> : null}
      <div className="journal-grid">
        <Input label="Net Liq ($)" value={netLiqRaw} onChange={setNetLiq} hint="Typed by you. Shared with the desk's account size." />
        <Input label="Option premium (per share)" value={premium} onChange={setPremium} placeholder="0.50" hint="The ask or your limit buy." />
        <Input label="Bid" value={bid} onChange={setBid} />
        <Input label="Ask" value={ask} onChange={setAsk} />
        <Input label="Contracts (blank = max)" value={contracts} onChange={setContracts} inputMode="numeric" />
      </div>
      <dl className="ticket-out">
        <div>
          <dt>Max premium (10% of Net Liq)</dt>
          <dd className="mono">{money(math.budget)}</dd>
        </div>
        <div>
          <dt>Max contracts</dt>
          <dd className="mono">{math.maxContracts ?? "Unknown"}{math.costPerContract !== null ? <span className="meta"> at {money(math.costPerContract)} each</span> : null}</dd>
        </div>
        <div>
          <dt>Premium for {math.contracts ?? "?"} contract{math.contracts === 1 ? "" : "s"}</dt>
          <dd className="mono">{money(math.premiumTotal)}</dd>
        </div>
        <div>
          <dt>Spread</dt>
          <dd className={`mono ${math.spreadWide === null ? "unknown-word" : math.spreadWide ? "spread-wide" : "spread-ok"}`}>{math.spreadPct === null ? "Unknown" : `${math.spreadPct.toFixed(1)}% of mid`}</dd>
        </div>
        <div className="ticket-big">
          <dt>LIMIT sell</dt>
          <dd className="mono">{math.limit ? math.limit.limitPrice.toFixed(2) : "Unknown"}</dd>
          {math.limit ? <dd className="formula">{math.limit.expression}</dd> : null}
        </div>
        {math.cuts.map((cut) => (
          <div key={cut.pct} className="ticket-big">
            <dt>Cut −{cut.pct}% <span className="meta">(your setting)</span></dt>
            <dd className="mono">{cut.price.toFixed(2)}</dd>
            {math.contracts !== null ? <dd className="formula">≈ {money(cut.lossDollars)} on {math.contracts}</dd> : null}
          </div>
        ))}
      </dl>
      {math.warnings.length ? (
        <ul className="ticket-warnings" role="status">
          {math.warnings.map((line) => <li key={line}>{line}</li>)}
        </ul>
      ) : null}
      <form className="ticket-open" onSubmit={openTrade}>
        <h3>After the fill: log it</h3>
        {openCount > 0 || todayCount > 0 ? (
          <p className="ticket-warnings" role="status">
            {openCount > 0 ? `You already have ${openCount} open trade${openCount === 1 ? "" : "s"}. ` : ""}
            {todayCount > 0 ? `${todayCount} trade${todayCount === 1 ? "" : "s"} logged today; the plan is one.` : ""}
          </p>
        ) : null}
        <div className="journal-grid">
          <Input label="Ticker" value={ticker} onChange={setTicker} inputMode="text" />
          <div className="field">
            <label htmlFor={rightId} className="field-label">CALL / PUT</label>
            <select id={rightId} className="control" value={right} onChange={(e) => setRight(e.target.value as "call" | "put")}>
              <option value="call">CALL</option>
              <option value="put">PUT</option>
            </select>
          </div>
          <Input label="Contract" value={contract} onChange={setContract} inputMode="text" placeholder="TSLA 2026-12-04 410C" />
          <Input label="Fill price (blank = premium)" value={fill} onChange={setFill} />
          <Input label="Fill time ET (blank = now)" value={fillTime} onChange={setFillTime} type="time" />
        </div>
        <label className="check-inline" htmlFor={newsId}>
          <input id={newsId} type="checkbox" checked={newsDay} onChange={(e) => setNewsDay(e.target.checked)} /> News day (FED / earnings / headline)
        </label>
        {errors.length ? (
          <div className="errors" role="alert"><ul>{errors.map((line) => <li key={line}>{line}</li>)}</ul></div>
        ) : null}
        <p className="notice" role="status">{status}</p>
        <Button type="submit" disabled={busy}>{busy ? "Logging…" : "Open trade (log to journal)"}</Button>
      </form>
    </section>
  );
}
