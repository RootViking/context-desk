/**
 * The desk has no login because it only listens on 127.0.0.1. Write routes still check
 * that the request is from this machine's own page, so a web page open in another tab
 * cannot post into the journal (CSRF) and a rebinding DNS name cannot reach it.
 */

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);

function hostName(hostHeader: string): string {
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith("[")) return trimmed.slice(0, trimmed.indexOf("]") + 1);
  return trimmed.split(":")[0];
}

export function isLoopbackHost(hostHeader: string | null): boolean {
  if (!hostHeader) return false;
  return LOOPBACK_HOSTS.has(hostName(hostHeader));
}

export function isLoopbackOrigin(origin: string | null): boolean {
  if (origin === null) return true; // same-origin GET/HEAD from the desk itself may omit Origin
  try {
    const url = new URL(origin);
    return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname === "::1" ? "[::1]" : url.hostname);
  } catch {
    return false;
  }
}

export type GuardResult = { ok: true } | { ok: false; status: number; error: string };

export function guardRequest(request: Request, opts: { write: boolean }): GuardResult {
  if (!isLoopbackHost(request.headers.get("host"))) return { ok: false, status: 403, error: "Loopback only." };
  const origin = request.headers.get("origin");
  if (opts.write) {
    if (origin === null || !isLoopbackOrigin(origin)) return { ok: false, status: 403, error: "Writes are accepted only from the desk page on this machine." };
    const type = request.headers.get("content-type") ?? "";
    if (!type.toLowerCase().startsWith("application/json")) return { ok: false, status: 415, error: "Send JSON." };
    const fetchSite = request.headers.get("sec-fetch-site");
    if (fetchSite !== null && fetchSite !== "same-origin") return { ok: false, status: 403, error: "Cross-site writes are refused." };
  } else if (!isLoopbackOrigin(origin)) {
    return { ok: false, status: 403, error: "Loopback only." };
  }
  return { ok: true };
}
