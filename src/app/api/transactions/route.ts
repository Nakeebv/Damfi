import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";

export const GET = route(async (req: Request) => {
  const user = await requireUser();
  const limit = Math.min(Number(new URL(req.url).searchParams.get("limit") ?? 100) || 100, 200);
  const items = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.userId, user.id), sql`coalesce(${transactions.meta}->>'sandbox', 'false') <> 'true'`))
    .orderBy(desc(transactions.createdAt))
    .limit(limit);
  return NextResponse.json({ items });
});