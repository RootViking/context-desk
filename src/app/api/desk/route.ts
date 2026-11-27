import { isWatchSymbol } from "@/domain/watchlist";
import { loadDeskSnapshot } from "@/server/desk-snapshot";

export const dynamic = "force-dynamic";

/**
 * Compact live snapshot for a thin client: /api/desk?symbol=SPY&chain=1&account=5000.
 * The dev server binds to 127.0.0.1, so this answers only on this machine.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const symbol = params.get("symbol")?.toUpperCase() ?? "";
  if (!isWatchSymbol(symbol)) return Response.json({ error: "Unknown symbol." }, { status: 400, headers: { "cache-control": "no-store" } });
  const accountRaw = Number(params.get("account") ?? "");
  const snapshot = await loadDeskSnapshot(fetch, symbol, {
    withChain: params.get("chain") === "1",
    accountSize: Number.isFinite(accountRaw) && accountRaw > 0 ? accountRaw : null,
  });
  return Response.json(snapshot, { headers: { "cache-control": "no-store" } });
}
