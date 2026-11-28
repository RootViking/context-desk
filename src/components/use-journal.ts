"use client";

import { useCallback, useEffect, useState } from "react";
import type { JournalEntry, JournalFile } from "@/domain/journal";

export type SaveResult = { ok: true; entry: JournalEntry } | { ok: false; error: string; issues: string[] };

async function send(url: string, method: "POST" | "PUT" | "DELETE", body?: unknown): Promise<Response> {
  return fetch(url, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
}

/** Reads and writes data/journal.json through the loopback /api/journal route. */
export function useJournal() {
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const response = await fetch("/api/journal", { cache: "no-store" });
      const json = (await response.json()) as JournalFile | { error: string };
      if (!response.ok || "error" in json) {
        setFailed("error" in json ? json.error : `Journal read failed (${response.status}).`);
        return;
      }
      setEntries(json.entries);
      setFailed(null);
    } catch {
      setFailed("The desk server did not answer. Is npm run dev running?");
    }
  }, []);

  useEffect(() => {
    void reload();
    // Re-read when the tab comes back, so a trade closed on another page clears the banner here too.
    const onFocus = () => void reload();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [reload]);

  const save = useCallback(
    async (payload: unknown, id: string | null): Promise<SaveResult> => {
      try {
        const response = await send(id ? `/api/journal/${id}` : "/api/journal", id ? "PUT" : "POST", payload);
        const json = (await response.json()) as JournalEntry | { error: string; issues?: string[] };
        if (!response.ok || "error" in json) {
          return { ok: false, error: "error" in json ? json.error : `Save failed (${response.status}).`, issues: "issues" in json ? (json.issues ?? []) : [] };
        }
        await reload();
        return { ok: true, entry: json };
      } catch {
        return { ok: false, error: "The desk server did not answer. Nothing was saved.", issues: [] };
      }
    },
    [reload],
  );

  const remove = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const response = await send(`/api/journal/${id}`, "DELETE");
        await reload();
        return response.ok;
      } catch {
        return false;
      }
    },
    [reload],
  );

  return { entries, failed, reload, save, remove };
}

const SETTINGS_KEY = "context-desk.journal-settings.v1";

/** The chase tolerance is Sadiel's own number, kept in this browser. */
export function useChaseTolerance(): [number, (value: number) => void] {
  const [value, setValue] = useState(5);
  useEffect(() => {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    const parsed = raw ? Number(JSON.parse(raw)?.chaseTolerancePct) : NaN;
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) setValue(parsed);
  }, []);
  const update = useCallback((next: number) => {
    if (!Number.isFinite(next) || next < 0 || next > 100) return;
    setValue(next);
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify({ chaseTolerancePct: next }));
  }, []);
  return [value, update];
}
