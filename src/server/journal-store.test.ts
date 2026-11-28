import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { JournalStore } from "@/server/journal-store";

const body = {
  sessionDate: "2026-11-30",
  ticker: "TSLA",
  right: "call",
  contract: "TSLA 2026-12-04 350C",
  contracts: 1,
  plannedEntryPrice: null,
  plannedEntryTime: null,
  actualEntryPrice: 0.5,
  actualEntryTime: "09:36",
  exitPrice: null,
  exitDate: null,
  exitTime: null,
  exitReason: null,
  netLiqAtEntry: 1000,
  bidAtEntry: null,
  askAtEntry: null,
  newsDay: false,
  chasedMarked: false,
};

async function store() {
  const dir = await mkdtemp(path.join(tmpdir(), "journal-"));
  const file = path.join(dir, "data", "journal.json");
  return { file, store: new JournalStore(file) };
}

describe("journal store", () => {
  it("starts empty when the file does not exist", async () => {
    const { store: s } = await store();
    const read = await s.read();
    expect(read.ok && read.value.entries).toEqual([]);
  });

  it("creates, updates, and removes entries in the file", async () => {
    const { file, store: s } = await store();
    const created = await s.create(body);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const updated = await s.update(created.value.id, { ...body, exitPrice: 0.57, exitTime: "09:50", exitReason: "target" });
    expect(updated.ok && updated.value.input.exitPrice).toBe(0.57);
    const onDisk = JSON.parse(await readFile(file, "utf8"));
    expect(onDisk.schema).toBe("context-desk.journal.v1");
    expect(onDisk.entries).toHaveLength(1);
    expect((await s.remove(created.value.id)).ok).toBe(true);
    expect((await s.remove(created.value.id)).ok).toBe(false);
  });

  it("refuses invalid input and saves nothing", async () => {
    const { file, store: s } = await store();
    const bad = await s.create({ ...body, actualEntryPrice: -1 });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.status).toBe(400);
      expect(bad.issues?.join(" ")).toMatch(/actualEntryPrice/);
    }
    await expect(readFile(file, "utf8")).rejects.toThrow();
  });

  it("serializes concurrent writes", async () => {
    const { store: s } = await store();
    await Promise.all(Array.from({ length: 8 }, () => s.create(body)));
    const read = await s.read();
    expect(read.ok && read.value.entries).toHaveLength(8);
  });

  it("leaves a corrupt file untouched", async () => {
    const { file, store: s } = await store();
    await s.create(body);
    await writeFile(file, "{not json", "utf8");
    const result = await s.create(body);
    expect(result.ok).toBe(false);
    expect(await readFile(file, "utf8")).toBe("{not json");
  });
});
