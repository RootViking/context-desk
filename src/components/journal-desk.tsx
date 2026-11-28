"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { InTradeBanner } from "@/components/in-trade-banner";
import { TicketPanel } from "@/components/ticket-panel";
import { JournalEntryForm, JournalList, inputToForm } from "@/components/journal-panel";
import { useJournal } from "@/components/use-journal";
import type { JournalEntry } from "@/domain/journal";
import { emptyJournalForm, type JournalForm as Form } from "@/domain/journal-form";
import { sessionDateET } from "@/domain/time";

/** The /journal screen: log trades and review rule breaks. Analysis only, no broker. */
export function JournalDesk() {
  const journal = useJournal();
  const [editing, setEditing] = useState<{ id: string | null; form: Form; key: number } | null>(null);

  useEffect(() => {
    setEditing({ id: null, form: emptyJournalForm(sessionDateET(new Date())), key: 0 });
  }, []);

  function edit(entry: JournalEntry) {
    setEditing({ id: entry.id, form: inputToForm(entry.input), key: Date.now() });
    document.getElementById("journal-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function remove(entry: JournalEntry) {
    if (!window.confirm(`Delete the ${entry.input.ticker} entry from ${entry.input.sessionDate}? This cannot be undone.`)) return;
    await journal.remove(entry.id);
    if (editing?.id === entry.id) setEditing({ id: null, form: emptyJournalForm(sessionDateET(new Date())), key: Date.now() });
  }

  return (
    <>
      <header className="mast">
        <div className="mast-inner">
          <div className="mast-top">
            <div>
              <p className="eyebrow">Unpublished local draft</p>
              <h1>Ticket and journal</h1>
              <p className="now-line">Plan 10% · logged by you · stored in data/journal.json on this computer</p>
            </div>
            <nav aria-label="Desk pages" className="desk-nav">
              <Link href="/">Desk</Link>
              <Link href="/journal" aria-current="page">Journal</Link>
            </nav>
          </div>
        </div>
      </header>
      <InTradeBanner journal={journal} />
      <main className="journal-page">
        {journal.failed ? <p className="errors" role="alert">{journal.failed}</p> : null}
        <div className="journal-left">
        <TicketPanel journal={journal} />
        <div id="journal-form">
          {editing ? (
            <JournalEntryForm
              key={editing.key}
              initial={editing.form}
              editingId={editing.id}
              onSave={journal.save}
              onCancel={() => setEditing({ id: null, form: emptyJournalForm(sessionDateET(new Date())), key: Date.now() })}
            />
          ) : null}
        </div>
        </div>
        {journal.entries ? <JournalList entries={journal.entries} onEdit={edit} onDelete={remove} /> : <p className="meta" role="status">Reading the journal…</p>}
        <p className="meta journal-foot">Not an order ticket. No broker connection. Flags compare what you logged with your Plan 10% notes; they are a review aid, not a verdict on any future trade.</p>
      </main>
    </>
  );
}
