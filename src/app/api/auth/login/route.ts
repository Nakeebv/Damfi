import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, verifyPassword } from "@/lib/auth";
import { ApiError, assertSameOrigin, readJson, route } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { firstIssue, loginSchema } from "@/lib/validation";

export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const limit = await rateLimit(clientKey(req, "login"), 30, 5 * 60_000);
  if (!limit.ok) throw new ApiError(429, `Too many attempts. Try again in ${limit.retryAfter}s.`);

  const parsed = loginSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new ApiError(400, firstIssue(parsed.error));

  const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    throw new ApiError(401, "Incorrect email or password");
  }
  await createSession(user.id);
  return NextResponse.json({ ok: true });
});
