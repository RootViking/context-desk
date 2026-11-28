import { guardRequest } from "@/server/loopback-guard";
import { journalStore } from "@/server/journal-store";
import { readJson } from "@/server/read-json";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store" };

/** Local trade journal (data/journal.json). Loopback only; no broker connection. */
export async function GET(request: Request) {
  const guard = guardRequest(request, { write: false });
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status, headers });
  const result = await journalStore().read();
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
  return Response.json(result.value, { headers });
}

export async function POST(request: Request) {
  const guard = guardRequest(request, { write: true });
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status, headers });
  const body = await readJson(request);
  if (!body.ok) return Response.json({ error: body.error }, { status: 400, headers });
  const result = await journalStore().create(body.value);
  if (!result.ok) return Response.json({ error: result.error, issues: result.issues ?? [] }, { status: result.status, headers });
  return Response.json(result.value, { status: 201, headers });
}
