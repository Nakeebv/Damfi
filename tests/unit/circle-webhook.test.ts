import crypto from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { resetCircleConfigForTests } from "@/lib/circle/config";
import { setCircleFetchForTesting } from "@/lib/circle/runtime";
import {
  clearWebhookKeyCache,
  parseWebhookEnvelope,
  verifyCircleWebhook,
} from "@/lib/circle/webhooks";

const keyId = "879dc113-5ca4-4ff7-a6b7-54652083fcf8";
const originalEnv = { ...process.env };
let privateKey: crypto.KeyObject;
let publicKeyBase64: string;
let fetchCalls = 0;

beforeAll(() => {
  process.env.CIRCLE_ENV = "sandbox";
  process.env.CIRCLE_API_KEY = "TEST_API_KEY:key-id:secret";
  process.env.CIRCLE_ENTITY_SECRET = "a".repeat(64);
  process.env.CIRCLE_WALLETS_ENABLED = "true";
  resetCircleConfigForTests();

  const pair = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  privateKey = pair.privateKey;
  publicKeyBase64 = pair.publicKey.export({ type: "spki", format: "der" }).toString("base64");

  setCircleFetchForTesting(async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ data: { id: keyId, algorithm: "ECDSA_SHA_256", publicKey: publicKeyBase64 } }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
});

beforeEach(() => {
  clearWebhookKeyCache();
  fetchCalls = 0;
});

afterAll(() => {
  process.env = originalEnv;
  resetCircleConfigForTests();
  setCircleFetchForTesting(null);
});

function envelope(overrides: Record<string, unknown> = {}) {
  return {
    subscriptionId: "9d4f2e4a-0d24-4e57-9d2a-2f6f6b6a1111",
    notificationId: "1f29b7a0-2a57-4a2d-9d6e-2f6f6b6a2222",
    notificationType: "transactions.inbound",
    notification: {
      id: "c4d1da72-111e-4d52-bdbf-2e74a2d803d5",
      state: "COMPLETE",
      walletId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      amounts: ["1.5"],
      blockchain: "BASE-SEPOLIA",
      tokenId: "bdf128b4-827b-5267-8f9e-243694989b5f",
      transactionType: "INBOUND",
    },
    timestamp: "2026-12-11T01:00:00.000Z",
    version: 2,
    ...overrides,
  };
}

describe("Circle webhook verification", () => {
  it("accepts a valid ECDSA-SHA256 signature over the raw body", async () => {
    const raw = JSON.stringify(envelope());
    const signature = crypto.sign("sha256", Buffer.from(raw), privateKey).toString("base64");
    await expect(verifyCircleWebhook(raw, signature, keyId)).resolves.toEqual({ ok: true, keyId });
  });

  it("rejects a tampered body, wrong key and missing headers", async () => {
    const raw = JSON.stringify(envelope());
    const signature = crypto.sign("sha256", Buffer.from(raw), privateKey).toString("base64");
    const tampered = JSON.stringify(envelope({ notification: { ...envelope().notification, amounts: ["100"] } }));

    await expect(verifyCircleWebhook(tampered, signature, keyId)).resolves.toMatchObject({ ok: false });
    await expect(verifyCircleWebhook(raw, null, keyId)).resolves.toMatchObject({ ok: false });
    await expect(verifyCircleWebhook(raw, signature, null)).resolves.toMatchObject({ ok: false });
    await expect(verifyCircleWebhook(raw, "not-base64", keyId)).resolves.toMatchObject({ ok: false });
  });

  it("caches the public key by key id", async () => {
    const raw = JSON.stringify(envelope());
    const signature = crypto.sign("sha256", Buffer.from(raw), privateKey).toString("base64");
    await verifyCircleWebhook(raw, signature, keyId);
    await verifyCircleWebhook(raw, signature, keyId);
    expect(fetchCalls).toBe(1);
  });
});

describe("Circle webhook envelope", () => {
  it("parses the documented v2 envelope", () => {
    const parsed = parseWebhookEnvelope(JSON.stringify(envelope()));
    expect(parsed.notificationId).toBe("1f29b7a0-2a57-4a2d-9d6e-2f6f6b6a2222");
    expect(parsed.notificationType).toBe("transactions.inbound");
    expect(parsed.version).toBe(2);
  });

  it("rejects an unsupported version, missing id and missing notification", () => {
    expect(() => parseWebhookEnvelope(JSON.stringify(envelope({ version: 1 })))).toThrow(/version/i);
    expect(() => parseWebhookEnvelope(JSON.stringify(envelope({ notificationId: "nope" })))).toThrow(/id/i);
    expect(() => parseWebhookEnvelope(JSON.stringify(envelope({ notification: null })))).toThrow(/payload/i);
    expect(() => parseWebhookEnvelope("not json")).toThrow(/JSON/i);
  });
});
