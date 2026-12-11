/**
 * Circle configuration — the single authoritative loader.
 *
 * Circle Wallets and Circle Mint are separate products with separate
 * credentials and hosts. Nothing in this file is imported by a client
 * component; only `publicCircleConfig()` may cross the server boundary and it
 * contains presence booleans, never credential values.
 *
 * Official references (verified 2026-12-10):
 * - https://developers.circle.com/api-reference/keys
 * - https://developers.circle.com/wallets/dev-controlled/entity-secret-management
 * - https://developers.circle.com/wallets/supported-blockchains
 * - https://developers.circle.com/wallets/tokens
 * - https://developers.circle.com/api-reference/circle-mint/general/get-account-config
 *
 * No network request is made by this module.
 */

export type CircleEnvironment = "sandbox" | "production";

/** Increment when a configuration variable changes meaning or validation. */
export const CIRCLE_CONFIG_VERSION = 1;

export type CircleWebhookConfig = {
  /** Fixed DamFi route. Circle only stores the absolute URL. */
  path: "/api/webhooks/circle";
  endpoint: string | null;
  /** Circle signs v2 notifications; the key is fetched by key id at receipt. */
  verification: "ecdsa-sha256-public-key";
};

export type CircleOperationalConfig = {
  requestTimeoutMs: number;
  getRetryAttempts: number;
  reconciliationIntervalMinutes: number;
  credentialsRotatedAt: string | null;
  /** Presence only; the cron secret value is never exposed. */
  cronSecretConfigured: boolean;
};

export type CircleWalletsConfig = {
  environment: CircleEnvironment;
  /** Explicit operator switch: feature enablement is separate from credentials. */
  enabled: boolean;
  withdrawalsEnabled: boolean;
  /** Operator acknowledgement that the Circle account is approved for Wallets. */
  accountApproved: boolean;
  /** Operator acknowledgement that a Gas Station policy exists for each EVM chain. */
  gasStationEnabled: boolean;
  /** Set only after the guarded read-only sandbox verification succeeds. */
  readonlyVerificationPassed: boolean;
  apiKey: string | null;
  entitySecret: string | null;
  walletSetId: string | null;
  walletSetName: string;
  /** https://api.circle.com — the Wallets API uses one host for both environments. */
  baseUrl: string;
};

export type CircleMintConfig = {
  environment: CircleEnvironment;
  enabled: boolean;
  redemptionsEnabled: boolean;
  /** Circle Mint requires separate institutional approval. */
  accountApproved: boolean;
  apiKey: string | null;
  /** Testnet Mint uses api-sandbox.circle.com; production uses api.circle.com. */
  baseUrl: string;
};

export type CircleCpnConfig = {
  /** No CPN integration exists; this is always false and is never a route gate. */
  enabled: false;
  /** Operator record that CPN onboarding/approval has been granted. */
  accountApproved: boolean;
  corridors: string[];
  currencies: string[];
  reason: string | null;
};

export type CircleConfig = {
  schemaVersion: number;
  environment: CircleEnvironment;
  /** Production activation gate. Required before any production money flow. */
  activationEnabled: boolean;
  /** Immediate stop for new Circle operations. Webhook receipt continues. */
  emergencyDisabled: boolean;
  /** Allows authenticated probe routes to contact Circle. Off by default. */
  externalProbesEnabled: boolean;
  wallets: CircleWalletsConfig;
  mint: CircleMintConfig;
  cpn: CircleCpnConfig;
  webhook: CircleWebhookConfig;
  operational: CircleOperationalConfig;
};

const WALLETS_BASE_URL = "https://api.circle.com";
const MINT_BASE_URL: Record<CircleEnvironment, string> = {
  sandbox: "https://api-sandbox.circle.com",
  production: "https://api.circle.com",
};
const KEY_PREFIX: Record<CircleEnvironment, string> = {
  sandbox: "TEST_API_KEY:",
  production: "LIVE_API_KEY:",
};

const clean = (value: string | undefined) => {
  const next = value?.trim();
  return next ? next : null;
};

const bool = (value: string | undefined) => value?.trim().toLowerCase() === "true";

function integer(name: string, fallback: number, min: number, max: number): number {
  const raw = clean(process.env[name]);
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be an integer`);
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}`);
  }
  return value;
}

function csv(value: string | undefined): string[] {
  return (clean(value) ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

let cached: CircleConfig | null = null;

function readEnvironment(hasConfiguration: boolean): CircleEnvironment {
  const declared = clean(process.env.CIRCLE_ENV)?.toLowerCase();
  if (declared && declared !== "sandbox" && declared !== "production") {
    throw new Error(`CIRCLE_ENV must be "sandbox" or "production" (received "${declared}")`);
  }
  if (!declared) {
    // With no Circle configuration there is nothing to send anywhere. The
    // integration stays disabled; this default is only for capability
    // reporting. Any credential or product flag requires an explicit value.
    if (hasConfiguration) throw new Error("CIRCLE_ENV must be set when Circle is configured");
    return "sandbox";
  }
  return declared as CircleEnvironment;
}

function validateWalletsKey(apiKey: string, environment: CircleEnvironment) {
  const expected = KEY_PREFIX[environment];
  if (!apiKey.startsWith(expected)) {
    throw new Error(`CIRCLE_API_KEY must start with ${expected} for the ${environment} environment`);
  }
  const parts = apiKey.split(":");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new Error("CIRCLE_API_KEY must use the documented PREFIX:ID:SECRET format");
  }
}

function validateEntitySecret(secret: string) {
  if (!/^[0-9a-fA-F]{64}$/.test(secret)) {
    throw new Error("CIRCLE_ENTITY_SECRET must be a 64-character hexadecimal string");
  }
}

function validateUuid(id: string, variable: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error(`${variable} must be a UUID`);
  }
}

function readWebhookEndpoint(environment: CircleEnvironment): string | null {
  const explicit = clean(process.env.CIRCLE_WEBHOOK_ENDPOINT);
  const appUrl = clean(process.env.APP_URL);

  const parse = (value: string) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error("CIRCLE_WEBHOOK_ENDPOINT must be an absolute URL");
    }
    if (url.username || url.password) throw new Error("CIRCLE_WEBHOOK_ENDPOINT must not contain credentials");
    if (url.protocol !== "https:" && !(environment === "sandbox" && url.protocol === "http:")) {
      throw new Error("CIRCLE_WEBHOOK_ENDPOINT must use HTTPS (HTTP is allowed for local sandbox only)");
    }
    return url.toString();
  };

  if (explicit) return parse(explicit);
  if (!appUrl) return null;
  return parse(new URL("/api/webhooks/circle", appUrl).toString());
}

function readConfig(): CircleConfig {
  const rawApiKey = clean(process.env.CIRCLE_API_KEY);
  const rawEntitySecret = clean(process.env.CIRCLE_ENTITY_SECRET);
  const rawWalletSetId = clean(process.env.CIRCLE_WALLET_SET_ID);
  const rawMintKey = clean(process.env.CIRCLE_MINT_API_KEY);

  const walletsEnabled = bool(process.env.CIRCLE_WALLETS_ENABLED);
  const mintEnabled = bool(process.env.CIRCLE_MINT_ENABLED);
  const activationEnabled = bool(process.env.CIRCLE_ACTIVATION_ENABLED);
  const externalProbesEnabled = bool(process.env.CIRCLE_EXTERNAL_PROBES_ENABLED);
  const readonlyVerificationPassed = bool(process.env.CIRCLE_READONLY_VERIFICATION_PASSED);

  const hasConfiguration = Boolean(
    rawApiKey ||
      rawEntitySecret ||
      rawWalletSetId ||
      rawMintKey ||
      walletsEnabled ||
      mintEnabled ||
      activationEnabled ||
      externalProbesEnabled ||
      bool(process.env.CIRCLE_GAS_STATION_ENABLED) ||
      bool(process.env.CIRCLE_WALLETS_ACCOUNT_APPROVED) ||
      readonlyVerificationPassed ||
      bool(process.env.CIRCLE_MINT_ACCOUNT_APPROVED) ||
      bool(process.env.CIRCLE_CPN_ACCOUNT_APPROVED) ||
      Boolean(clean(process.env.CIRCLE_WEBHOOK_ENDPOINT)) ||
      Boolean(clean(process.env.CIRCLE_REQUEST_TIMEOUT_MS)) ||
      Boolean(clean(process.env.CIRCLE_GET_RETRY_ATTEMPTS)) ||
      Boolean(clean(process.env.CIRCLE_RECONCILIATION_INTERVAL_MINUTES)) ||
      Boolean(clean(process.env.CIRCLE_CREDENTIALS_ROTATED_AT)),
  );

  const environment = readEnvironment(hasConfiguration);
  const isProduction = environment === "production";

  if (rawApiKey) validateWalletsKey(rawApiKey, environment);
  // Circle Mint documents `Authorization: Bearer YOUR_API_KEY` without a
  // Wallets-style prefix. Only reject obviously malformed values.
  if (rawMintKey && (/\s/.test(rawMintKey) || rawMintKey.length < 8)) {
    throw new Error("CIRCLE_MINT_API_KEY does not look like a Circle Mint API key");
  }
  if (rawEntitySecret) validateEntitySecret(rawEntitySecret);
  if (rawWalletSetId) validateUuid(rawWalletSetId, "CIRCLE_WALLET_SET_ID");

  const walletsAccountApproved = bool(process.env.CIRCLE_WALLETS_ACCOUNT_APPROVED);
  const mintAccountApproved = bool(process.env.CIRCLE_MINT_ACCOUNT_APPROVED);
  const gasStationEnabled = bool(process.env.CIRCLE_GAS_STATION_ENABLED);

  if (walletsEnabled && (!rawApiKey || !rawEntitySecret)) {
    throw new Error("CIRCLE_WALLETS_ENABLED requires CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET");
  }
  if (mintEnabled && !rawMintKey) {
    throw new Error("CIRCLE_MINT_ENABLED requires CIRCLE_MINT_API_KEY");
  }
  if (mintEnabled && !mintAccountApproved) {
    throw new Error("CIRCLE_MINT_ENABLED requires CIRCLE_MINT_ACCOUNT_APPROVED=true");
  }
  if (isProduction && walletsEnabled && !activationEnabled) {
    throw new Error("A production Circle deployment requires CIRCLE_ACTIVATION_ENABLED=true before wallets are enabled");
  }
  if (isProduction && walletsEnabled && !walletsAccountApproved) {
    throw new Error("A production Circle deployment requires CIRCLE_WALLETS_ACCOUNT_APPROVED=true");
  }
  if (isProduction && mintEnabled && !activationEnabled) {
    throw new Error("A production Circle deployment requires CIRCLE_ACTIVATION_ENABLED=true before Mint is enabled");
  }
  if (externalProbesEnabled && !activationEnabled) {
    throw new Error("CIRCLE_EXTERNAL_PROBES_ENABLED=true requires CIRCLE_ACTIVATION_ENABLED=true");
  }
  if (readonlyVerificationPassed && (!rawApiKey || !rawEntitySecret)) {
    throw new Error("CIRCLE_READONLY_VERIFICATION_PASSED requires CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET");
  }

  const rotatedAtRaw = clean(process.env.CIRCLE_CREDENTIALS_ROTATED_AT);
  if (rotatedAtRaw && Number.isNaN(Date.parse(rotatedAtRaw))) {
    throw new Error("CIRCLE_CREDENTIALS_ROTATED_AT must be an ISO-8601 date");
  }

  const webhook = {
    path: "/api/webhooks/circle" as const,
    endpoint: readWebhookEndpoint(environment),
    verification: "ecdsa-sha256-public-key" as const,
  };

  const cpnApproved = bool(process.env.CIRCLE_CPN_ACCOUNT_APPROVED);

  return {
    schemaVersion: CIRCLE_CONFIG_VERSION,
    environment,
    activationEnabled,
    emergencyDisabled: bool(process.env.CIRCLE_EMERGENCY_DISABLED),
    externalProbesEnabled,
    wallets: {
      environment,
      enabled: walletsEnabled,
      withdrawalsEnabled: walletsEnabled && process.env.CIRCLE_WITHDRAWALS_ENABLED?.trim().toLowerCase() !== "false",
      accountApproved: walletsAccountApproved,
      gasStationEnabled,
      readonlyVerificationPassed,
      apiKey: rawApiKey,
      entitySecret: rawEntitySecret,
      walletSetId: rawWalletSetId,
      walletSetName: clean(process.env.CIRCLE_WALLET_SET_NAME) ?? "DamFi customer wallets",
      baseUrl: WALLETS_BASE_URL,
    },
    mint: {
      environment,
      enabled: mintEnabled,
      redemptionsEnabled: mintEnabled && bool(process.env.CIRCLE_MINT_REDEMPTIONS_ENABLED),
      accountApproved: mintAccountApproved,
      apiKey: rawMintKey,
      baseUrl: MINT_BASE_URL[environment],
    },
    cpn: {
      enabled: false,
      accountApproved: cpnApproved,
      corridors: csv(process.env.CIRCLE_CPN_ENABLED_CORRIDORS),
      currencies: csv(process.env.CIRCLE_CPN_CURRENCIES).map((currency) => currency.toUpperCase()),
      reason:
        "Circle Payments Network requires an approved originating or beneficiary financial-institution relationship. " +
        "DamFi has no CPN integration and has not been onboarded, so NGN and other local fiat payouts remain unavailable.",
    },
    webhook,
    operational: {
      requestTimeoutMs: integer("CIRCLE_REQUEST_TIMEOUT_MS", 20_000, 1_000, 120_000),
      getRetryAttempts: integer("CIRCLE_GET_RETRY_ATTEMPTS", 3, 1, 5),
      reconciliationIntervalMinutes: integer("CIRCLE_RECONCILIATION_INTERVAL_MINUTES", 60, 5, 1_440),
      credentialsRotatedAt: rotatedAtRaw,
      cronSecretConfigured: Boolean(clean(process.env.CRON_SECRET)),
    },
  };
}

export function getCircleConfig(): CircleConfig {
  cached ??= readConfig();
  return cached;
}

/** Reset the memoized configuration. Used by tests after changing env. */
export function resetCircleConfigForTests() {
  cached = null;
}

export function isCircleWalletsConfigured(): boolean {
  const { wallets } = getCircleConfig();
  return Boolean(wallets.apiKey && wallets.entitySecret);
}

/**
 * Whether customer-facing Circle wallet operations may run. Credentials alone
 * are not enough: an operator must explicitly enable the feature, and an
 * emergency stop overrides everything.
 */
export function isCircleWalletsEnabled(): boolean {
  const config = getCircleConfig();
  return (
    !config.emergencyDisabled &&
    config.wallets.enabled &&
    Boolean(config.wallets.apiKey && config.wallets.entitySecret)
  );
}

/**
 * Provider-mutating wallet operations (wallet creation, withdrawal submission,
 * treasury creation) additionally require a successful read-only verification.
 */
export function isCircleWalletMutationsEnabled(): boolean {
  const config = getCircleConfig();
  return isCircleWalletsEnabled() && config.wallets.readonlyVerificationPassed;
}

export function isCircleWithdrawalsEnabled(): boolean {
  const config = getCircleConfig();
  return isCircleWalletMutationsEnabled() && config.wallets.withdrawalsEnabled;
}

export function isCircleMintConfigured(): boolean {
  const config = getCircleConfig();
  return !config.emergencyDisabled && Boolean(config.mint.enabled && config.mint.apiKey && config.mint.accountApproved);
}

export function isExternalProbeAllowed(): boolean {
  const config = getCircleConfig();
  return config.externalProbesEnabled && config.activationEnabled && !config.emergencyDisabled;
}

export function circleEnvironmentLabel(environment: CircleEnvironment = getCircleConfig().environment) {
  return environment === "production" ? "Production (mainnet)" : "Sandbox (testnet)";
}

/** Safe projection for admin diagnostics; never contains credential values. */
export function publicCircleConfig() {
  const config = getCircleConfig();
  return {
    schemaVersion: config.schemaVersion,
    environment: config.environment,
    environmentLabel: circleEnvironmentLabel(config.environment),
    activationEnabled: config.activationEnabled,
    emergencyDisabled: config.emergencyDisabled,
    externalProbesEnabled: config.externalProbesEnabled,
    wallets: {
      enabled: config.wallets.enabled,
      withdrawalsEnabled: config.wallets.withdrawalsEnabled,
      accountApproved: config.wallets.accountApproved,
      gasStationEnabled: config.wallets.gasStationEnabled,
      readonlyVerificationPassed: config.wallets.readonlyVerificationPassed,
      apiKeyConfigured: Boolean(config.wallets.apiKey),
      entitySecretConfigured: Boolean(config.wallets.entitySecret),
      configured: Boolean(config.wallets.apiKey && config.wallets.entitySecret),
      walletSetConfigured: Boolean(config.wallets.walletSetId),
      walletSetName: config.wallets.walletSetName,
      baseUrl: config.wallets.baseUrl,
    },
    mint: {
      enabled: config.mint.enabled,
      accountApproved: config.mint.accountApproved,
      configured: Boolean(config.mint.apiKey),
      redemptionsEnabled: config.mint.redemptionsEnabled,
      baseUrl: config.mint.baseUrl,
    },
    cpn: {
      enabled: config.cpn.enabled,
      accountApproved: config.cpn.accountApproved,
      corridors: config.cpn.corridors,
      currencies: config.cpn.currencies,
      reason: config.cpn.reason,
    },
    webhook: {
      path: config.webhook.path,
      endpoint: config.webhook.endpoint,
      configured: Boolean(config.webhook.endpoint),
      verification: config.webhook.verification,
    },
    operational: config.operational,
  };
}

/** Startup validation. Fails closed on contradictory configuration. */
export function validateCircleEnv(): void {
  const config = getCircleConfig();
  console.info(
    `[damfi] circle config v${config.schemaVersion} · env=${config.environment} · ` +
      `wallets=${config.wallets.enabled ? "enabled" : "disabled"} · ` +
      `configured=${config.wallets.apiKey && config.wallets.entitySecret ? "yes" : "no"} · ` +
      `mint=${config.mint.enabled ? "enabled" : "disabled"} · ` +
      `activation=${config.activationEnabled ? "on" : "off"} · ` +
      `emergency=${config.emergencyDisabled ? "ON" : "off"} · ` +
      `probes=${config.externalProbesEnabled ? "on" : "off"}`,
  );
}
