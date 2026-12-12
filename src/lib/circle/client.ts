import { randomUUID } from "node:crypto";
import { CircleError } from "./errors";

/**
 * Minimal, documented Circle REST client.
 *
 * Authentication is `Authorization: Bearer PREFIX:ID:SECRET`, as specified in
 * Circle's API key guide. The client never logs headers, bodies or key
 * material. Only idempotent GET requests are retried; a financial write is
 * submitted at most once and an uncertain write stays uncertain.
 *
 * The fetch implementation is injectable so tests can exercise the exact
 * request/response contract without a network or a Circle account.
 */

export type CircleFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export type CircleClientOptions = {
  apiKey: string;
  baseUrl: string;
  fetchImpl?: CircleFetch;
  timeoutMs?: number;
  /** Total attempts for idempotent GETs. Financial writes never retry. */
  retryAttempts?: number;
  product?: "wallets" | "mint";
};

export type CircleRequestOptions = {
  query?: Record<string, string | number | boolean | undefined | null>;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createCircleClient(options: CircleClientOptions) {
  const { apiKey, baseUrl, product = "wallets" } = options;
  const fetchImpl: CircleFetch = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;
  const getAttempts = Math.max(1, Math.min(options.retryAttempts ?? 3, 5));

  async function request<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    opts: CircleRequestOptions = {},
    includeHeaders = false,
  ): Promise<T | { data: T; headers: Headers }> {
    if (!path.startsWith("/")) throw new CircleError("Circle path must be absolute", { code: "circle_invalid_path" });

    const url = new URL(path, baseUrl);
    for (const [key, value] of Object.entries(opts.query ?? {})) {
      if (value === undefined || value === null || value === "") continue;
      url.searchParams.set(key, String(value));
    }

    const requestId = randomUUID();
    const bodyText = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${apiKey}`,
      "X-Request-Id": requestId,
    };
    if (bodyText !== undefined) headers["Content-Type"] = "application/json";

    const attempts = method === "GET" ? getAttempts : 1;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const started = Date.now();
      try {
        const response = await fetchImpl(url, {
          method,
          headers,
          body: bodyText,
          cache: "no-store",
          signal: AbortSignal.timeout(opts.timeoutMs ?? timeoutMs),
        });
        const latencyMs = Date.now() - started;
        const text = await response.text();
        let json: unknown = null;
        if (text) {
          try {
            json = JSON.parse(text);
          } catch {
            json = null;
          }
        }
        const responseRequestId = response.headers.get("x-request-id") ?? requestId;

        if (!response.ok) {
          const payload = (json ?? {}) as { code?: number; message?: string };
          const retryable = response.status === 429 || response.status >= 500;
          console.error(
            JSON.stringify({
              level: "error",
              provider: "circle",
              product,
              requestId: responseRequestId,
              method,
              path,
              status: response.status,
              latencyMs,
              retryable,
            }),
          );
          if (retryable && attempt < attempts) {
            await sleep(Math.min(2_000, 200 * 2 ** attempt) + Math.floor(Math.random() * 100));
            continue;
          }
          throw new CircleError(payload.message || "Circle request failed", {
            status: response.status,
            code: retryable ? "circle_unavailable" : "circle_rejected",
            retryable,
            requestId: responseRequestId,
            providerCode: payload.code,
            body: json,
          });
        }

        return includeHeaders ? { data: json as T, headers: response.headers } : (json as T);
      } catch (error) {
        if (error instanceof CircleError) throw error;
        console.error(
          JSON.stringify({
            level: "error",
            provider: "circle",
            product,
            requestId,
            method,
            path,
            status: 0,
            latencyMs: Date.now() - started,
            retryable: true,
            cause: error instanceof Error ? error.name : "request failed",
          }),
        );
        if (attempt < attempts) {
          await sleep(Math.min(2_000, 200 * 2 ** attempt) + Math.floor(Math.random() * 100));
          continue;
        }
        throw new CircleError("Circle request timed out or was unreachable", {
          status: 503,
          code: "circle_unavailable",
          retryable: true,
          requestId,
        });
      }
    }

    throw new CircleError("Circle request failed", {
      status: 503,
      code: "circle_unavailable",
      retryable: true,
      requestId,
    });
  }

  return {
    request,
    get: <T>(path: string, opts?: Omit<CircleRequestOptions, "body">) => request<T>("GET", path, opts) as Promise<T>,
    getWithMeta: <T>(path: string, opts?: Omit<CircleRequestOptions, "body">) =>
      request<T>("GET", path, opts, true) as Promise<{ data: T; headers: Headers }>,
    post: <T>(path: string, opts?: CircleRequestOptions) => request<T>("POST", path, opts) as Promise<T>,
    put: <T>(path: string, opts?: CircleRequestOptions) => request<T>("PUT", path, opts) as Promise<T>,
    delete: <T>(path: string, opts?: CircleRequestOptions) => request<T>("DELETE", path, opts) as Promise<T>,
  };
}

export type CircleClient = ReturnType<typeof createCircleClient>;
