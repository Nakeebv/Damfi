import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetCircleConfigForTests } from "@/lib/circle/config";
import {
  entitySecretCiphertext,
  setEntitySecretCiphertextProviderForTesting,
  validateEntitySecretFormat,
} from "@/lib/circle/entity-secret";

const KEYS = ["CIRCLE_ENV", "CIRCLE_API_KEY", "CIRCLE_ENTITY_SECRET", "CIRCLE_WALLETS_ENABLED"] as const;
const ORIGINAL = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

function configure() {
  process.env.CIRCLE_ENV = "sandbox";
  process.env.CIRCLE_API_KEY = "TEST_API_KEY:key-id:secret";
  process.env.CIRCLE_ENTITY_SECRET = "a".repeat(64);
  process.env.CIRCLE_WALLETS_ENABLED = "true";
  resetCircleConfigForTests();
}

beforeEach(() => {
  configure();
  setEntitySecretCiphertextProviderForTesting(async ({ apiKey }) => `ciphertext:${apiKey.length}`);
});

afterEach(() => {
  setEntitySecretCiphertextProviderForTesting(null);
  for (const key of KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL[key];
  }
  resetCircleConfigForTests();
});

describe("Entity-secret ciphertext provider", () => {
  it("validates the 64-hex / 32-byte format without exposing the secret", () => {
    expect(() => validateEntitySecretFormat("a".repeat(64))).not.toThrow();
    expect(() => validateEntitySecretFormat("abcd")).toThrow(/64 hexadecimal/);
    expect(() => validateEntitySecretFormat("g".repeat(64))).toThrow(/64 hexadecimal/);
  });

  it("delegates ciphertext generation to the official SDK seam per request", async () => {
    let calls = 0;
    setEntitySecretCiphertextProviderForTesting(async () => {
      calls += 1;
      return `fresh-ciphertext-${calls}`;
    });
    const first = await entitySecretCiphertext({} as never, "a".repeat(64));
    const second = await entitySecretCiphertext({} as never, "a".repeat(64));
    expect(first).toBe("fresh-ciphertext-1");
    expect(second).toBe("fresh-ciphertext-2");
    expect(calls).toBe(2);
  });

  it("refuses a test provider in production", () => {
    const env = process.env as Record<string, string | undefined>;
    const previous = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      expect(() => setEntitySecretCiphertextProviderForTesting(async () => "x")).toThrow(/not permitted in production/);
    } finally {
      env.NODE_ENV = previous;
    }
  });
});
