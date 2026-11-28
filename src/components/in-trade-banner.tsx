"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useJournal } from "@/components/use-journal";
import { EXIT_REASONS, EXIT_REASON_LABEL, entryPlan, isOpen, type ExitReason, type JournalEntry } from "@/domain/journal";
import { isoToEasternLocal, sessionDateET } from "@/domain/time";

type Journal = ReturnType<typeof useJournal>;

function nowClockEt(): string {
  return (isoToEasternLocal(new Date().toISOString()) ?? "").slice(11, 16);
}

function CloseForm({ entry, journal }: { entry: JournalEntry; journal: Journal }) {
  const [price, setPrice] = useState("");
  const [time, setTime] = useState(nowClockEt);
  const [reason, setReason] = useState<ExitReason>("target");
  const [error, setError] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const id = useId();

  async function close(event: React.FormEvent) {
    event.preventDefault();
    const exitPrice = Number(price.trim());
    if (!price.trim() || !Number.isFinite(exitPrice) || exitPrice < 0) {
      setError("Type the exit fill price from Thinkorswim.");
      return;
    }
    const today = sessionDateET(new Date());
    setBusy(true);
    const result = await journal.save(
      { ...entry.input, exitPrice, exitTime: time, exitReason: reason, exitDate: today === entry.input.sessionDate ? null : today },
      entry.id,
    );
    setBusy(false);
    if (!result.ok) setError([result.error, ...result.issues].join(" "));
  }

  return (
    <form className="close-form" onSubmit={close} aria-label={`Close ${entry.input.ticker} trade`}>
      <label htmlFor={`${id}-price`}>Exit fill</label>
      <input id={`${id}-price`} className="control mono" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0.00" />
      <label htmlFor={`${id}-time`}>at (ET)</label>
      <input id={`${id}-time`} className="control mono" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <label htmlFor={`${id}-reason`} className="sr-only">Exit reason</label>
      <select id={`${id}-reason`} className="control" value={reason} onChange={(e) => setReason(e.target.value as ExitReason)}>
        {EXIT_REASONS.map((r) => (
          <option key={r} value={r}>{EXIT_REASON_LABEL[r]}</option>
        ))}
      </select>
      <Button type="submit" size="sm" disabled={busy}>{busy ? "Saving…" : "Close trade"}</Button>
      {error ? <p className="close-error" role="alert">{error}</p> : null}
    </form>
  );
}

/**
 * Persistent "you are in a trade" strip. Shows every journal entry without an exit, with the
 * LIMIT sell and cut prices to honor by eye. Closing fills the exit on the journal entry.
 * Nothing is sent to a broker.
 */
export function InTradeBanner({ journal, showJournalLink = false }: { journal: Journal; showJournalLink?: boolean }) {
  const open = (journal.entries ?? []).filter(isOpen);
  if (open.length === 0) return null;
  return (
    <section className="in-trade" aria-label="Open trade">
      <div className="band">
        <p className="in-trade-title">
          <strong>In a trade</strong>
          {open.length > 1 ? ` · ${open.length} open — the plan is one trade a day` : " · a second name today is off-plan"}
          {showJournalLink ? <> · <Link href="/journal">Journal</Link></> : null}
        </p>
        {open.map((entry) => {
          const plan = entryPlan(entry.input);
          return (
            <div key={entry.id} className="in-trade-row">
              <p className="mono in-trade-facts">
                {entry.input.ticker} {entry.input.right.toUpperCase()} · {entry.input.contract} × {entry.input.contracts} · filled {entry.input.actualEntryPrice.toFixed(2)} @{entry.input.actualEntryTime} ET {entry.input.sessionDate}
                {" · "}
                <span title={plan.limitExpression}>LIMIT sell {plan.limitPrice.toFixed(2)}</span>
                {" · "}
                cuts {plan.cuts.map((cut) => `−${cut.pct}% ${cut.price.toFixed(2)}`).join(" / ")}
              </p>
              <CloseForm entry={entry} journal={journal} />
            </div>
          );
        })}
        <p className="in-trade-note">Cut levels are your setting. Prices are what you typed, not a live quote. Place and change orders on Thinkorswim.</p>
      </div>
    </section>
  );
}

/** For pages that do not already hold the journal (the main desk). */
export function StandaloneInTradeBanner() {
  const journal = useJournal();
  return <InTradeBanner journal={journal} showJournalLink />;
}
