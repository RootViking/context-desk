import type { Metadata } from "next";
import { JournalDesk } from "@/components/journal-desk";

export const metadata: Metadata = { title: "Trade journal · Context desk" };

export default function JournalPage() {
  return <JournalDesk />;
}
