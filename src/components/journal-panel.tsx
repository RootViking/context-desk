"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useChaseTolerance, type SaveResult } from "@/components/use-journal";
import {
  EXIT_REASONS,
  EXIT_REASON_LABEL,
  entryFlags,
  entryPlan,
  journalStats,
  newestFirst,
  realizedPnl,
  type ExitReason,
  type JournalEntry,
} from "@/domain/journal";
import { emptyJournalForm, formToPayload, inputToForm, type JournalForm } from "@/domain/journal-form";

function money(value: number): string {
  const sign = value < 0 ? "−" : "";
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

function TextField({
  label,
  value,
  onChange,
  hint,
  type = "text",
  inputMode,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  type?: "text" | "date" | "time";
  inputMode?: "decimal" | "numeric" | "text";
  placeholder?: string;
  required?: boolean;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
        {required ? <span aria-hidden="true"> *</span> : null}
      </label>
      <input
        id={id}
        className="control mono"
        type={type}
        inputMode={inputMode}
        placeholder={placeholder}
        value={value}
        required={required}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? (
        <p id={`${id}-hint`} className="hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="check-inline">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /> {label}
    </label>
  );
}

export function JournalEntryForm({
  initial,
  editingId,
  onSave,
  onCancel,
}: {
  initial: JournalForm;
  editingId: string | null;
  onSave: (payload: unknown, id: string | null) => Promise<SaveResult>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<JournalForm>(initial);
  const [issues, setIssues] = useState<string[]>([]);
  const [status, setStatus] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof JournalForm>(key: K) => (value: JournalForm[K]) => setForm((current) => ({ ...current, [key]: value }));
  const reasonId = useId();
  const notesId = useId();
  const rightId = useId();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    const result = await onSave(formToPayload(form), editingId);
    setSaving(false);
    if (result.ok) {
      setIssues([]);
      setStatus(editingId ? "Entry updated in data/journal.json." : "Entry saved to data/journal.json.");
      if (!editingId) setForm(emptyJournalForm(form.sessionDate, form.ticker));
    } else {
      setIssues([result.error, ...result.issues]);
      setStatus("");
    }
  }

  return (
    <form className="panel journal-form" onSubmit={submit} aria-labelledby={`${rightId}-title`}>
      <h2 id={`${rightId}-title`}>{editingId ? "Edit journal entry" : "Log a trade"}</h2>
      <p className="meta">Typed by you after the fill. Nothing here talks to a broker. Blank means unknown.</p>
      <fieldset className="journal-grid">
        <legend className="sr-only">Contract</legend>
        <TextField label="Entry date (ET)" type="date" value={form.sessionDate} onChange={set("sessionDate")} required />
        <TextField label="Ticker" value={form.ticker} onChange={set("ticker")} required />
        <div className="field">
          <label htmlFor={rightId} className="field-label">CALL / PUT</label>
          <select id={rightId} className="control" value={form.right} onChange={(event) => set("right")(event.target.value as "call" | "put")}>
            <option value="call">CALL</option>
            <option value="put">PUT</option>
          </select>
        </div>
        <TextField label="Contract" value={form.contract} onChange={set("contract")} placeholder="TSLA 2026-12-04 350C" required />
        <TextField label="Contracts" inputMode="numeric" value={form.contracts} onChange={set("contracts")} required />
        <TextField label="Net Liq at entry ($)" inputMode="decimal" value={form.netLiqAtEntry} onChange={set("netLiqAtEntry")} hint="Typed by you from Thinkorswim." />
      </fieldset>
      <fieldset className="journal-grid">
        <legend className="field-label">Planned vs actual entry</legend>
        <TextField label="Planned entry price" inputMode="decimal" value={form.plannedEntryPrice} onChange={set("plannedEntryPrice")} />
        <TextField label="Planned entry time (ET)" type="time" value={form.plannedEntryTime} onChange={set("plannedEntryTime")} />
        <TextField label="Actual fill price" inputMode="decimal" value={form.actualEntryPrice} onChange={set("actualEntryPrice")} required />
        <TextField label="Actual fill time (ET)" type="time" value={form.actualEntryTime} onChange={set("actualEntryTime")} required />
        <TextField label="Bid at entry" inputMode="decimal" value={form.bidAtEntry} onChange={set("bidAtEntry")} />
        <TextField label="Ask at entry" inputMode="decimal" value={form.askAtEntry} onChange={set("askAtEntry")} />
      </fieldset>
      <fieldset className="journal-grid">
        <legend className="field-label">Plan</legend>
        <TextField label="Target %" inputMode="decimal" value={form.targetPct} onChange={set("targetPct")} hint="10 per Planes de Inversion.md." />
        <TextField label="Commission ($)" inputMode="decimal" value={form.commission} onChange={set("commission")} hint="~$2 per the course example." />
        <TextField label="Cut levels (%)" value={form.cutPcts} onChange={set("cutPcts")} hint="Your setting. The notes give no %." />
      </fieldset>
      <fieldset className="journal-grid">
        <legend className="field-label">Exit (leave blank while open)</legend>
        <TextField label="Exit price" inputMode="decimal" value={form.exitPrice} onChange={set("exitPrice")} />
        <TextField label="Exit date (if not entry day)" type="date" value={form.exitDate} onChange={set("exitDate")} />
        <TextField label="Exit time (ET)" type="time" value={form.exitTime} onChange={set("exitTime")} />
        <div className="field">
          <label htmlFor={reasonId} className="field-label">Exit reason</label>
          <select id={reasonId} className="control" value={form.exitReason} onChange={(event) => set("exitReason")(event.target.value as ExitReason | "")}>
            <option value="">—</option>
            {EXIT_REASONS.map((reason) => (
              <option key={reason} value={reason}>{EXIT_REASON_LABEL[reason]}</option>
            ))}
          </select>
        </div>
      </fieldset>
      <div className="journal-checks">
        <Check label="News day (FED / earnings / headline)" checked={form.newsDay} onChange={set("newsDay")} />
        <Check label="I chased an extended move" checked={form.chasedMarked} onChange={set("chasedMarked")} />
      </div>
      <div className="field">
        <label htmlFor={notesId} className="field-label">Notes — what happened, what to learn</label>
        <textarea id={notesId} className="control" maxLength={2000} value={form.notes} onChange={(event) => set("notes")(event.target.value)} />
      </div>
      {issues.length ? (
        <div className="errors" role="alert">
          <ul>{issues.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      ) : null}
      <p className="notice" role="status">{status}</p>
      <div className="journal-actions">
        <Button type="submit" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Save entry"}</Button>
        {editingId ? <Button type="button" variant="outline" onClick={onCancel}>Cancel edit</Button> : null}
      </div>
    </form>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="journal-stat">
      <dt>{label}</dt>
      <dd className="mono">{children}</dd>
    </div>
  );
}

export function JournalList({
  entries,
  onEdit,
  onDelete,
}: {
  entries: JournalEntry[];
  onEdit: (entry: JournalEntry) => void;
  onDelete: (entry: JournalEntry) => void;
}) {
  const [chaseTolerance, setChaseTolerance] = useChaseTolerance();
  const settings = useMemo(() => ({ chaseTolerancePct: chaseTolerance }), [chaseTolerance]);
  const stats = useMemo(() => journalStats(entries, settings), [entries, settings]);
  const rows = useMemo(() => newestFirst(entries), [entries]);
  const toleranceId = useId();

  return (
    <section className="panel journal-list" aria-labelledby="journal-list-title">
      <h2 id="journal-list-title">Journal</h2>
      <p className="meta">History only — what was logged, not a forecast. P/L is after the commission recorded on each entry.</p>
      <dl className="journal-stats">
        <Stat label="Trades">{stats.trades}</Stat>
        <Stat label="Open">{stats.open}</Stat>
        <Stat label="Closed (W / L)">{`${stats.closed} (${stats.wins} / ${stats.losses})`}</Stat>
        <Stat label="Trades with a rule break">{stats.tradesWithFlags}</Stat>
        <Stat label="Rule-break flags">{stats.totalFlags}</Stat>
        <Stat label="Realized P/L">{money(stats.realizedPnl)}</Stat>
      </dl>
      <div className="field journal-setting">
        <label htmlFor={toleranceId} className="field-label">Chase tolerance (% above planned entry)</label>
        <input
          id={toleranceId}
          className="control mono"
          inputMode="decimal"
          value={String(chaseTolerance)}
          onChange={(event) => setChaseTolerance(Number(event.target.value))}
          aria-describedby={`${toleranceId}-hint`}
        />
        <p id={`${toleranceId}-hint`} className="hint">Your setting, not from the notes. A fill this far above your planned entry is flagged as a chase.</p>
      </div>
      {rows.length === 0 ? (
        <p className="meta">No trades logged yet.</p>
      ) : (
        <div className="journal-table-wrap">
          <table className="journal-table">
            <caption className="sr-only">Logged trades, newest first, with rule-break flags</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Contract</th>
                <th scope="col">Entry plan → fill</th>
                <th scope="col">LIMIT / cuts</th>
                <th scope="col">Exit</th>
                <th scope="col">P/L</th>
                <th scope="col">Flags</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => {
                const input = entry.input;
                const plan = entryPlan(input);
                const flags = entryFlags(entry, entries, settings);
                const pnl = realizedPnl(input);
                return (
                  <tr key={entry.id}>
                    <td className="mono nowrap">{input.sessionDate}</td>
                    <td>
                      <span className="mono">{input.ticker} {input.right.toUpperCase()}</span>
                      <br />
                      <span className="meta">{input.contract} × {input.contracts}</span>
                    </td>
                    <td className="mono">
                      {input.plannedEntryPrice === null ? "—" : input.plannedEntryPrice.toFixed(2)}
                      {input.plannedEntryTime ? ` @${input.plannedEntryTime}` : ""} → {input.actualEntryPrice.toFixed(2)} @{input.actualEntryTime}
                    </td>
                    <td className="mono" title={plan.limitExpression}>
                      {plan.limitPrice.toFixed(2)} / {plan.cuts.map((cut) => cut.price.toFixed(2)).join(" · ")}
                    </td>
                    <td className="mono">
                      {input.exitPrice === null ? <span className="status-open">Open</span> : `${input.exitPrice.toFixed(2)} @${input.exitTime}`}
                      {input.exitReason ? <><br /><span className="meta">{EXIT_REASON_LABEL[input.exitReason]}</span></> : null}
                    </td>
                    <td className={`mono nowrap ${pnl === null ? "" : pnl >= 0 ? "pnl-up" : "pnl-down"}`}>{pnl === null ? "—" : money(pnl)}</td>
                    <td>
                      {flags.length === 0 ? (
                        <span className="meta">None</span>
                      ) : (
                        <ul className="flag-list">
                          {flags.map((flag) => (
                            <li key={flag.id} className="flag-chip" title={`${flag.detail} Source: ${flag.source}`}>
                              {flag.label}
                              <span className="sr-only">. {flag.detail}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td>
                      <div className="journal-row-actions">
                        <Button type="button" size="sm" variant="outline" onClick={() => onEdit(entry)} aria-label={`Edit ${input.ticker} ${input.sessionDate}`}>Edit</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => onDelete(entry)} aria-label={`Delete ${input.ticker} ${input.sessionDate}`}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export { inputToForm };
