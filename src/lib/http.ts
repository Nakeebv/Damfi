import { NextResponse } from "next/server";
import { CircleError } from "./circle/errors";
import { NoahError } from "./noah";

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Wrap a route handler with uniform JSON error handling. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      const request = args[0];
      if (request instanceof Request && !["GET", "HEAD", "OPTIONS"].includes(request.method)) assertSameOrigin(request);
      return await fn(...args);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: e.message, ...(e.code ? { code: e.code } : {}) }, { status: e.status });
      }
      if (e instanceof NoahError) {
        console.error("[noah]", e.status, e.correlationId ?? "no-correlation");
        if (e.status === 429) {
          return NextResponse.json({ error: "Too many requests. Try again shortly.", code: "rate_limited" }, { status: 429 });
        }
        if (e.status === 400 || e.status === 404 || e.status === 422) {
          return NextResponse.json(
            { error: "The fiat provider could not accept that request. No money has moved.", code: "provider_rejected" },
            { status: 422 },
          );
        }
        if (e.status === 401 || e.status === 403) {
          return NextResponse.json(
            { error: "Fiat services are unavailable on this account. Contact support if it continues.", code: "provider_unavailable" },
            { status: 503 },
          );
        }
        return NextResponse.json(
          { error: "The fiat provider is temporarily unavailable. No money has moved.", code: "provider_unavailable" },
          { status: 503 },
        );
      }
      if (e instanceof CircleError) {
        // Provider payloads are internal. Log the failure for operations, but
        // never return provider wording or status codes to the customer: they
        // can contain configuration and integration detail.
        console.error("[circle]", e.status, e.code);
        if (e.status === 429) {
          return NextResponse.json({ error: "Too many requests. Try again shortly.", code: "rate_limited" }, { status: 429 });
        }
        if (e.status === 404) {
          return NextResponse.json({ error: "Not found.", code: "not_found" }, { status: 404 });
        }
        if (e.status === 409) {
          return NextResponse.json(
            { error: "That request conflicts with the current state. Refresh and try again.", code: e.code },
            { status: 409 },
          );
        }
        if (e.status === 422) {
          return NextResponse.json(
            { error: "The provider could not accept that request. No money has moved.", code: e.code },
            { status: 422 },
          );
        }
        return NextResponse.json(
          { error: "We couldn't complete that request. No money has moved. Try again, or contact support if it continues.", code: e.code },
          { status: e.status === 503 ? 503 : 502 },
        );
      }
      console.error("[api]", e);
      return NextResponse.json({ error: "Something went wrong. Please try again.", code: "internal" }, { status: 500 });
    }
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function positive(value: unknown, label = "Amount") {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ApiError(400, `${label} must be greater than zero`);
  return n;
}

/**
 * CSRF defence for state-changing routes: a browser request must carry an
 * Origin that matches the Host serving the app. SameSite=Lax on the session
 * cookie is the first line; this is the second.
 */
export function assertSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return;
  try {
    if (new URL(origin).host !== host) {
      throw new ApiError(403, "This request came from another origin and was rejected.");
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(403, "Invalid request origin.");
  }
}
