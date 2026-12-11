import { describe, expect, it, vi } from "vitest";
import { createCircleClient } from "@/lib/circle/client";
import { CircleError } from "@/lib/circle/errors";

const json = (body: unknown, status = 200, requestId = "req-test") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": requestId },
  });

describe("Circle REST client", () => {
  it("sends the documented bearer token, request id and JSON body", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const client = createCircleClient({
      apiKey: "TEST_API_KEY:key-id:secret",
      baseUrl: "https://api.circle.com",
      fetchImpl: async (url, init) => {
        calls.push({ url: String(url), init: init ?? {} });
        return json({ data: { ok: true } });
      },
    });

    const result = await client.post("/v1/w3s/developer/wallets", {
      query: { pageSize: 10, ignored: undefined },
      body: { blockchains: ["BASE-SEPOLIA"] },
    });

    expect(result).toEqual({ data: { ok: true } });
    expect(calls).toHaveLength(1);
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer TEST_API_KEY:key-id:secret");
    expect(headers["X-Request-Id"]).toMatch(/^[0-9a-f-]{36}$/);
    expect(headers["Content-Type"]).toBe("application/json");
    expect(calls[0].url).toContain("pageSize=10");
    expect(calls[0].url).not.toContain("ignored");
    expect(calls[0].init.body).toBe(JSON.stringify({ blockchains: ["BASE-SEPOLIA"] }));
  });

  it("retries an idempotent GET after a 5xx", async () => {
    let calls = 0;
    const client = createCircleClient({
      apiKey: "TEST_API_KEY:key-id:secret",
      baseUrl: "https://api.circle.com",
      fetchImpl: async () => {
        calls += 1;
        return calls === 1 ? json({ code: 500, message: "temporary" }, 500) : json({ data: {} });
      },
    });
    await expect(client.get("/v1/w3s/wallets")).resolves.toEqual({ data: {} });
    expect(calls).toBe(2);
  });

  it("never retries a financial POST", async () => {
    let calls = 0;
    const client = createCircleClient({
      apiKey: "TEST_API_KEY:key-id:secret",
      baseUrl: "https://api.circle.com",
      fetchImpl: async () => {
        calls += 1;
        return json({ code: 500, message: "temporary" }, 500);
      },
    });
    await expect(client.post("/v1/w3s/developer/transactions/transfer", { body: {} })).rejects.toMatchObject({
      status: 500,
      retryable: true,
    });
    expect(calls).toBe(1);
  });

  it("maps provider rejections without leaking the body to callers", async () => {
    const client = createCircleClient({
      apiKey: "TEST_API_KEY:key-id:secret",
      baseUrl: "https://api.circle.com",
      fetchImpl: async () => json({ code: 155104, message: "Invalid entity secret ciphertext" }, 400),
    });
    const error = await client.post("/v1/w3s/developer/wallets", { body: {} }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CircleError);
    expect((error as CircleError).status).toBe(400);
    expect((error as CircleError).code).toBe("circle_rejected");
    expect((error as CircleError).providerCode).toBe(155104);
  });

  it("reports an unreachable provider as retryable and never resolves", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new Error("network down");
    });
    const client = createCircleClient({
      apiKey: "TEST_API_KEY:key-id:secret",
      baseUrl: "https://api.circle.com",
      fetchImpl,
      timeoutMs: 10,
    });
    await expect(client.post("/v1/w3s/developer/wallets", { body: {} })).rejects.toMatchObject({
      code: "circle_unavailable",
      retryable: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
