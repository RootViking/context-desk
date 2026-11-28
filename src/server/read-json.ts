const MAX_BODY = 16_384;

/** Read a small JSON body. Oversize or malformed bodies are refused, never guessed at. */
export async function readJson(request: Request, maxBytes = MAX_BODY): Promise<{ ok: true; value: unknown } | { ok: false; error: string }> {
  const text = await request.text();
  if (text.length > maxBytes) return { ok: false, error: "Request body is too large." };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, error: "Request body is not JSON." };
  }
}
