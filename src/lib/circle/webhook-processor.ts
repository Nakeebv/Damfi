import { eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWebhookEvents, withdrawalRequests } from "@/db/schema";
import { CircleError } from "./errors";
import { processInboundNotification } from "./deposits";
import { applyWithdrawalProviderState } from "./withdrawals";
import { getTransaction } from "./transactions";
import type { WebhookEnvelope } from "./webhooks";

/**
 * Webhook persistence and dispatch.
 *
 * Receipt, verification, persistence, processing, ledger posting and completion
 * are separate states. An event is only "processed" after the handler commits;
 * a failed event keeps its payload and error for an operator retry.
 */

export type WebhookOutcome = {
  duplicate: boolean;
  status: "processed" | "ignored" | "duplicate";
  detail?: string;
};

function safeError(error: unknown): string {
  if (error instanceof CircleError) return `${error.code}: ${error.message}`.slice(0, 500);
  if (error instanceof Error) return error.message.slice(0, 500);
  return "Unknown processing error";
}

export async function recordVerifiedEvent(envelope: WebhookEnvelope, keyId: string, raw: unknown): Promise<{ duplicate: boolean; previousStatus: string | null }> {
  const inserted = await db
    .insert(circleWebhookEvents)
    .values({
      notificationId: envelope.notificationId,
      subscriptionId: envelope.subscriptionId,
      notificationType: envelope.notificationType,
      notificationVersion: envelope.version,
      notificationTimestamp: new Date(envelope.timestamp),
      payload: raw as Record<string, unknown>,
      signatureKeyId: keyId,
      status: "verified",
      attempts: 0,
      verifiedAt: new Date(),
    })
    .onConflictDoNothing({ target: circleWebhookEvents.notificationId })
    .returning({ id: circleWebhookEvents.notificationId });

  if (inserted.length) return { duplicate: false, previousStatus: null };

  const [existing] = await db
    .select({ status: circleWebhookEvents.status })
    .from(circleWebhookEvents)
    .where(eq(circleWebhookEvents.notificationId, envelope.notificationId))
    .limit(1);
  return { duplicate: true, previousStatus: existing?.status ?? null };
}

async function dispatch(envelope: WebhookEnvelope): Promise<{ status: "processed" | "ignored"; detail?: string }> {
  if (envelope.notificationType === "transactions.inbound") {
    const result = await processInboundNotification(envelope.notification, envelope.notificationId);
    return { status: result.status === "ignored" ? "ignored" : "processed", detail: result.status };
  }

  if (envelope.notificationType === "transactions.outbound") {
    const transactionId = typeof envelope.notification.id === "string" ? envelope.notification.id : null;
    if (!transactionId) throw new CircleError("Outbound notification has no transaction id", { status: 422, code: "circle_webhook_invalid_payload" });

    const provider = await getTransaction(transactionId);
    if (provider.transactionType !== "OUTBOUND") {
      return { status: "ignored", detail: "Transaction is not outbound" };
    }

    const [withdrawal] = await db
      .select({ id: withdrawalRequests.id })
      .from(withdrawalRequests)
      .where(eq(withdrawalRequests.circleTransactionId, provider.id))
      .limit(1);

    if (!withdrawal) {
      // Provider evidence may arrive before the DamFi submission commit, or for
      // a transaction DamFi did not create. Record it for reconciliation only.
      const [wallet] = await db
        .select({ id: circleTransactions.walletId })
        .from(circleTransactions)
        .where(eq(circleTransactions.circleTransactionId, provider.id))
        .limit(1);
      if (wallet) {
        await db
          .update(circleTransactions)
          .set({ state: provider.state, txHash: provider.txHash ?? null, lastSyncedAt: new Date() })
          .where(eq(circleTransactions.circleTransactionId, provider.id));
      }
      return { status: "ignored", detail: "No matching DamFi withdrawal" };
    }

    await applyWithdrawalProviderState(withdrawal.id, provider);
    return { status: "processed" };
  }

  // Challenges, contracts, travel rule, etc. are not used by this integration.
  return { status: "ignored", detail: `Unhandled notification type ${envelope.notificationType}` };
}

/**
 * Process a verified event. Safe to call again: a processed/ignored event is a
 * no-op; a failed event is retried.
 */
export async function processEvent(envelope: WebhookEnvelope): Promise<WebhookOutcome> {
  const [row] = await db
    .select({ status: circleWebhookEvents.status, attempts: circleWebhookEvents.attempts })
    .from(circleWebhookEvents)
    .where(eq(circleWebhookEvents.notificationId, envelope.notificationId))
    .limit(1);

  if (!row) throw new CircleError("Webhook event was not persisted", { status: 500, code: "circle_webhook_not_persisted" });
  if (row.status === "processed" || row.status === "ignored") {
    return { duplicate: true, status: "duplicate", detail: row.status };
  }

  await db
    .update(circleWebhookEvents)
    .set({ status: "processing", attempts: row.attempts + 1, lastError: null })
    .where(eq(circleWebhookEvents.notificationId, envelope.notificationId));

  try {
    const result = await dispatch(envelope);
    await db
      .update(circleWebhookEvents)
      .set({ status: result.status, processedAt: new Date(), lastError: null })
      .where(eq(circleWebhookEvents.notificationId, envelope.notificationId));
    return { duplicate: false, status: result.status, detail: result.detail };
  } catch (error) {
    await db
      .update(circleWebhookEvents)
      .set({ status: "failed", lastError: safeError(error) })
      .where(eq(circleWebhookEvents.notificationId, envelope.notificationId));
    throw error;
  }
}

/** Admin retry for a stored failed/received event. */
export async function retryEvent(notificationId: string): Promise<WebhookOutcome> {
  const [row] = await db
    .select()
    .from(circleWebhookEvents)
    .where(eq(circleWebhookEvents.notificationId, notificationId))
    .limit(1);
  if (!row) throw new CircleError("Webhook event not found", { status: 404, code: "circle_webhook_not_found" });
  if (row.status === "processed" || row.status === "ignored") {
    return { duplicate: true, status: "duplicate", detail: row.status };
  }

  const payload = row.payload as Record<string, unknown>;
  const envelope: WebhookEnvelope = {
    subscriptionId: row.subscriptionId ?? "",
    notificationId: row.notificationId,
    notificationType: row.notificationType,
    notification: (payload.notification as Record<string, unknown>) ?? {},
    timestamp: row.notificationTimestamp?.toISOString() ?? new Date().toISOString(),
    version: 2,
  };
  if (!envelope.subscriptionId) {
    throw new CircleError("Stored webhook event is incomplete", { status: 500, code: "circle_webhook_incomplete" });
  }
  return processEvent(envelope);
}
