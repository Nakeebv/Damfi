import { NextResponse } from "next/server";
import { isCircleWalletsConfigured } from "@/lib/circle/config";
import { parseWebhookEnvelope, verifyCircleWebhook } from "@/lib/circle/webhooks";
import { processEvent, recordVerifiedEvent } from "@/lib/circle/webhook-processor";
import { clientKey, enforceRateLimit } from "@/lib/rate-limit";
import { CircleError } from "@/lib/circle/errors";

export const dynamic = "force-dynamic";

/**
 * Circle v2 webhook receiver.
 *
 * Order is deliberate: rate limit, signature verification over the raw body,
 * envelope validation, persistence, then processing. Nothing is parsed or
 * written before the signature is verified. A processing failure returns a
 * non-2xx so Circle retries, and leaves the stored event in `failed` for an
 * operator retry.
 */
export async function POST(req: Request) {
  await enforceRateLimit(clientKey(req, "circle-webhook"), 1200, 60_000);

  if (!isCircleWalletsConfigured()) {
    return NextResponse.json({ error: "Webhook endpoint is not configured" }, { status: 503 });
  }

  const raw = await req.text();
  let verified: Awaited<ReturnType<typeof verifyCircleWebhook>>;
  try {
    verified = await verifyCircleWebhook(
      raw,
      req.headers.get("x-circle-signature"),
      req.headers.get("x-circle-key-id"),
    );
  } catch {
    // The public key could not be fetched. Return a retryable status rather
    // than treating the event as valid or permanently rejecting it.
    return NextResponse.json({ error: "Webhook verification is temporarily unavailable" }, { status: 503 });
  }
  if (!verified.ok) {
    console.warn(JSON.stringify({ level: "warn", provider: "circle", event: "webhook_rejected", reason: verified.reason }));
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let envelope;
  try {
    envelope = parseWebhookEnvelope(raw);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof CircleError ? error.message : "Invalid payload" },
      { status: 400 },
    );
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { duplicate, previousStatus } = await recordVerifiedEvent(envelope, verified.keyId, payload);
  if (duplicate && (previousStatus === "processed" || previousStatus === "ignored")) {
    return NextResponse.json({ ok: true, duplicate: true, status: previousStatus });
  }

  try {
    const outcome = await processEvent(envelope);
    return NextResponse.json({ ok: true, duplicate: outcome.duplicate, status: outcome.status });
  } catch {
    console.error(JSON.stringify({ level: "error", provider: "circle", event: "webhook_processing_failed", notificationId: envelope.notificationId }));
    return NextResponse.json({ error: "Event could not be processed" }, { status: 500 });
  }
}

/** Circle validates the endpoint with HEAD when the subscription is created. */
export async function HEAD() {
  return new Response(null, { status: isCircleWalletsConfigured() ? 200 : 503 });
}
