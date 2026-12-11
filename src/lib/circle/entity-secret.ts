import type { CircleClient } from "./client";
import { getCircleConfig } from "./config";
import { CircleError, CircleNotConfiguredError } from "./errors";

/**
 * Entity-secret ciphertext generation.
 *
 * Circle's official `@circle-fin/developer-controlled-wallets` SDK is the
 * implementation. Its `generateEntitySecretCiphertext` fetches Circle's public
 * key and returns a fresh single-use ciphertext; DamFi does not reimplement
 * RSA-OAEP and does not cache ciphertexts.
 *
 * Source: https://developers.circle.com/wallets/dev-controlled/entity-secret-management
 * SDK: @circle-fin/developer-controlled-wallets (verified 10.8.1)
 *
 * This function performs a Circle request when invoked. Readiness and tests do
 * not invoke the SDK path; a test-only provider can be installed outside
 * production.
 */

type CiphertextProvider = (input: { apiKey: string; entitySecret: string; baseUrl: string }) => Promise<string>;

let testProvider: CiphertextProvider | null = null;

export function setEntitySecretCiphertextProviderForTesting(provider: CiphertextProvider | null) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("An entity-secret test provider is not permitted in production");
  }
  testProvider = provider;
}

export function validateEntitySecretFormat(entitySecret: string): void {
  if (!/^[0-9a-f]{64}$/i.test(entitySecret)) {
    throw new CircleError("Entity secret must be 64 hexadecimal characters", {
      status: 503,
      code: "circle_entity_secret_invalid",
    });
  }
  if (Buffer.from(entitySecret, "hex").length !== 32) {
    throw new CircleError("Entity secret must decode to exactly 32 bytes", {
      status: 503,
      code: "circle_entity_secret_invalid",
    });
  }
}

export async function entitySecretCiphertext(_client: CircleClient, entitySecret: string): Promise<string> {
  validateEntitySecretFormat(entitySecret);
  const config = getCircleConfig();
  const apiKey = config.wallets.apiKey;
  if (!apiKey) throw new CircleNotConfiguredError("Circle Wallets API key is not configured");

  if (testProvider) {
    return testProvider({ apiKey, entitySecret, baseUrl: config.wallets.baseUrl });
  }

  try {
    const sdk = await import("@circle-fin/developer-controlled-wallets");
    return await sdk.generateEntitySecretCiphertext({
      apiKey,
      entitySecret,
      baseUrl: config.wallets.baseUrl,
    });
  } catch (error) {
    if (error instanceof CircleError) throw error;
    throw new CircleError("Circle SDK could not generate an entity-secret ciphertext", {
      status: 503,
      code: "circle_entity_secret_sdk_failed",
      retryable: true,
    });
  }
}
