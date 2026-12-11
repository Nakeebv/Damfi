import crypto from "node:crypto";

/**
 * Server-side environment contract.
 *
 * Provider selection is server-controlled and validated before the app serves
 * traffic. There is no client input, no request-level endpoint override and no
 * fallback from production to sandbox (or the reverse).
 */

export type ProviderEnvironment = "sandbox" | "production";

export type ProviderConfig = {
  environment: ProviderEnvironment;
  configured: boolean;
  baseUrl: string;
  apiKey: string | null;
  signingKey: string | null;
  webhookPublicKey: string | null;
  settlementAddress: string | null;
  depositNetwork: string;
  depositFeePct: number | null;
};

export type RuntimeConfig = {
  databaseUrl: string;
  appUrl: string;
  cookieSecure: boolean;
  internalEmails: string[];
  provider: ProviderConfig;
};

const EXPECTED_HOST: Record<ProviderEnvironment, string> = {
  sandbox: "api.sandbox.noah.com",
  production: "api.noah.com",
};

const DEFAULT_BASE_URL: Record<ProviderEnvironment, string> = {
  sandbox: "https://api.sandbox.noah.com/v1",
  production: "https://api.noah.com/v1",
};

const clean = (value: string | undefined) => {
  const next = value?.trim();
  return next ? next : null;
};

let cached: RuntimeConfig | null = null;

function readProviderConfig(): ProviderConfig {
  const apiKey = clean(process.env.NOAH_API_KEY);
  const declared = clean(process.env.NOAH_ENV)?.toLowerCase();

  if (declared && declared !== "sandbox" && declared !== "production") {
    throw new Error(`NOAH_ENV must be "sandbox" or "production" (received "${declared}")`);
  }
  if (!declared) {
    if (apiKey) throw new Error("NOAH_ENV must be set when NOAH_API_KEY is configured");
    if (process.env.NODE_ENV === "production") {
      throw new Error("NOAH_ENV is required in a production server");
    }
  }

  const environment: ProviderEnvironment = (declared as ProviderEnvironment | undefined) ?? "sandbox";

  // An API key carries its environment in its published format:
  // apikey_sandbox_… / apikey_prod_…
  if (apiKey) {
    const expectedPrefix = environment === "sandbox" ? "apikey_sandbox_" : "apikey_prod_";
    if (!apiKey.startsWith(expectedPrefix)) {
      throw new Error(`NOAH_API_KEY does not belong to the ${environment} environment`);
    }
  }

  const rawBaseUrl = clean(process.env.NOAH_BASE_URL);
  if (rawBaseUrl) {
    let url: URL;
    try {
      url = new URL(rawBaseUrl);
    } catch {
      throw new Error("NOAH_BASE_URL must be an absolute HTTPS URL");
    }
    const path = url.pathname.replace(/\/$/, "");
    if (url.protocol !== "https:" || url.username || url.password || path !== "/v1") {
      throw new Error("NOAH_BASE_URL must be an HTTPS /v1 URL without credentials");
    }
    if (url.host !== EXPECTED_HOST[environment]) {
      throw new Error(`NOAH_BASE_URL must use ${EXPECTED_HOST[environment]} for the ${environment} environment`);
    }
  }
  const baseUrl = rawBaseUrl?.replace(/\/$/, "") ?? DEFAULT_BASE_URL[environment];

  const rawSigningKey = clean(process.env.NOAH_SIGNING_PRIVATE_KEY)?.replace(/\\n/g, "\n") ?? null;
  if (rawSigningKey) {
    try {
      crypto.createPrivateKey(rawSigningKey);
    } catch {
      throw new Error("NOAH_SIGNING_PRIVATE_KEY is not a valid PEM private key");
    }
  }
  if (environment === "production" && apiKey && !rawSigningKey) {
    throw new Error("NOAH_SIGNING_PRIVATE_KEY is required when a production API key is configured");
  }

  const rawWebhookKey = clean(process.env.NOAH_WEBHOOK_PUBLIC_KEY)?.replace(/\\n/g, "\n") ?? null;
  if (rawWebhookKey) {
    try {
      crypto.createPublicKey(rawWebhookKey);
    } catch {
      throw new Error("NOAH_WEBHOOK_PUBLIC_KEY is not a valid PEM public key");
    }
  }

  const rawFee = clean(process.env.DAMFI_DEPOSIT_FEE_PCT);
  const depositFeePct = rawFee === null ? null : Number(rawFee);
  if (depositFeePct !== null && (!Number.isFinite(depositFeePct) || depositFeePct < 0 || depositFeePct > 100)) {
    throw new Error("DAMFI_DEPOSIT_FEE_PCT must be a number between 0 and 100");
  }

  return {
    environment,
    configured: Boolean(apiKey),
    baseUrl,
    apiKey,
    signingKey: rawSigningKey,
    webhookPublicKey: rawWebhookKey,
    settlementAddress: clean(process.env.NOAH_SETTLEMENT_ADDRESS),
    depositNetwork: clean(process.env.NOAH_DEPOSIT_NETWORK) ?? "Base",
    depositFeePct,
  };
}

function readRuntimeConfig(): RuntimeConfig {
  const databaseUrl = clean(process.env.DATABASE_URL);
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new Error("DATABASE_URL must be a PostgreSQL URL");

  const rawAppUrl = clean(process.env.APP_URL) ?? "http://localhost:3000";
  let appUrl: URL;
  try {
    appUrl = new URL(rawAppUrl);
  } catch {
    throw new Error("APP_URL must be an absolute URL");
  }
  if (appUrl.protocol !== "http:" && appUrl.protocol !== "https:") {
    throw new Error("APP_URL must use HTTP or HTTPS");
  }

  const internalEmails = (clean(process.env.DAMFI_INTERNAL_EMAILS) ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  for (const email of internalEmails) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error("DAMFI_INTERNAL_EMAILS contains an invalid email address");
    }
  }

  return {
    databaseUrl,
    appUrl: appUrl.origin,
    cookieSecure: process.env.COOKIE_SECURE === "true",
    internalEmails,
    provider: readProviderConfig(),
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  cached ??= readRuntimeConfig();
  return cached;
}

export function getProviderConfig(): ProviderConfig {
  return getRuntimeConfig().provider;
}

/** Runs once when the Node.js server starts. Invalid configuration fails closed. */
export function validateRuntimeEnv(): void {
  const config = getRuntimeConfig();
  const provider = config.provider;
  console.info(
    `[damfi] environment valid · provider=${provider.environment} · configured=${provider.configured ? "yes" : "no"} · signing=${provider.signingKey ? "yes" : "no"}`,
  );
  if (process.env.NODE_ENV === "production" && !config.cookieSecure) {
    console.warn("[damfi] COOKIE_SECURE is not true; set it before serving HTTPS traffic");
  }
}
