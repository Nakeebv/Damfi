import crypto from "node:crypto";
import type { CircleClient } from "./client";
import { CircleError } from "./errors";

/**
 * Circle entity-secret handling, implemented exactly as documented:
 *
 * 1. The entity secret is a 32-byte key stored as 64 hex characters.
 * 2. Encrypt it with Circle's RSA public key using RSA-OAEP with SHA-256 for
 *    both the OAEP hash and MGF1.
 * 3. Base64-encode the ciphertext.
 * 4. Re-encrypt for every mutating request: each ciphertext is single-use.
 *
 * Source: https://developers.circle.com/wallets/dev-controlled/entity-secret-management
 *         https://developers.circle.com/api-reference/wallets/programmable-wallets/get-public-key
 */

type CachedKey = { pem: string; expiresAt: number };
const cache = new Map<string, CachedKey>();
const KEY_TTL_MS = 60 * 60 * 1000;

function toPem(raw: string): string {
  const value = raw.trim();
  if (value.includes("BEGIN PUBLIC KEY")) return value;
  // Circle may return the DER SPKI encoded as base64. Validate it, then keep
  // the PEM form so node:crypto can consume it directly.
  const der = Buffer.from(value, "base64");
  const key = crypto.createPublicKey({ key: der, format: "der", type: "spki" });
  return key.export({ format: "pem", type: "spki" }).toString();
}

export async function getEntityPublicKey(client: CircleClient): Promise<string> {
  const cacheKey = "entity-public-key";
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.pem;

  const response = await client.get<{ data?: { publicKey?: string } }>("/v1/w3s/config/entity/publicKey");
  const publicKey = response.data?.publicKey;
  if (!publicKey) {
    throw new CircleError("Circle did not return an entity public key", {
      status: 502,
      code: "circle_invalid_response",
    });
  }
  const pem = toPem(publicKey);
  cache.set(cacheKey, { pem, expiresAt: Date.now() + KEY_TTL_MS });
  return pem;
}

/** Encrypt the entity secret for one request. Never cache the ciphertext. */
export function encryptEntitySecret(entitySecretHex: string, publicKeyPem: string): string {
  const secret = Buffer.from(entitySecretHex, "hex");
  if (secret.length !== 32) throw new Error("Entity secret must be 32 bytes");

  return crypto
    .publicEncrypt(
      {
        key: publicKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: "sha256",
      },
      secret,
    )
    .toString("base64");
}

export async function entitySecretCiphertext(client: CircleClient, entitySecret: string): Promise<string> {
  const pem = await getEntityPublicKey(client);
  return encryptEntitySecret(entitySecret, pem);
}

/** Test/rotation hook. */
export function clearEntityPublicKeyCache() {
  cache.clear();
}
