import { getCircleCapabilities } from "./circle/capabilities";
import { getNoahConfig } from "./noah/config";

/**
 * Capability matrix — the only place that decides whether a money feature can
 * run for real. False means the operation is refused server-side; the customer
 * UI shows a plain unavailable state without exposing integration details.
 *
 * Circle Wallets provides DamFi-owned crypto wallets. It does not provide
 * individual customer USD bank accounts, customer KYC, bill payments, or
 * conversion. Those remain unavailable rather than being fabricated.
 */
export type Capabilities = {
  /** Customer fiat receiving accounts (bank details). Not provided by Circle Wallets. */
  receiving: boolean;
  /** External fiat payouts. CPN is not available to this account. */
  payouts: boolean;
  cryptoWithdrawals: boolean;
  cryptoDeposits: boolean;
  circleWallets: boolean;
  /** No hosted customer KYC provider is integrated after the provider migration. */
  kyc: boolean;
  /** No customer conversion provider is integrated. */
  conversion: boolean;
  /** No bill-payments provider is integrated. */
  bills: boolean;
};

export const UNAVAILABLE_MESSAGE =
  "This feature isn't available on your account. Contact support if you believe this is a mistake.";

export function getCapabilities(): Capabilities {
  const circle = getCircleCapabilities();
  const noahConfig = getNoahConfig();
  const noah = noahConfig.configured;
  return {
    receiving: noah && noahConfig.settlementAddressUsable,
    payouts: noah,
    cryptoWithdrawals: circle.withdrawals.available,
    cryptoDeposits: circle.deposits.available,
    circleWallets: circle.wallets.available,
    kyc: noah,
    conversion: false,
    bills: false,
  };
}
