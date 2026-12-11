import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { assertSameOrigin, route } from "@/lib/http";

/** POST /api/auth/logout-all — revoke every session for the signed-in customer. */
export const POST = route(async (req: Request) => {
  assertSameOrigin(req);
  const user = await requireUser();
  await db.delete(sessions).where(eq(sessions.userId, user.id));
  (await cookies()).delete("damfi_session");
  return NextResponse.json({ ok: true });
});
