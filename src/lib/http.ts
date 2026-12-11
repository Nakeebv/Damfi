import { NextResponse } from "next/server";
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
      return await fn(...args);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json({ error: e.message, ...(e.code ? { code: e.code } : {}) }, { status: e.status });
      }
      if (e instanceof NoahError) {
        // Provider payloads are internal. Log the failure for operations, but
        // never return provider wording or status codes to the customer: they
        // can contain configuration and integration detail.
        console.error("[provider]", e.status, e.message);
        const providerAction =
          e.body && typeof e.body === "object" && "Action" in e.body
            ? String((e.body as { Action?: unknown }).Action ?? "")
            : "";
        if (providerAction.toLowerCase().includes("account balance")) {
          return NextResponse.json(
            {
              error: "This payout is not available yet because the provider account has no settlement balance. No money has moved.",
              code: "provider_balance_required",
            },
            { status: 409 },
          );
        }
        return NextResponse.json(
          {
            error: "We couldn't complete that request. No money has moved. Try again, or contact support if it continues.",
            code: "provider_error",
          },
          { status: 502 },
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
