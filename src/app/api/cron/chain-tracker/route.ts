import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runChainTracking } from "@/lib/chains/tracker";
import { runProviderHealthChecks } from "@/lib/chains/health";
import { recoverStaleStatementGenerations } from "@/lib/documents/service";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Scheduled chain tracking is not configured" }, { status: 503 });
  const authorization = req.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const [summary, health, documents] = await Promise.all([runChainTracking(100), runProviderHealthChecks(), recoverStaleStatementGenerations(10)]);
  return NextResponse.json({ ok: true, summary, health: health.length, documents });
}

export const GET = handle;
export const POST = handle;
