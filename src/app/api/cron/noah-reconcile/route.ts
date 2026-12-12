import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runNoahReconciliation } from "@/lib/noah/reconcile";

export const dynamic = "force-dynamic";

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return NextResponse.json({ error: "Scheduled Noah reconciliation is not configured" }, { status: 503 });
  const authorization = req.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ ok: true, summary: await runNoahReconciliation(100) });
}

export const GET = handle;
export const POST = handle;
