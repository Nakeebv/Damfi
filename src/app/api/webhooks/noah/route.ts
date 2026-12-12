import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { verifyNoahSignature } from "@/lib/noah/webhook";
import { processNoahEvent, type NoahEvent } from "@/lib/noah/webhook-processor";
import { clientKey, enforceRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Noah webhook receiver.
 *
 * Verification, durable receipt, financial processing and processing status
 * are separate. A failed processing attempt keeps the signed event for a
 * controlled admin retry; it is never silently credited.
 */
export async function POST(req: Request) {
  await enforceRateLimit(clientKey(req, "webhook"), 1000, 60_000);
  const raw = await req.text();
  const signature = req.headers.get("webhook-signature") ?? req.headers.get("x-webhook-signature");
  if (!verifyNoahSignature(raw, signature)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let evt: NoahEvent;
  try {
    evt = JSON.parse(raw) as NoahEvent;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (!evt?.EventType || !evt.Data) return NextResponse.json({ error: "Invalid event" }, { status: 400 });
  const d = evt.Data;
  const eventId = `${evt.EventType}:${d.ID ?? d.CustomerID}:${evt.EventVersion ?? ""}:${d.Status ?? ""}`;

  const [existing] = await db.select().from(webhookEvents).where(eq(webhookEvents.id, eventId)).limit(1);
  if (existing?.status === "processed") return NextResponse.json({ ok: true, duplicate: true, status: "processed" });
  if (existing?.status === "failed") return NextResponse.json({ error: "Event previously failed; admin retry required" }, { status: 500 });

  if (!existing) {
    await db.insert(webhookEvents).values({
      id: eventId,
      type: evt.EventType,
      payload: evt,
      status: "received",
      attempts: 1,
    }).onConflictDoNothing();
  } else {
    await db.update(webhookEvents).set({ attempts: existing.attempts + 1 }).where(eq(webhookEvents.id, eventId));
  }

  try {
    await processNoahEvent(evt, eventId);
    await db.update(webhookEvents).set({ status: "processed", processedAt: new Date(), lastError: null }).where(eq(webhookEvents.id, eventId));
    return NextResponse.json({ ok: true, duplicate: false, status: "processed" });
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "Processing failed";
    await db.update(webhookEvents).set({ status: "failed", lastError: detail }).where(eq(webhookEvents.id, eventId));
    console.error(JSON.stringify({ level: "error", provider: "noah", event: "webhook_processing_failed", eventId }));
    return NextResponse.json({ error: "Event could not be processed" }, { status: 500 });
  }
}
