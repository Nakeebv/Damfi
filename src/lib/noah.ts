/**
 * Noah Business API client (https://docs.noah.com).
 *
 * - Base URLs: sandbox https://api.sandbox.noah.com/v1 · production https://api.noah.com/v1
 * - Auth: `X-Api-Key` on every request.
 * - Request signing: `Api-Signature` ES384/ES256 JWT (mandatory in production,
 *   optional in sandbox until the API key has a signing public key attached).
 *   Claims: aud, iat, exp, method, path, queryParams?, bodyHash?
 * - Sandbox cryptocurrencies carry a `_TEST` suffix (USDC_TEST, BTC_TEST ...).
 *
 * Server-side only. Never import this from a client component.
 */
import crypto from "node:crypto";
import { getProviderConfig } from "./env";

const provider = getProviderConfig();
export const NOAH_ENV: "sandbox" | "production" = provider.environment;
export const NOAH_BASE_URL = provider.baseUrl;

/** True when a Noah API key is configured. Without it, provider-backed operations stay unavailable. */
export const isNoahLive = () => getProviderConfig().configured;

export type NoahCrypto = "USDC" | "EURC" | "BTC" | "ETH";

const SANDBOX_CRYPTO: Record<NoahCrypto, string> = {
  USDC: "USDC_TEST",
  EURC: "EURC_TEST",
  BTC: "BTC_TEST",
  ETH: "ETH_TEST_SEPOLIA",
};

export function noahCrypto(code: NoahCrypto) {
  return NOAH_ENV === "production" ? code : SANDBOX_CRYPTO[code];
}

const SANDBOX_NETWORK: Record<string, string> = {
  Base: "BaseTestSepolia",
  Bitcoin: "BitcoinTest",
  Celo: "CeloTestSepolia",
  Ethereum: "EthereumTestSepolia",
  FlowEvm: "FlowEvmTest",
  Gnosis: "GnosisTestChiado",
  PolygonPos: "PolygonTestAmoy",
  Solana: "SolanaDevnet",
  OffNetwork: "OffNetwork",
};

export function noahNetwork(network: string) {
  return NOAH_ENV === "production" ? network : (SANDBOX_NETWORK[network] ?? network);
}

export class NoahError extends Error {
  status: number;
  body: unknown;
  correlationId?: string;
  retryable?: boolean;
  constructor(message: string, status: number, body: unknown, meta?: { correlationId?: string; retryable?: boolean }) {
    super(message);
    this.name = "NoahError";
    this.status = status;
    this.body = body;
    this.correlationId = meta?.correlationId;
    this.retryable = meta?.retryable;
  }
}

/**
 * Per-instance circuit breaker for provider availability. It never retries an
 * uncertain financial write: only GET requests are retried, and every write
 * keeps its documented idempotency/nonce contract at the caller.
 */
const CIRCUIT_FAILURE_THRESHOLD = 5;
const CIRCUIT_OPEN_MS = 30_000;
const circuit = { failures: 0, openedAt: 0, probing: false, lastStatus: 0 as number, lastAt: 0 as number };

export function noahCircuitState() {
  const now = Date.now();
  return {
    state: circuit.openedAt && now < circuit.openedAt + CIRCUIT_OPEN_MS ? "open" : circuit.openedAt ? "half-open" : "closed",
    failures: circuit.failures,
    openedAt: circuit.openedAt ? new Date(circuit.openedAt).toISOString() : null,
    lastStatus: circuit.lastStatus,
    lastAt: circuit.lastAt ? new Date(circuit.lastAt).toISOString() : null,
  };
}

function circuitRecordSuccess() {
  circuit.failures = 0;
  circuit.openedAt = 0;
  circuit.probing = false;
}

function circuitRecordFailure(status: number) {
  circuit.failures += 1;
  circuit.lastStatus = status;
  circuit.lastAt = Date.now();
  circuit.probing = false;
  if (circuit.failures >= CIRCUIT_FAILURE_THRESHOLD) circuit.openedAt = Date.now();
}

function circuitBeforeRequest() {
  const now = Date.now();
  if (circuit.openedAt) {
    if (now < circuit.openedAt + CIRCUIT_OPEN_MS) {
      throw new NoahError("Provider circuit is open", 503, null, { retryable: true });
    }
    if (circuit.probing) throw new NoahError("Provider circuit is recovering", 503, null, { retryable: true });
    circuit.probing = true;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const b64url = (input: Buffer | string) =>
  Buffer.from(input).toString("base64url");

function signingKey() {
  return getProviderConfig().signingKey;
}

function buildSignature(
  method: string,
  path: string,
  query: Record<string, string>,
  body?: string,
) {
  const pem = signingKey();
  if (!pem) return null;
  const keyObj = crypto.createPrivateKey(pem);
  const curve = (keyObj.asymmetricKeyDetails as { namedCurve?: string } | undefined)?.namedCurve;
  const is384 = curve !== "prime256v1" && curve !== "P-256";
  const alg = is384 ? "ES384" : "ES256";
  const iat = Math.floor(Date.now() / 1000);
  const payload: Record<string, unknown> = {
    aud: "https://api.noah.com",
    iat,
    exp: iat + 5 * 60,
    method: method.toUpperCase(),
    path,
  };
  if (Object.keys(query).length) payload.queryParams = query;
  if (body) payload.bodyHash = crypto.createHash("sha256").update(body).digest("hex");

  const data = `${b64url(JSON.stringify({ alg, typ: "JWT" }))}.${b64url(JSON.stringify(payload))}`;
  const sig = crypto.sign(is384 ? "sha384" : "sha256", Buffer.from(data), {
    key: keyObj,
    dsaEncoding: "ieee-p1363",
  });
  return `${data}.${b64url(sig)}`;
}

type Opts = { query?: Record<string, string | number | boolean | undefined | null>; body?: unknown };

export async function noah<T = unknown>(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  opts: Opts = {},
): Promise<T> {
  const apiKey = getProviderConfig().apiKey;
  if (!apiKey) throw new NoahError("Provider credentials are not configured", 503, null);

  const correlationId = crypto.randomUUID();
  circuitBeforeRequest();

  const url = new URL(NOAH_BASE_URL + path);
  const query: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v === undefined || v === null || v === "") continue;
    url.searchParams.set(k, String(v));
    query[k] = String(v);
  }
  const bodyStr = opts.body !== undefined ? JSON.stringify(opts.body) : undefined;

  const headers: Record<string, string> = { Accept: "application/json", "X-Api-Key": apiKey };
  if (bodyStr) headers["Content-Type"] = "application/json";
  const signature = buildSignature(method, url.pathname, query, bodyStr);
  if (signature) headers["Api-Signature"] = signature;

  // Only GETs are retried. Financial writes are never automatically retried;
  // their documented nonce/idempotency contract belongs to the calling service.
  const maxAttempts = method === "GET" ? 3 : 1;
  let attempt = 0;

  while (attempt < maxAttempts) {
    attempt += 1;
    const started = Date.now();
    try {
      const res = await fetch(url, {
        method,
        headers,
        body: bodyStr,
        cache: "no-store",
        signal: AbortSignal.timeout(25_000),
      });
      const latencyMs = Date.now() - started;
      const text = await res.text();
      let json: unknown = null;
      if (text) {
        try {
          json = JSON.parse(text);
        } catch {
          json = text;
        }
      }
      if (!res.ok) {
        const j = json as { Detail?: string; Message?: string; Title?: string; Type?: string } | null;
        const msg = (j && (j.Detail || j.Message || j.Title || j.Type)) || res.statusText || "Noah request failed";
        const retryable = res.status >= 500 || res.status === 429;
        if (retryable) {
          circuitRecordFailure(res.status);
          console.error(JSON.stringify({ level: "error", provider: "noah", correlationId, method, path, status: res.status, latencyMs, retryable }));
          if (attempt < maxAttempts) {
            await sleep(Math.min(2_000, 200 * 2 ** attempt) + Math.floor(Math.random() * 100));
            continue;
          }
        } else {
          // The provider is reachable; a 4xx is request/resource-specific.
          circuitRecordSuccess();
        }
        throw new NoahError(String(msg), res.status, json, { correlationId, retryable });
      }
      circuitRecordSuccess();
      return json as T;
    } catch (error) {
      if (error instanceof NoahError) throw error;
      circuitRecordFailure(0);
      console.error(JSON.stringify({ level: "error", provider: "noah", correlationId, method, path, status: 0, latencyMs: Date.now() - started, retryable: true, cause: error instanceof Error ? error.name : "request failed" }));
      if (attempt < maxAttempts) {
        await sleep(Math.min(2_000, 200 * 2 ** attempt) + Math.floor(Math.random() * 100));
        continue;
      }
      throw new NoahError("Provider request timed out or was unreachable", 503, null, { correlationId, retryable: true });
    }
  }
  throw new NoahError("Provider request failed", 503, null, { correlationId, retryable: true });
}

/* ------------------------------------------------------------------ */
/* Typed endpoint helpers (see docs/api map in /docs)                  */
/* ------------------------------------------------------------------ */

export type NoahAddress = {
  Street: string;
  Street2?: string;
  City: string;
  PostCode: string;
  State: string;
  Country: string;
};

export type NoahVirtualAccount = {
  PaymentMethodID: string;
  PaymentMethodType: string;
  AccountNumber: string;
  AccountHolderName?: string;
  BankCode?: string;
  BankName?: string;
  BankAddress?: NoahAddress;
  VirtualAccountID: string;
  Network: string;
  CryptoCurrency: string;
  RelatedPaymentMethods?: {
    PaymentMethodType: string;
    Details?: { AccountNumber?: string; BankCode?: string };
  }[];
};

export const noahApi = {
  /** GET /balances */
  balances: () => noah<{ Items: { CryptoCurrency: string; Available: string; Total: string }[] }>("GET", "/balances"),

  /** GET /customers/{CustomerID} */
  customer: (id: string) =>
    noah<{
      CustomerID?: string;
      Verifications?: {
        Status?: string;
        EntityVerifications?: { Model?: string; Status?: string; Entity?: string }[];
      };
    }>("GET", `/customers/${id}`),

  /** POST /onboarding/{CustomerID} (Standard model, hosted KYC) */
  onboarding: (id: string, body: Record<string, unknown>) =>
    noah<{ HostedURL: string; OnboardingStatus?: string }>("POST", `/onboarding/${id}`, { body }),

  /** POST /workflows/bank-deposit-to-onchain-address (creates a virtual bank account) */
  bankDepositWorkflow: (body: Record<string, unknown>) =>
    noah<NoahVirtualAccount>("POST", "/workflows/bank-deposit-to-onchain-address", { body }),

  /** GET /channels/sell/countries */
  sellCountries: (customerId?: string) =>
    noah<Record<string, string[]>>("GET", "/channels/sell/countries", { query: { CustomerID: customerId } }),

  /** GET /channels/sell */
  sellChannels: (query: Record<string, string | undefined>) =>
    noah<{ Items: Record<string, any>[] }>("GET", "/channels/sell", { query }),

  /** GET /channels/{ChannelID}/form */
  channelForm: (channelId: string, customerId?: string) =>
    noah<{ FormSchema?: Record<string, unknown> }>("GET", `/channels/${channelId}/form`, {
      query: { CustomerID: customerId },
    }),

  /** POST /transactions/sell/prepare */
  prepareSell: (body: Record<string, unknown>) =>
    noah<Record<string, any>>("POST", "/transactions/sell/prepare", { body }),

  /** POST /transactions/sell */
  createSell: (body: Record<string, unknown>) =>
    noah<{ Transaction: { ID: string; Status: string } }>("POST", "/transactions/sell", { body }),

  /** POST /workflows/onchain-deposit-to-payment-method (Standard automated payout) */
  onchainDepositWorkflow: (body: Record<string, unknown>) =>
    noah<{
      RuleID?: string;
      SourceAddress?: string;
      Conditions?: { DestinationAddress?: { Address?: string }; Network?: string; CryptoCurrency?: string }[];
    }>("POST", "/workflows/onchain-deposit-to-payment-method", { body }),

  /** POST /transactions/withdraw */
  withdraw: (body: Record<string, unknown>) =>
    noah<{ Transaction: { ID: string; Status: string; PublicID?: string } }>("POST", "/transactions/withdraw", { body }),
};