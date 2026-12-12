import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { runCircleReconciliation } from "@/lib/circle/reconciliation";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { runChainTracking } from "@/lib/chains/tracker";

export const dynamic = "force-dynamic";

/**
 * POST /api/cron/circle-reconcile
 * Authorization: Bearer $CRON_SECRET
 *
 * The scheduled reconciliation entry point. It never credits or debits a
 * customer directly; it applies authoritative provider state and records
 * exceptions. Vercel Cron (or an equivalent scheduler) must send the header.
 */
async function handle(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    return NextResponse.json({ error: "Scheduled reconciliation is not configured" }, { status: 503 });
  }
  const authorization = req.headers.get("authorization") ?? "";
  const provided = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!getCircleCapabilities().wallets.available) {
    return NextResponse.json({ ok: true, skipped: true, reason: "Circle Wallets are not enabled" });
  }

  const summary = await runCircleReconciliation("cron");
  const chain = await runChainTracking(100);
  return NextResponse.json({ ok: true, summary, chain });
}

export const GET = handle;
export const POST = handle;
