/**
 * Conversion capability summary after the 2026-12-06 docs audit.
 *
 * These are separate provider products:
 * - bank deposit -> crypto (workflow; currently configured on the USD account)
 * - crypto deposit -> fiat payout (Standard onchain-deposit workflow; blocked by
 *   zero USDC_TEST business balance and therefore no FormSessionID)
 * - direct sell (not the documented path for this Standard-model customer)
 * - internal balance exchange (no documented execution API)
 */
export const CONVERSION_STATUS = {
  available: false,
  code: "mixed" as const,
  customerReason:
    "Conversions are split across provider workflows. Bank-deposit conversion is configured; crypto-to-fiat automated payout is not ready for this account.",
  adminReason:
    "Docs audit: Standard customer. Direct sell is not the documented path. Automated payout workflow requires a payout FormSessionID, which prepare cannot issue because Noah returns 404 Action=get current account balance for USDC_TEST (zero business balance). Bank onramp exists; internal fiat-to-fiat balance exchange has no documented API.",
  requiredProviderAction:
    "Noah account manager must issue test USDC_TEST liquidity (and confirm workflow entitlement) before the Standard automated-payout workflow can be prepared and executed.",
};
