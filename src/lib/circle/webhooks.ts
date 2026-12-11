import crypto from "node:crypto";
import { isCircleWalletsConfigured } from "./config";
import { CircleError, CircleNotConfiguredError } from "./errors";
import { walletsClient } from "./runtime";
import { isUuid } from "./ids";

/**
 * Circle v2 webhook verification.
 *
 * Source: https://developers.circle.com/api-reference/verify-webhook-signatures
 *
 * - `X-Circle-Signature` is a base64 ECDSA-SHA256 signature over the RAW body.
 * - `X-Circle-Key-Id` identifies the public key, fetched from
 *   GET /v2/notifications/publicKey/{keyId} and cached.
 * - Verification must happen before parsing JSON or writing any row.
 */

type CachedKey = { key: crypto.KeyObject; expiresAt: number };
const keyCache = new Map<string, CachedKey>();
const KEY_TTL_MS = 24 * 60 * 60 * 1000;

export type WebhookEnvelope = {
  subscriptionId: string;
  notificationId: string;
  notificationType: string;
  notification: Record<string, unknown>;
  timestamp: string;
  version: number;
};

export function clearWebhookKeyCache() {
  keyCache.clear();
}

export async function getWebhookPublicKey(keyId: string): Promise<crypto.KeyObject> {
  if (!isUuid(keyId)) throw new CircleError("Webhook key id is not a UUID", { status: 400, code: "circle_webhook_key_invalid" });
  const cached = keyCache.get(keyId);
  if (cached && cached.expiresAt > Date.now()) return cached.key;

  const client = walletsClient();
  const response = await client.get<{ data?: { publicKey?: string; algorithm?: string } }>(
    `/v2/notifications/publicKey/${keyId}`,
  );
  const publicKey = response.data?.publicKey;
  if (!publicKey) throw new CircleError("Circle did not return a webhook public key", { status: 502, code: "circle_invalid_response" });

  let key: crypto.KeyObject;
  try {
    const der = Buffer.from(publicKey, "base64");
    key = crypto.createPublicKey({ key: der, format: "der", type: "spki" });
  } catch {
    // Some deployments return PEM; support it without weakening verification.
    try {
      key = crypto.createPublicKey({ key: publicKey, format: "pem" });
    } catch {
      throw new CircleError("Circle webhook public key could not be parsed", { status: 502, code: "circle_webhook_key_invalid" });
    }
  }
  keyCache.set(keyId, { key, expiresAt: Date.now() + KEY_TTL_MS });
  return key;
}

export async function verifyCircleWebhook(
  rawBody: string,
  signature: string | null,
  keyId: string | null,
): Promise<{ ok: true; keyId: string } | { ok: false; reason: string }> {
  if (!signature) return { ok: false, reason: "Missing X-Circle-Signature" };
  if (!keyId) return { ok: false, reason: "Missing X-Circle-Key-Id" };
  if (!isCircleWalletsConfigured()) {
    throw new CircleNotConfiguredError("Circle webhooks cannot be verified on this deployment");
  }

  let key: crypto.KeyObject;
  try {
    key = await getWebhookPublicKey(keyId);
  } catch (error) {
    if (error instanceof CircleError) throw error;
    return { ok: false, reason: "Public key unavailable" };
  }

  try {
    const verifier = crypto.createVerify("SHA256");
    verifier.update(rawBody);
    const valid = verifier.verify(key, signature, "base64");
    return valid ? { ok: true, keyId } : { ok: false, reason: "Signature mismatch" };
  } catch {
    return { ok: false, reason: "Signature could not be verified" };
  }
}

/** Validate the documented v2 envelope without trusting any customer field. */
export function parseWebhookEnvelope(rawBody: string): WebhookEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    throw new CircleError("Webhook body is not JSON", { status: 400, code: "circle_webhook_invalid_json" });
  }
  if (!parsed || typeof parsed !== "object") {
    throw new CircleError("Webhook body is not an object", { status: 400, code: "circle_webhook_invalid_json" });
  }
  const body = parsed as Record<string, unknown>;
  if (body.version !== 2) {
    throw new CircleError("Unsupported webhook notification version", { status: 400, code: "circle_webhook_version" });
  }
  if (!isUuid(body.notificationId)) {
    throw new CircleError("Webhook notification id is missing or invalid", { status: 400, code: "circle_webhook_invalid_id" });
  }
  if (typeof body.notificationType !== "string" || !body.notificationType) {
    throw new CircleError("Webhook notification type is missing", { status: 400, code: "circle_webhook_invalid_type" });
  }
  if (typeof body.subscriptionId !== "string" || !body.subscriptionId) {
    throw new CircleError("Webhook subscription id is missing", { status: 400, code: "circle_webhook_invalid_subscription" });
  }
  if (typeof body.timestamp !== "string" || Number.isNaN(Date.parse(body.timestamp))) {
    throw new CircleError("Webhook timestamp is missing or invalid", { status: 400, code: "circle_webhook_invalid_timestamp" });
  }
  if (!body.notification || typeof body.notification !== "object" || Array.isArray(body.notification)) {
    throw new CircleError("Webhook notification payload is missing", { status: 400, code: "circle_webhook_invalid_payload" });
  }

  return {
    subscriptionId: body.subscriptionId,
    notificationId: body.notificationId,
    notificationType: body.notificationType,
    notification: body.notification as Record<string, unknown>,
    timestamp: body.timestamp,
    version: body.version,
  };
}
