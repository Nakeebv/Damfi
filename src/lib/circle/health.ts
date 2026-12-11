import { getCircleCapabilities } from "./capabilities";
import { getCircleConfig, isExternalProbeAllowed } from "./config";
import { walletsClient, mintClient } from "./runtime";
import { CircleError } from "./errors";

/** Read-only provider diagnostics. Never returns or logs credentials. */
export type HealthCheck = {
  product: "wallets" | "mint";
  configured: boolean;
  enabled: boolean;
  ok: boolean | null;
  status: number | null;
  latencyMs: number | null;
  detail: string | null;
  checkedAt: string;
};

export async function checkCircleHealth(): Promise<HealthCheck[]> {
  getCircleConfig();
  const capabilities = getCircleCapabilities();
  const results: HealthCheck[] = [];
  const probesAllowed = isExternalProbeAllowed();

  const wallets: HealthCheck = {
    product: "wallets",
    configured: capabilities.wallets.configured,
    enabled: capabilities.wallets.enabled,
    ok: null,
    status: null,
    latencyMs: null,
    detail: capabilities.wallets.reason,
    checkedAt: new Date().toISOString(),
  };
  if (capabilities.wallets.configured && probesAllowed) {
    const started = Date.now();
    try {
      // A minimal authenticated read. Listing wallets does not mutate state.
      await walletsClient().get("/v1/w3s/wallets", { query: { pageSize: 1 } });
      wallets.ok = true;
      wallets.status = 200;
    } catch (error) {
      wallets.ok = false;
      wallets.status = error instanceof CircleError ? error.status : null;
      wallets.detail = error instanceof CircleError ? error.code : "request failed";
    } finally {
      wallets.latencyMs = Date.now() - started;
    }
  }
  if (!probesAllowed && capabilities.wallets.configured) {
    wallets.detail = "External probes disabled by configuration";
  }
  results.push(wallets);

  const mint: HealthCheck = {
    product: "mint",
    configured: capabilities.mintBalances.configured,
    enabled: capabilities.mintBalances.enabled,
    ok: null,
    status: null,
    latencyMs: null,
    detail: capabilities.mintBalances.reason,
    checkedAt: new Date().toISOString(),
  };
  if (capabilities.mintBalances.configured && probesAllowed) {
    const started = Date.now();
    try {
      await mintClient().get("/v1/configuration");
      mint.ok = true;
      mint.status = 200;
    } catch (error) {
      mint.ok = false;
      mint.status = error instanceof CircleError ? error.status : null;
      mint.detail = error instanceof CircleError ? error.code : "request failed";
    } finally {
      mint.latencyMs = Date.now() - started;
    }
  }
  if (!probesAllowed && capabilities.mintBalances.configured) {
    mint.detail = "External probes disabled by configuration";
  }
  results.push(mint);

  return results;
}

export function circleEnvironmentLabel() {
  const config = getCircleConfig();
  return config.environment === "production" ? "Production (mainnet)" : "Sandbox (testnet)";
}
