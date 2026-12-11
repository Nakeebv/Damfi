import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, hashPassword } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { firstIssue, signupSchema } from "@/lib/validation";

export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const limit = await rateLimit(clientKey(req, "signup"), 5, 10 * 60_000);
  if (!limit.ok) {
    throw new ApiError(429, `Too many attempts. Try again in ${limit.retryAfter}s.`);
  }

  const parsed = signupSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));
  const { email, password, fullName, country } = parsed.data;

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existing.length) throw new ApiError(409, "An account with this email already exists");

  const base = fullName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "user";
  let tag = "";
  for (let i = 0; i < 8; i++) {
    const candidate = `${base}${crypto.randomInt(100, 9999)}`;
    const taken = await db.select({ id: users.id }).from(users).where(eq(users.tag, candidate)).limit(1);
    if (!taken.length) {
      tag = candidate;
      break;
    }
  }
  if (!tag) throw new ApiError(500, "Could not generate your DamFi tag. Try again.");

  /**
   * A new account intentionally starts at zero: every figure a customer sees
   * must come from a real ledger entry.
   */
  const [user] = await db
    .insert(users)
    .values({ email, fullName, country, tag, passwordHash: hashPassword(password) })
    .returning();

  await createSession(user.id);
  return NextResponse.json({ ok: true });
});