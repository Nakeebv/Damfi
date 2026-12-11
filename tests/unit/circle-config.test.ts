import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCircleConfig,
  publicCircleConfig,
  resetCircleConfigForTests,
  CIRCLE_CONFIG_VERSION,
} from "@/lib/circle/config";

const KEYS = [
  "CIRCLE_ENV",
  "CIRCLE_API_KEY",
  "CIRCLE_ENTITY_SECRET",
  "CIRCLE_WALLET_SET_ID",
  "CIRCLE_WALLET_SET_NAME",
  "CIRCLE_WALLETS_ENABLED",
  "CIRCLE_WITHDRAWALS_ENABLED",
  "CIRCLE_WALLETS_ACCOUNT_APPROVED",
  "CIRCLE_GAS_STATION_ENABLED",
  "CIRCLE_MINT_API_KEY",
  "CIRCLE_MINT_ENABLED",
  "CIRCLE_MINT_ACCOUNT_APPROVED",
  "CIRCLE_MINT_REDEMPTIONS_ENABLED",
  "CIRCLE_CPN_ACCOUNT_APPROVED",
  "CIRCLE_CPN_ENABLED_CORRIDORS",
  "CIRCLE_CPN_CURRENCIES",
  "CIRCLE_ACTIVATION_ENABLED",
  "CIRCLE_EMERGENCY_DISABLED",
  "CIRCLE_EXTERNAL_PROBES_ENABLED",
  "CIRCLE_READONLY_VERIFICATION_PASSED",
  "CIRCLE_WEBHOOK_ENDPOINT",
  "CIRCLE_REQUEST_TIMEOUT_MS",
  "CIRCLE_GET_RETRY_ATTEMPTS",
  "CIRCLE_RECONCILIATION_INTERVAL_MINUTES",
  "CIRCLE_CREDENTIALS_ROTATED_AT",
  "APP_URL",
  "CRON_SECRET",
] as const;

const ORIGINAL = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

function configure(values: Record<string, string | undefined>) {
  for (const key of KEYS) delete process.env[key];
  Object.assign(process.env, values);
  resetCircleConfigForTests();
}

beforeEach(() => {
  configure({});
});

afterEach(() => {
  for (const key of KEYS) {
    if (ORIGINAL[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL[key];
  }
  resetCircleConfigForTests();
});

describe("Circle configuration validation", () => {
  it("is valid and disabled with no Circle configuration", () => {
    const config = getCircleConfig();
    expect(config.schemaVersion).toBe(CIRCLE_CONFIG_VERSION);
    expect(config.environment).toBe("sandbox");
    expect(config.wallets.enabled).toBe(false);
    expect(config.wallets.apiKey).toBeNull();
    expect(config.emergencyDisabled).toBe(false);
  });

  it("accepts sandbox Wallets configuration without production approval", () => {
    configure({
      CIRCLE_ENV: "sandbox",
      CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
      CIRCLE_WALLETS_ENABLED: "true",
    });
    const config = getCircleConfig();
    expect(config.wallets.enabled).toBe(true);
    expect(config.wallets.accountApproved).toBe(false);
    expect(config.wallets.withdrawalsEnabled).toBe(true);
  });

  it("requires activation and account approval for production wallets", () => {
    configure({
      CIRCLE_ENV: "production",
      CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
      CIRCLE_WALLETS_ENABLED: "true",
    });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_ACTIVATION_ENABLED/);

    configure({
      CIRCLE_ENV: "production",
      CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
      CIRCLE_WALLETS_ENABLED: "true",
      CIRCLE_ACTIVATION_ENABLED: "true",
    });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_WALLETS_ACCOUNT_APPROVED/);

    configure({
      CIRCLE_ENV: "production",
      CIRCLE_API_KEY: "LIVE_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
      CIRCLE_WALLETS_ENABLED: "true",
      CIRCLE_ACTIVATION_ENABLED: "true",
      CIRCLE_WALLETS_ACCOUNT_APPROVED: "true",
      CIRCLE_GAS_STATION_ENABLED: "true",
    });
    const config = getCircleConfig();
    expect(config.environment).toBe("production");
    expect(config.activationEnabled).toBe(true);
    expect(config.wallets.accountApproved).toBe(true);
  });

  it("requires Mint approval before Mint can be enabled", () => {
    configure({
      CIRCLE_ENV: "sandbox",
      CIRCLE_MINT_API_KEY: "mint-test-key",
      CIRCLE_MINT_ENABLED: "true",
    });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_MINT_ACCOUNT_APPROVED/);
  });

  it("rejects a mismatched key environment", () => {
    configure({
      CIRCLE_ENV: "production",
      CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "a".repeat(64),
    });
    expect(() => getCircleConfig()).toThrow(/LIVE_API_KEY/);
  });

  it("requires credentials before the read-only verification gate can be recorded", () => {
    configure({ CIRCLE_ENV: "sandbox", CIRCLE_READONLY_VERIFICATION_PASSED: "true" });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_READONLY_VERIFICATION_PASSED/);
  });

  it("rejects malformed operational values", () => {
    configure({ CIRCLE_ENV: "sandbox", CIRCLE_REQUEST_TIMEOUT_MS: "0" });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_REQUEST_TIMEOUT_MS/);

    configure({ CIRCLE_ENV: "sandbox", CIRCLE_GET_RETRY_ATTEMPTS: "99" });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_GET_RETRY_ATTEMPTS/);

    configure({ CIRCLE_ENV: "sandbox", CIRCLE_EXTERNAL_PROBES_ENABLED: "true" });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_ACTIVATION_ENABLED/);
  });

  it("parses emergency, CPN and rotation metadata without exposing secrets", () => {
    configure({
      CIRCLE_ENV: "sandbox",
      CIRCLE_API_KEY: "TEST_API_KEY:key-id:secret",
      CIRCLE_ENTITY_SECRET: "b".repeat(64),
      CIRCLE_WALLETS_ENABLED: "true",
      CIRCLE_EMERGENCY_DISABLED: "true",
      CIRCLE_CPN_ACCOUNT_APPROVED: "true",
      CIRCLE_CPN_ENABLED_CORRIDORS: "NG-BANK-TRANSFER,KE-BANK-TRANSFER",
      CIRCLE_CPN_CURRENCIES: "ngn,kes",
      CIRCLE_CREDENTIALS_ROTATED_AT: "2026-11-01T00:00:00.000Z",
      APP_URL: "http://localhost:3000",
    });
    const config = getCircleConfig();
    expect(config.emergencyDisabled).toBe(true);
    expect(config.cpn.accountApproved).toBe(true);
    expect(config.cpn.corridors).toEqual(["NG-BANK-TRANSFER", "KE-BANK-TRANSFER"]);
    expect(config.cpn.currencies).toEqual(["NGN", "KES"]);
    expect(config.webhook.endpoint).toBe("http://localhost:3000/api/webhooks/circle");

    const publicConfig = JSON.stringify(publicCircleConfig());
    expect(publicConfig).not.toContain("b".repeat(64));
    expect(publicConfig).not.toContain("TEST_API_KEY:key-id:secret");
    expect(publicConfig).toContain('"apiKeyConfigured":true');
    expect(publicConfig).toContain('"entitySecretConfigured":true');
  });

  it("rejects a non-HTTPS webhook endpoint in production", () => {
    configure({
      CIRCLE_ENV: "production",
      CIRCLE_WEBHOOK_ENDPOINT: "http://example.test/api/webhooks/circle",
    });
    expect(() => getCircleConfig()).toThrow(/CIRCLE_WEBHOOK_ENDPOINT/);
  });
});
