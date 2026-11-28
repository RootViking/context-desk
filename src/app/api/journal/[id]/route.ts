import { readJson } from "@/server/read-json";
import { guardRequest } from "@/server/loopback-guard";
import { journalStore } from "@/server/journal-store";

export const dynamic = "force-dynamic";

const headers = { "cache-control": "no-store" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: Context) {
  const guard = guardRequest(request, { write: true });
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status, headers });
  const { id } = await context.params;
  if (!UUID.test(id)) return Response.json({ error: "Bad id." }, { status: 400, headers });
  const body = await readJson(request);
  if (!body.ok) return Response.json({ error: body.error }, { status: 400, headers });
  const result = await journalStore().update(id, body.value);
  if (!result.ok) return Response.json({ error: result.error, issues: result.issues ?? [] }, { status: result.status, headers });
  return Response.json(result.value, { headers });
}

export async function DELETE(request: Request, context: Context) {
  // DELETE has no body; require the JSON content type anyway so a plain cross-site form cannot send it.
  const guard = guardRequest(request, { write: true });
  if (!guard.ok) return Response.json({ error: guard.error }, { status: guard.status, headers });
  const { id } = await context.params;
  if (!UUID.test(id)) return Response.json({ error: "Bad id." }, { status: 400, headers });
  const result = await journalStore().remove(id);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status, headers });
  return Response.json(result.value, { headers });
}
