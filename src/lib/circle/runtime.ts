import { getCircleConfig, isCircleWalletsEnabled, isCircleMintConfigured } from "./config";
import { createCircleClient, type CircleClient, type CircleFetch } from "./client";
import { CircleError, CircleNotConfiguredError } from "./errors";

/**
 * Per-process Circle clients.
 *
 * Tests can install a fake fetch here; production refuses the override so a
 * runtime mistake cannot silently redirect financial traffic.
 */
let fetchOverride: CircleFetch | null = null;

export function setCircleFetchForTesting(fetchImpl: CircleFetch | null) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("A Circle transport override is not permitted in production");
  }
  fetchOverride = fetchImpl;
}

export function isCircleFetchOverridden(): boolean {
  return fetchOverride !== null;
}

export function walletsClient(): CircleClient {
  const config = getCircleConfig();
  if (!config.wallets.apiKey) throw new CircleNotConfiguredError("Circle Wallets credentials are not configured");
  return createCircleClient({
    apiKey: config.wallets.apiKey,
    baseUrl: config.wallets.baseUrl,
    product: "wallets",
    timeoutMs: config.operational.requestTimeoutMs,
    retryAttempts: config.operational.getRetryAttempts,
    fetchImpl: fetchOverride ?? undefined,
  });
}

export function mintClient(): CircleClient {
  const config = getCircleConfig();
  if (!config.mint.apiKey) throw new CircleNotConfiguredError("Circle Mint credentials are not configured");
  return createCircleClient({
    apiKey: config.mint.apiKey,
    baseUrl: config.mint.baseUrl,
    product: "mint",
    timeoutMs: config.operational.requestTimeoutMs,
    retryAttempts: config.operational.getRetryAttempts,
    fetchImpl: fetchOverride ?? undefined,
  });
}

export function assertWalletsEnabled(): void {
  if (!isCircleWalletsEnabled()) {
    throw new CircleNotConfiguredError(
      "Circle Wallets are not enabled on this deployment. Configure the Circle credentials and enable the feature.",
    );
  }
}

export function assertMintEnabled(): void {
  if (!isCircleMintConfigured()) {
    throw new CircleNotConfiguredError("Circle Mint is not enabled on this deployment");
  }
}

/** Map transport failures to the existing API error contract. */
export function circleFailure(error: unknown): CircleError {
  if (error instanceof CircleError) return error;
  return new CircleError("Circle request failed", { status: 502, code: "circle_error" });
}
