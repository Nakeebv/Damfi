import { describe, expect, it, vi } from "vitest";
import type { CircleConfig } from "@/lib/circle/config";
import {
  evaluateCircleReadiness,
  REQUIRED_CIRCLE_TABLES,
  type DatabaseFacts,
} from "@/lib/circle/readiness";

function makeConfig(overrides: Partial<CircleConfig> = {}): CircleConfig {
  const base: CircleConfig = {
    schemaVersion: 1,
    environment: "sandbox",
    activationEnabled: false,
    emergencyDisabled: false,
    externalProbesEnabled: false,
    wallets: {
      environment: "sandbox",
      enabled: false,
      withdrawalsEnabled: false,
      accountApproved: false,
      gasStationEnabled: false,
      readonlyVerificationPassed: false,
      apiKey: null,
      entitySecret: null,
      walletSetId: null,
      walletSetName: "Test wallets",
      baseUrl: "https://api.circle.com",
    },
    mint: {
      environment: "sandbox",
      enabled: false,
      redemptionsEnabled: false,
      accountApproved: false,
      apiKey: null,
      baseUrl: "https://api-sandbox.circle.com",
    },
    cpn: {
      enabled: false,
      accountApproved: false,
      corridors: [],
      currencies: [],
      reason: "Not onboarded",
    },
    webhook: {
      path: "/api/webhooks/circle",
      endpoint: "http://localhost:3000/api/webhooks/circle",
      verification: "ecdsa-sha256-public-key",
    },
    operational: {
      requestTimeoutMs: 20_000,
      getRetryAttempts: 3,
      reconciliationIntervalMinutes: 60,
      credentialsRotatedAt: null,
      cronSecretConfigured: true,
    },
  };
  return { ...base, ...overrides };
}

function db(overrides: Partial<DatabaseFacts> = {}): DatabaseFacts {
  return {
    connected: true,
    tables: Object.fromEntries(REQUIRED_CIRCLE_TABLES.map((table) => [table, true])),
    migrationCount: 12,
    customerWallets: 0,
    treasuryWallets: 0,
    error: null,
    ...overrides,
  };
}

const FULLY_CONFIGURED: CircleConfig = makeConfig({
  wallets: {
    environment: "sandbox",
    enabled: true,
    withdrawalsEnabled: true,
    accountApproved: true,
    gasStationEnabled: true,
    readonlyVerificationPassed: true,
    apiKey: "TEST_API_KEY:key-id:secret",
    entitySecret: "a".repeat(64),
    walletSetId: null,
    walletSetName: "Test wallets",
    baseUrl: "https://api.circle.com",
  },
  mint: {
    environment: "sandbox",
    enabled: true,
    redemptionsEnabled: true,
    accountApproved: true,
    apiKey: "mint-test-key",
    baseUrl: "https://api-sandbox.circle.com",
  },
  cpn: {
    enabled: false,
    accountApproved: false,
    corridors: [],
    currencies: [],
    reason: "Not onboarded",
  },
});

describe("Circle local readiness", () => {
  it("reports incomplete configuration without credentials", () => {
    const report = evaluateCircleReadiness({
      config: makeConfig(),
      database: db(),
      appUrl: "http://localhost:3000",
      cookieSecure: false,
    });
    expect(report.overall).toBe("CONFIGURATION_INCOMPLETE");
    expect(report.configurationComplete).toBe(false);
    expect(report.credentialsPresent).toBe(false);
    expect(report.externalVerification).toBe("not_attempted");
    expect(report.operationalReady).toBe(false);
    expect(report.noExternalCalls).toBe(true);
    expect(report.capabilities.find((entry) => entry.id === "wallets.customer_wallets")?.status).toBe(
      "IMPLEMENTED_NOT_CONFIGURED",
    );
    expect(report.capabilities.find((entry) => entry.id === "cctp")?.status).toBe("DOCUMENTED_NOT_IMPLEMENTED");
    expect(report.capabilities.find((entry) => entry.id === "cpn.ngn_payouts")?.status).toBe("REQUIRES_CIRCLE_APPROVAL");
  });

  it("reports awaiting external activation when local configuration is complete", () => {
    const report = evaluateCircleReadiness({
      config: FULLY_CONFIGURED,
      database: db({ treasuryWallets: 1, customerWallets: 1 }),
      appUrl: "http://localhost:3000",
      cookieSecure: false,
    });
    expect(report.configurationComplete).toBe(true);
    expect(report.overall).toBe("AWAITING_EXTERNAL_ACTIVATION");
    expect(report.externalVerification).toBe("not_attempted");
    expect(report.operationalReady).toBe(false);
    expect(report.capabilities.every((entry) => entry.readyForActivation === false)).toBe(true);
    expect(report.capabilities.find((entry) => entry.id === "wallets.transfers")?.configured).toBe(true);
    expect(report.webhook.registration).toBe("not_registered");
    expect(report.webhook.deliveryVerified).toBe(false);
  });

  it("blocks when required tables are missing", () => {
    const report = evaluateCircleReadiness({
      config: FULLY_CONFIGURED,
      database: db({ tables: {}, migrationCount: 8 }),
      appUrl: "http://localhost:3000",
      cookieSecure: false,
    });
    expect(report.overall).toBe("BLOCKED");
    expect(report.database.schemaReady).toBe(false);
    expect(report.database.missingTables.length).toBe(REQUIRED_CIRCLE_TABLES.length);
  });

  it("records production safeguards without claiming approval", () => {
    const report = evaluateCircleReadiness({
      config: {
        ...FULLY_CONFIGURED,
        environment: "production",
        activationEnabled: false,
        wallets: { ...FULLY_CONFIGURED.wallets, environment: "production", accountApproved: false },
      },
      database: db({ treasuryWallets: 1 }),
      appUrl: "http://localhost:3000",
      cookieSecure: false,
    });
    expect(report.environment).toBe("production");
    expect(report.productionSafeguards.find((entry) => entry.id === "activation")?.satisfied).toBe(false);
    expect(report.productionSafeguards.find((entry) => entry.id === "secure-cookies")?.satisfied).toBe(false);
    expect(report.productionSafeguards.find((entry) => entry.id === "https-origin")?.satisfied).toBe(false);
    expect(report.blockers.some((blocker) => blocker.includes("activation"))).toBe(true);
  });

  it("blocks an emergency-disabled deployment", () => {
    const report = evaluateCircleReadiness({
      config: { ...FULLY_CONFIGURED, emergencyDisabled: true },
      database: db({ treasuryWallets: 1 }),
      appUrl: "http://localhost:3000",
      cookieSecure: false,
    });
    expect(report.overall).toBe("BLOCKED");
    expect(report.emergencyDisabled).toBe(true);
  });

  it("never contacts the network while evaluating readiness", () => {
    const fetchSpy = vi.fn(() => {
      throw new Error("network access is forbidden during readiness");
    });
    vi.stubGlobal("fetch", fetchSpy);
    try {
      const report = evaluateCircleReadiness({
        config: FULLY_CONFIGURED,
        database: db({ treasuryWallets: 1 }),
        appUrl: "http://localhost:3000",
        cookieSecure: false,
      });
      expect(report.noExternalCalls).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
