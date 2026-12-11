import { getCircleConfig, isCircleMintConfigured, isCircleWalletsEnabled } from "./config";

/**
 * What this deployment can actually do with Circle right now.
 *
 * Credentials being present is not the same as a capability being enabled or
 * verified. These flags drive server-side refusals and the customer-facing
 * unavailable states; they never fabricate a provider response.
 */
export type CircleProductStatus = {
  available: boolean;
  enabled: boolean;
  configured: boolean;
  reason: string | null;
};

export type CircleCapabilities = {
  environment: "sandbox" | "production";
  wallets: CircleProductStatus;
  deposits: CircleProductStatus;
  withdrawals: CircleProductStatus;
  mintBalances: CircleProductStatus;
  mintFundingInstructions: CircleProductStatus;
  mintRedemptions: CircleProductStatus;
  cpnPayouts: CircleProductStatus;
  cctp: CircleProductStatus;
  conversion: CircleProductStatus;
};

function status(available: boolean, enabled: boolean, configured: boolean, reason: string | null): CircleProductStatus {
  return { available, enabled, configured, reason };
}

export function getCircleCapabilities(): CircleCapabilities {
  const config = getCircleConfig();
  const walletsConfigured = Boolean(config.wallets.apiKey && config.wallets.entitySecret);
  const walletsEnabled = isCircleWalletsEnabled();
  const mintEnabled = isCircleMintConfigured();

  return {
    environment: config.environment,
    wallets: status(
      walletsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      walletsEnabled
        ? null
        : !walletsConfigured
          ? "Circle Wallets credentials are not configured on this deployment."
          : "Circle Wallets are configured but not enabled by the operator.",
    ),
    deposits: status(
      walletsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      walletsEnabled
        ? null
        : "Crypto deposit addresses are unavailable until Circle Wallets is configured and enabled.",
    ),
    withdrawals: status(
      walletsEnabled && config.wallets.withdrawalsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      walletsEnabled && !config.wallets.withdrawalsEnabled
        ? "Crypto withdrawals are disabled by the operator."
        : walletsEnabled
          ? null
          : "Crypto withdrawals are unavailable until Circle Wallets is configured and enabled.",
    ),
    mintBalances: status(
      mintEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      mintEnabled ? null : "Circle Mint is not enabled on this deployment.",
    ),
    mintFundingInstructions: status(
      mintEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      mintEnabled ? null : "Circle Mint funding instructions are unavailable.",
    ),
    mintRedemptions: status(
      mintEnabled && config.mint.redemptionsEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      mintEnabled && !config.mint.redemptionsEnabled
        ? "Redemptions are disabled until the Circle Mint account and banking instructions are verified."
        : mintEnabled
          ? null
          : "Circle Mint redemptions are not enabled on this deployment.",
    ),
    cpnPayouts: status(false, false, false, config.cpn.reason),
    cctp: status(
      false,
      false,
      false,
      "Not implemented: DamFi does not offer a cross-chain transfer product. CCTP is not a conversion or payout service.",
    ),
    conversion: status(
      false,
      false,
      false,
      "DamFi does not offer customer conversion. Circle Mint FX is a business-account product and does not settle customer balances.",
    ),
  };
}

/** Safe public projection for customer screens. */
export function publicCircleProductStatus() {
  const capabilities = getCircleCapabilities();
  return {
    environment: capabilities.environment,
    wallets: capabilities.wallets.available,
    deposits: capabilities.deposits.available,
    withdrawals: capabilities.withdrawals.available,
    mint: capabilities.mintBalances.available,
    cpn: capabilities.cpnPayouts.available,
  };
}
