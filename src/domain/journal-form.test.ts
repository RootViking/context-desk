import { describe, expect, it } from "vitest";
import { journalInputSchema } from "@/domain/journal";
import { emptyJournalForm, formToPayload, inputToForm } from "@/domain/journal-form";

describe("journal form", () => {
  it("keeps blanks as null and round-trips through the schema", () => {
    const form = { ...emptyJournalForm("2026-11-30"), contract: "TSLA 2026-12-04 350C", actualEntryPrice: "0.50", actualEntryTime: "09:36" };
    const payload = formToPayload(form);
    expect(payload.plannedEntryPrice).toBeNull();
    expect(payload.netLiqAtEntry).toBeNull();
    expect(payload.cutPcts).toEqual([10, 15]);
    const parsed = journalInputSchema.parse(payload);
    expect(inputToForm(parsed).actualEntryPrice).toBe("0.5");
    expect(formToPayload(inputToForm(parsed))).toEqual({ ...payload, ticker: "TSLA" });
  });

  it("turns non-numbers into values the schema rejects instead of zero", () => {
    const form = { ...emptyJournalForm("2026-11-30"), contract: "x", actualEntryPrice: "abc", actualEntryTime: "09:36" };
    const result = journalInputSchema.safeParse(formToPayload(form));
    expect(result.success).toBe(false);
  });
});
