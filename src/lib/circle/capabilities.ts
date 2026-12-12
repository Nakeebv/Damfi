import {
  getCircleConfig,
  isCircleMintConfigured,
  isCircleWalletMutationsEnabled,
  isCircleWalletsConfigured,
  isCircleWalletsEnabled,
  isCircleWithdrawalsEnabled,
} from "./config";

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
  emergencyDisabled: boolean;
  wallets: CircleProductStatus;
  walletMutations: CircleProductStatus;
  deposits: CircleProductStatus;
  withdrawals: CircleProductStatus;
  gasStation: CircleProductStatus;
  webhooks: CircleProductStatus;
  reconciliation: CircleProductStatus;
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
  const walletsConfigured = isCircleWalletsConfigured();
  const walletsEnabled = isCircleWalletsEnabled();
  const mutationsEnabled = isCircleWalletMutationsEnabled();
  const mintEnabled = isCircleMintConfigured();
  const emergency = config.emergencyDisabled;
  const emergencyReason = emergency ? "Circle operations are stopped by the emergency disable switch." : null;

  return {
    environment: config.environment,
    emergencyDisabled: emergency,
    wallets: status(
      walletsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      walletsEnabled
        ? null
        : emergencyReason ??
            (!walletsConfigured
              ? "Circle Wallets credentials are not configured on this deployment."
              : "Circle Wallets are configured but not enabled by the operator."),
    ),
    walletMutations: status(
      mutationsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      mutationsEnabled
        ? null
        : emergencyReason ??
            (!walletsConfigured
              ? "Circle Wallets credentials are not configured on this deployment."
              : !config.wallets.enabled
                ? "Circle Wallets are not enabled by the operator."
                : !config.wallets.readonlyVerificationPassed
                  ? "Wallet creation is locked until the read-only Circle sandbox verification passes."
                  : "Wallet mutations are unavailable."),
    ),
    deposits: status(
      mutationsEnabled,
      config.wallets.enabled,
      walletsConfigured,
      mutationsEnabled
        ? null
        : emergencyReason ??
            (!walletsConfigured
              ? "Circle Wallets credentials are not configured on this deployment."
              : !config.wallets.enabled
                ? "Circle Wallets are not enabled by the operator."
                : !config.wallets.readonlyVerificationPassed
                  ? "Wallet creation and deposit addresses are locked until the read-only Circle sandbox verification passes."
                  : "Crypto deposit addresses are unavailable."),
    ),
    withdrawals: status(
      isCircleWithdrawalsEnabled(),
      config.wallets.enabled,
      walletsConfigured,
      emergencyReason ??
        (!walletsConfigured
          ? "Circle Wallets credentials are not configured on this deployment."
          : !config.wallets.enabled
            ? "Circle Wallets are not enabled by the operator."
            : !config.wallets.readonlyVerificationPassed
              ? "Crypto withdrawals are locked until the read-only Circle sandbox verification passes."
              : !config.wallets.withdrawalsEnabled
                ? "Crypto withdrawals are disabled by the operator."
                : "Crypto withdrawals are unavailable."),
    ),
    gasStation: status(
      walletsEnabled && config.wallets.gasStationEnabled,
      config.wallets.gasStationEnabled,
      walletsConfigured,
      emergencyReason ??
        (walletsEnabled && !config.wallets.gasStationEnabled
          ? "Gas Station is not acknowledged by the operator; EVM withdrawals need native gas until a policy is active."
          : walletsEnabled
            ? null
            : "Gas Station is unavailable until Circle Wallets is configured and enabled."),
    ),
    webhooks: status(
      walletsConfigured && Boolean(config.webhook.endpoint) && !emergency,
      walletsConfigured,
      walletsConfigured && Boolean(config.webhook.endpoint),
      emergencyReason ??
        (!walletsConfigured
          ? "Webhook verification requires Circle Wallets credentials."
          : !config.webhook.endpoint
            ? "A public webhook endpoint is not configured."
            : null),
    ),
    reconciliation: status(
      walletsConfigured && !emergency,
      walletsConfigured,
      walletsConfigured,
      emergencyReason ??
        (walletsConfigured ? null : "Reconciliation requires Circle Wallets credentials and database mappings."),
    ),
    mintBalances: status(
      mintEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      emergencyReason ?? (mintEnabled ? null : "Circle Mint is not enabled and approved on this deployment."),
    ),
    mintFundingInstructions: status(
      mintEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      emergencyReason ?? (mintEnabled ? null : "Circle Mint funding instructions are unavailable."),
    ),
    mintRedemptions: status(
      mintEnabled && config.mint.redemptionsEnabled,
      config.mint.enabled,
      Boolean(config.mint.apiKey),
      emergencyReason ??
        (mintEnabled && !config.mint.redemptionsEnabled
          ? "Redemptions are disabled until the Circle Mint account and banking instructions are verified."
          : mintEnabled
            ? null
            : "Circle Mint redemptions are not enabled on this deployment."),
    ),
    cpnPayouts: status(false, false, config.cpn.accountApproved, config.cpn.reason),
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
    walletCreation: capabilities.walletMutations.available,
    deposits: capabilities.deposits.available,
    withdrawals: capabilities.withdrawals.available,
    mint: capabilities.mintBalances.available,
    gasStation: capabilities.gasStation.available,
    cpn: capabilities.cpnPayouts.available,
  };
}
