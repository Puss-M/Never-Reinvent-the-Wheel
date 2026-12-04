import { describe, expect, it } from "vitest";
import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { HttpClient } from "../src/http/client.js";
import { NrtwError } from "../src/util/errors.js";

function response(status: number, body: string, headers: Record<string, string> = {}): Response {
  return new Response(body, { status, headers });
}

async function client(fetchImpl: typeof fetch, overrides: { cacheTtlMs?: number } = {}) {
  const cacheDir = await mkdtemp(path.join(os.tmpdir(), "nrtw-http-"));
  return new HttpClient({
    cacheDir,
    cacheTtlMs: overrides.cacheTtlMs ?? 60_000,
    userAgent: "nrtw-test",
    fetchImpl,
    sleep: async () => {},
    timeoutMs: 2_000,
  });
}

describe("HttpClient", () => {
  it("caches successful GET responses", async () => {
    let calls = 0;
    const http = await client((async () => {
      calls += 1;
      return response(200, JSON.stringify({ ok: true }));
    }) as typeof fetch);

    const first = await http.getJson<{ ok: boolean }>("https://example.test/cached");
    const second = await http.getJson<{ ok: boolean }>("https://example.test/cached");
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(calls).toBe(1);
  });

  it("retries transient failures", async () => {
    let calls = 0;
    const http = await client((async () => {
      calls += 1;
      return calls === 1 ? response(503, "unavailable") : response(200, "{}");
    }) as typeof fetch);

    const result = await http.get("https://example.test/retry");
    expect(result.status).toBe(200);
    expect(calls).toBe(2);
  });

  it("surfaces rate limits with a typed error", async () => {
    const http = await client((async () =>
      response(403, "rate limited", {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": "1767225600",
      })) as typeof fetch);

    await expect(http.get("https://api.github.test/search")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    await expect(http.get("https://api.github.test/search")).rejects.toBeInstanceOf(NrtwError);
  });

  it("accepts configured status codes such as 404", async () => {
    const http = await client((async () => response(404, "not found")) as typeof fetch);
    const result = await http.get("https://example.test/missing", { acceptStatuses: [404] });
    expect(result.status).toBe(404);
  });
});
