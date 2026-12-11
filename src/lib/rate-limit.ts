import { sql } from "drizzle-orm";
import { db } from "@/db";
import { ApiError } from "./http";

/**
 * PostgreSQL-backed fixed-window rate limiter. Unlike the previous in-process
 * map, this coordinates across application instances. It is intentionally
 * advisory for financial correctness (idempotency remains the real guard).
 */
export type RateLimitResult = { ok: boolean; remaining: number; retryAfter: number };

export async function rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
  const resetAt = new Date(Date.now() + windowMs);
  const result = await db.execute(sql`
    insert into rate_limit_buckets (key, count, reset_at, updated_at)
    values (${key}, 1, ${resetAt}, now())
    on conflict (key) do update set
      count = case when rate_limit_buckets.reset_at <= now() then 1 else rate_limit_buckets.count + 1 end,
      reset_at = case when rate_limit_buckets.reset_at <= now() then ${resetAt} else rate_limit_buckets.reset_at end,
      updated_at = now()
    returning count, reset_at
  `);
  const rows = (result as unknown as { rows: { count: number; reset_at: Date }[] }).rows;
  const row = rows?.[0];
  if (!row) return { ok: true, remaining: limit - 1, retryAfter: 0 };
  const count = Number(row.count);
  const retryAfter = Math.max(0, Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000));
  // Opportunistic pruning; the reset index keeps this bounded.
  if (Math.random() < 0.01) {
    void db.execute(sql`delete from rate_limit_buckets where reset_at < now() - interval '1 day'`).catch(() => {});
  }
  return { ok: count <= limit, remaining: Math.max(0, limit - count), retryAfter };
}

export async function enforceRateLimit(key: string, limit: number, windowMs: number) {
  const result = await rateLimit(key, limit, windowMs);
  if (!result.ok) {
    throw new ApiError(429, `Too many requests. Try again in ${result.retryAfter}s.`, "rate_limited");
  }
  return result;
}

export function clientKey(req: Request, scope: string) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

export function userKey(userId: string, scope: string) {
  return `${scope}:user:${userId}`;
}
