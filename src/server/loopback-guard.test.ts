import { describe, expect, it } from "vitest";
import { guardRequest, isLoopbackHost, isLoopbackOrigin } from "@/server/loopback-guard";

function req(method: string, headers: Record<string, string>) {
  return new Request("http://127.0.0.1:43123/api/journal", { method, headers });
}

describe("loopback guard", () => {
  it("knows loopback hosts and origins", () => {
    expect(isLoopbackHost("127.0.0.1:43123")).toBe(true);
    expect(isLoopbackHost("localhost:43123")).toBe(true);
    expect(isLoopbackHost("[::1]:43123")).toBe(true);
    expect(isLoopbackHost("evil.example:43123")).toBe(false);
    expect(isLoopbackHost(null)).toBe(false);
    expect(isLoopbackOrigin("http://127.0.0.1:43123")).toBe(true);
    expect(isLoopbackOrigin("https://evil.example")).toBe(false);
    expect(isLoopbackOrigin("not a url")).toBe(false);
  });

  it("accepts a same-origin JSON write from the desk page", () => {
    const r = req("POST", { host: "127.0.0.1:43123", origin: "http://127.0.0.1:43123", "content-type": "application/json", "sec-fetch-site": "same-origin" });
    expect(guardRequest(r, { write: true }).ok).toBe(true);
  });

  it("refuses cross-site, non-JSON, origin-less, and rebinding writes", () => {
    const json = { "content-type": "application/json" };
    expect(guardRequest(req("POST", { host: "127.0.0.1:43123", origin: "https://evil.example", ...json }), { write: true }).ok).toBe(false);
    expect(guardRequest(req("POST", { host: "127.0.0.1:43123", origin: "http://127.0.0.1:43123", "content-type": "text/plain" }), { write: true }).ok).toBe(false);
    expect(guardRequest(req("POST", { host: "127.0.0.1:43123", ...json }), { write: true }).ok).toBe(false);
    expect(guardRequest(req("POST", { host: "rebind.example:43123", origin: "http://127.0.0.1:43123", ...json }), { write: true }).ok).toBe(false);
    expect(guardRequest(req("POST", { host: "127.0.0.1:43123", origin: "http://127.0.0.1:43123", "sec-fetch-site": "cross-site", ...json }), { write: true }).ok).toBe(false);
  });

  it("lets the desk read but not a foreign origin", () => {
    expect(guardRequest(req("GET", { host: "127.0.0.1:43123" }), { write: false }).ok).toBe(true);
    expect(guardRequest(req("GET", { host: "127.0.0.1:43123", origin: "https://evil.example" }), { write: false }).ok).toBe(false);
  });
});
