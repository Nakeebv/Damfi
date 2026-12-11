/**
 * Circle configuration — server-side only.
 *
 * Circle Wallets and Circle Mint are separate products with separate
 * credentials. Both use `Authorization: Bearer PREFIX:ID:SECRET`, where the
 * prefix is TEST_API_KEY for testnet and LIVE_API_KEY for mainnet.
 *
 * There is no fallback between environments. A credential whose prefix does
 * not match CIRCLE_ENV is rejected at startup rather than being sent to the
 * wrong host. Nothing here is imported by a client component.
 */

export type CircleEnvironment = "sandbox" | "production";

export type CircleWalletsConfig = {
  environment: CircleEnvironment;
  /** Explicit operator switch: feature enablement is separate from credentials. */
  enabled: boolean;
  withdrawalsEnabled: boolean;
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
  apiKey: string | null;
  /** Testnet Mint uses api-sandbox.circle.com; production uses api.circle.com. */
  baseUrl: string;
};

export type CircleConfig = {
  environment: CircleEnvironment;
  wallets: CircleWalletsConfig;
  mint: CircleMintConfig;
  cpn: { enabled: boolean; reason: string | null };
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

let cached: CircleConfig | null = null;

function readEnvironment(hasCredentials: boolean): CircleEnvironment {
  const declared = clean(process.env.CIRCLE_ENV)?.toLowerCase();
  if (declared && declared !== "sandbox" && declared !== "production") {
    throw new Error(`CIRCLE_ENV must be "sandbox" or "production" (received "${declared}")`);
  }
  if (!declared) {
    // With no credentials there is nothing to send anywhere. The integration
    // stays disabled; this only provides a harmless default for capability
    // reporting. Any credential still requires an explicit environment.
    if (hasCredentials) throw new Error("CIRCLE_ENV must be set when Circle credentials are configured");
    return "sandbox";
  }
  return declared as CircleEnvironment;
}

function validateKey(apiKey: string, environment: CircleEnvironment, variable: string) {
  const expected = KEY_PREFIX[environment];
  if (!apiKey.startsWith(expected)) {
    throw new Error(`${variable} must start with ${expected} for the ${environment} environment`);
  }
  const parts = apiKey.split(":");
  if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
    throw new Error(`${variable} must use the documented PREFIX:ID:SECRET format`);
  }
}

function validateEntitySecret(secret: string) {
  if (!/^[0-9a-fA-F]{64}$/.test(secret)) {
    throw new Error("CIRCLE_ENTITY_SECRET must be a 64-character hexadecimal string");
  }
}

function validateWalletSetId(id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("CIRCLE_WALLET_SET_ID must be a UUID");
  }
}

function readConfig(): CircleConfig {
  const rawApiKey = clean(process.env.CIRCLE_API_KEY);
  const rawEntitySecret = clean(process.env.CIRCLE_ENTITY_SECRET);
  const rawWalletSetId = clean(process.env.CIRCLE_WALLET_SET_ID);
  const rawMintKey = clean(process.env.CIRCLE_MINT_API_KEY);

  const hasCredentials = Boolean(rawApiKey || rawEntitySecret || rawMintKey || rawWalletSetId);
  const environment = readEnvironment(hasCredentials);

  if (rawApiKey) validateKey(rawApiKey, environment, "CIRCLE_API_KEY");
  // Circle Mint documents `Authorization: Bearer YOUR_API_KEY` without a
  // Wallets-style prefix. Only reject obviously malformed values.
  if (rawMintKey && (/\s/.test(rawMintKey) || rawMintKey.length < 8)) {
    throw new Error("CIRCLE_MINT_API_KEY does not look like a Circle Mint API key");
  }
  if (rawEntitySecret) validateEntitySecret(rawEntitySecret);
  if (rawWalletSetId) validateWalletSetId(rawWalletSetId);

  const enabled = bool(process.env.CIRCLE_WALLETS_ENABLED);
  if (enabled && (!rawApiKey || !rawEntitySecret)) {
    throw new Error("CIRCLE_WALLETS_ENABLED requires CIRCLE_API_KEY and CIRCLE_ENTITY_SECRET");
  }

  const mintEnabled = bool(process.env.CIRCLE_MINT_ENABLED);
  if (mintEnabled && !rawMintKey) {
    throw new Error("CIRCLE_MINT_ENABLED requires CIRCLE_MINT_API_KEY");
  }

  const wallets: CircleWalletsConfig = {
    environment,
    enabled,
    withdrawalsEnabled: enabled && process.env.CIRCLE_WITHDRAWALS_ENABLED?.trim().toLowerCase() !== "false",
    apiKey: rawApiKey,
    entitySecret: rawEntitySecret,
    walletSetId: rawWalletSetId,
    walletSetName: clean(process.env.CIRCLE_WALLET_SET_NAME) ?? "DamFi customer wallets",
    baseUrl: WALLETS_BASE_URL,
  };

  const mint: CircleMintConfig = {
    environment,
    enabled: mintEnabled,
    redemptionsEnabled: mintEnabled && bool(process.env.CIRCLE_MINT_REDEMPTIONS_ENABLED),
    apiKey: rawMintKey,
    baseUrl: MINT_BASE_URL[environment],
  };

  return {
    environment,
    wallets,
    mint,
    cpn: {
      enabled: false,
      reason:
        "Circle Payments Network requires an approved originating or beneficiary financial-institution relationship. " +
        "DamFi has not been onboarded to CPN, so NGN and other local fiat payouts remain unavailable.",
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
 * are not enough: an operator must explicitly enable the feature.
 */
export function isCircleWalletsEnabled(): boolean {
  const { wallets } = getCircleConfig();
  return wallets.enabled && Boolean(wallets.apiKey && wallets.entitySecret);
}

export function isCircleMintConfigured(): boolean {
  const { mint } = getCircleConfig();
  return Boolean(mint.enabled && mint.apiKey);
}

/** Safe projection for admin diagnostics; never contains key material. */
export function publicCircleConfig() {
  const config = getCircleConfig();
  return {
    environment: config.environment,
    wallets: {
      enabled: config.wallets.enabled,
      configured: Boolean(config.wallets.apiKey && config.wallets.entitySecret),
      withdrawalsEnabled: config.wallets.withdrawalsEnabled,
      walletSetConfigured: Boolean(config.wallets.walletSetId),
      baseUrl: config.wallets.baseUrl,
    },
    mint: {
      enabled: config.mint.enabled,
      configured: Boolean(config.mint.apiKey),
      redemptionsEnabled: config.mint.redemptionsEnabled,
      baseUrl: config.mint.baseUrl,
    },
    cpn: config.cpn,
  };
}

/** Startup validation. Fails closed on contradictory configuration. */
export function validateCircleEnv(): void {
  const config = getCircleConfig();
  console.info(
    `[damfi] circle environment valid · env=${config.environment} · wallets=${config.wallets.enabled ? "enabled" : "disabled"} · configured=${config.wallets.apiKey && config.wallets.entitySecret ? "yes" : "no"} · mint=${config.mint.enabled ? "enabled" : "disabled"}`,
  );
}
