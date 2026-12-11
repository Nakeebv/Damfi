import crypto from "node:crypto";

/**
 * Deterministic UUID v5 identifiers for provider idempotency keys.
 *
 * Circle requires a UUID idempotency key on every mutation. A deterministic key
 * derived from the DamFi operation means a retry after a timeout is the same
 * request, not a second wallet or withdrawal.
 */
const NAMESPACE = "6f9619ff-8b86-d011-b42d-00c04fc964ff";

function uuidToBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ""), "hex");
}

export function uuidV5(name: string, namespace = NAMESPACE): string {
  const hash = crypto.createHash("sha1").update(uuidToBytes(namespace)).update(name).digest();
  const bytes = Buffer.from(hash.subarray(0, 16));
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // RFC 4122 variant
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
