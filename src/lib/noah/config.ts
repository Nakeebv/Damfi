import crypto from "node:crypto";

/**
 * Noah fiat provider configuration. Separate from Circle and from the core
 * runtime config so a missing fiat credential never breaks crypto startup.
 *
 * Official API: sandbox https://api.sandbox.noah.com/v1, production https://api.noah.com/v1.
 * Auth: X-Api-Key + Api-Signature JWT. No network request is made here.
 */
export type NoahEnvironment = "sandbox" | "production";

export type NoahConfig = {
  environment: NoahEnvironment;
  configured: boolean;
  baseUrl: string;
  apiKey: string | null;
  signingKey: string | null;
  webhookPublicKey: string | null;
  settlementAddress: string | null;
  /** False for the known repository placeholder; never send it to Noah. */
  settlementAddressUsable: boolean;
  /** Operator attestation that Noah confirmed this is a customer fiat-balance product, not an on-ramp. */
  customerFiatAccountsConfirmed: boolean;
  depositNetwork: string;
  depositFeePct: number | null;
};

const EXPECTED_HOST: Record<NoahEnvironment, string> = {
  sandbox: "api.sandbox.noah.com",
  production: "api.noah.com",
};
const DEFAULT_BASE_URL: Record<NoahEnvironment, string> = {
  sandbox: "https://api.sandbox.noah.com/v1",
  production: "https://api.noah.com/v1",
};
const clean = (value: string | undefined) => value?.trim() || null;
let cached: NoahConfig | null = null;

export function readNoahConfig(env: Record<string, string | undefined> = process.env): NoahConfig {
  const apiKey = clean(env.NOAH_API_KEY);
  const declared = clean(env.NOAH_ENV)?.toLowerCase();
  if (declared && declared !== "sandbox" && declared !== "production") {
    throw new Error(`NOAH_ENV must be sandbox or production (received "${declared}")`);
  }
  const environment: NoahEnvironment = (declared as NoahEnvironment | undefined) ?? "sandbox";
  if (apiKey) {
    const prefix = environment === "sandbox" ? "apikey_sandbox_" : "apikey_prod_";
    if (!apiKey.startsWith(prefix)) throw new Error(`NOAH_API_KEY does not belong to the ${environment} environment`);
    if (!declared) throw new Error("NOAH_ENV must be set when NOAH_API_KEY is configured");
  }

  const rawBaseUrl = clean(env.NOAH_BASE_URL);
  if (rawBaseUrl) {
    let url: URL;
    try {
      url = new URL(rawBaseUrl);
    } catch {
      throw new Error("NOAH_BASE_URL must be an absolute HTTPS URL");
    }
    if (url.protocol !== "https:" || url.username || url.password || url.pathname.replace(/\/$/, "") !== "/v1") {
      throw new Error("NOAH_BASE_URL must be an HTTPS /v1 URL without credentials");
    }
    if (url.host !== EXPECTED_HOST[environment]) {
      throw new Error(`NOAH_BASE_URL must use ${EXPECTED_HOST[environment]} for the ${environment} environment`);
    }
  }

  const signingKey = clean(env.NOAH_SIGNING_PRIVATE_KEY)?.replace(/\\n/g, "\n") ?? null;
  if (signingKey) {
    try {
      crypto.createPrivateKey(signingKey);
    } catch {
      throw new Error("NOAH_SIGNING_PRIVATE_KEY is not a valid PEM private key");
    }
  }
  if (environment === "production" && apiKey && !signingKey) {
    throw new Error("NOAH_SIGNING_PRIVATE_KEY is required when a production API key is configured");
  }

  const webhookPublicKey = clean(env.NOAH_WEBHOOK_PUBLIC_KEY)?.replace(/\\n/g, "\n") ?? null;
  if (webhookPublicKey) {
    try {
      crypto.createPublicKey(webhookPublicKey);
    } catch {
      throw new Error("NOAH_WEBHOOK_PUBLIC_KEY is not a valid PEM public key");
    }
  }

  const rawFee = clean(env.DAMFI_DEPOSIT_FEE_PCT);
  const depositFeePct = rawFee === null ? null : Number(rawFee);
  if (depositFeePct !== null && (!Number.isFinite(depositFeePct) || depositFeePct < 0 || depositFeePct > 100)) {
    throw new Error("DAMFI_DEPOSIT_FEE_PCT must be between 0 and 100");
  }

  const settlementAddress = clean(env.NOAH_SETTLEMENT_ADDRESS);
  const placeholderSettlement = /^0x0{36}dead$/i.test(settlementAddress ?? "");

  return {
    environment,
    configured: Boolean(apiKey),
    baseUrl: rawBaseUrl?.replace(/\/$/, "") ?? DEFAULT_BASE_URL[environment],
    apiKey,
    signingKey,
    webhookPublicKey,
    settlementAddress,
    settlementAddressUsable: Boolean(settlementAddress) && !placeholderSettlement,
    customerFiatAccountsConfirmed: env.NOAH_CUSTOMER_FIAT_ACCOUNTS_CONFIRMED === "true",
    depositNetwork: clean(env.NOAH_DEPOSIT_NETWORK) ?? "Base",
    depositFeePct,
  };
}

export function getNoahConfig(): NoahConfig {
  cached ??= readNoahConfig();
  return cached;
}

export function resetNoahConfigForTests(): void {
  cached = null;
}

export function publicNoahConfig() {
  const config = getNoahConfig();
  return {
    environment: config.environment,
    configured: config.configured,
    apiKeyConfigured: Boolean(config.apiKey),
    signingKeyConfigured: Boolean(config.signingKey),
    webhookKeyConfigured: Boolean(config.webhookPublicKey),
    settlementAddressConfigured: config.settlementAddressUsable,
    customerFiatAccountsConfirmed: config.customerFiatAccountsConfirmed,
    depositNetwork: config.depositNetwork,
    baseUrl: config.baseUrl,
  };
}
