import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { emptyJournal, journalFileSchema, journalInputSchema, MAX_ENTRIES, type JournalEntry, type JournalFile } from "@/domain/journal";

/**
 * The journal lives in one JSON file inside the project: data/journal.json (the /data/ folder is gitignored).
 * Writes go to a temp file first and are renamed into place, one at a time.
 */

const MAX_BYTES = 5 * 1024 * 1024;

export type StoreResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string; issues?: string[] };

export function journalPath(root = process.cwd()): string {
  return path.join(root, "data", "journal.json");
}

export class JournalStore {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly file: string = journalPath()) {}

  async read(): Promise<StoreResult<JournalFile>> {
    let raw: string;
    try {
      raw = await readFile(this.file, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ok: true, value: emptyJournal() };
      return { ok: false, status: 500, error: "Could not read data/journal.json." };
    }
    if (raw.length > MAX_BYTES) return { ok: false, status: 500, error: "data/journal.json is larger than 5 MB. It was not changed." };
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ok: false, status: 500, error: "data/journal.json is not valid JSON. It was left as is; fix or move it." };
    }
    const checked = journalFileSchema.safeParse(parsed);
    if (!checked.success) return { ok: false, status: 500, error: "data/journal.json does not match the journal schema. It was left as is." };
    return { ok: true, value: checked.data };
  }

  private async write(journal: JournalFile): Promise<void> {
    await mkdir(path.dirname(this.file), { recursive: true });
    const temp = `${this.file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, `${JSON.stringify(journal, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    await rename(temp, this.file);
  }

  /** Run read-modify-write steps one after another so two quick saves cannot clobber each other. */
  private mutate<T>(step: (journal: JournalFile) => StoreResult<{ journal: JournalFile; value: T }>): Promise<StoreResult<T>> {
    const run = this.queue.then(async (): Promise<StoreResult<T>> => {
      const current = await this.read();
      if (!current.ok) return current;
      const next = step(current.value);
      if (!next.ok) return next;
      await this.write(next.value.journal);
      return { ok: true, value: next.value.value };
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  create(body: unknown, now = new Date()): Promise<StoreResult<JournalEntry>> {
    const input = journalInputSchema.safeParse(body);
    if (!input.success) return Promise.resolve(invalid(input.error));
    return this.mutate((journal) => {
      if (journal.entries.length >= MAX_ENTRIES) return { ok: false, status: 409, error: `The journal holds at most ${MAX_ENTRIES} entries.` };
      const at = now.toISOString();
      const entry: JournalEntry = { id: randomUUID(), createdAt: at, updatedAt: at, input: input.data };
      return { ok: true, value: { journal: { ...journal, entries: [...journal.entries, entry] }, value: entry } };
    });
  }

  update(id: string, body: unknown, now = new Date()): Promise<StoreResult<JournalEntry>> {
    const input = journalInputSchema.safeParse(body);
    if (!input.success) return Promise.resolve(invalid(input.error));
    return this.mutate((journal) => {
      const index = journal.entries.findIndex((entry) => entry.id === id);
      if (index < 0) return { ok: false, status: 404, error: "No journal entry with that id." };
      const entry: JournalEntry = { ...journal.entries[index], updatedAt: now.toISOString(), input: input.data };
      const entries = journal.entries.map((existing, i) => (i === index ? entry : existing));
      return { ok: true, value: { journal: { ...journal, entries }, value: entry } };
    });
  }

  remove(id: string): Promise<StoreResult<{ id: string }>> {
    return this.mutate((journal) => {
      if (!journal.entries.some((entry) => entry.id === id)) return { ok: false, status: 404, error: "No journal entry with that id." };
      return { ok: true, value: { journal: { ...journal, entries: journal.entries.filter((entry) => entry.id !== id) }, value: { id } } };
    });
  }
}

function invalid(error: import("zod").ZodError): StoreResult<never> {
  return {
    ok: false,
    status: 400,
    error: "The entry did not pass validation. Nothing was saved.",
    issues: error.issues.slice(0, 12).map((issue) => `${issue.path.join(".") || "entry"}: ${issue.message}`),
  };
}

let shared: JournalStore | null = null;

/** One store per server process, so writes are serialized across requests. */
export function journalStore(): JournalStore {
  shared ??= new JournalStore();
  return shared;
}
