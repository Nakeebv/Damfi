import { isNoahLive } from "./noah";

/**
 * Capability matrix — the only place that decides whether a money feature can
 * run for real. False means the operation is refused server-side; the customer
 * UI shows a plain unavailable state without exposing integration details.
 */
export type Capabilities = {
  receiving: boolean;
  payouts: boolean;
  cryptoWithdrawals: boolean;
  kyc: boolean;
  /** No execution-pricing provider is integrated. */
  conversion: boolean;
  /** No bill-payments provider is integrated. */
  bills: boolean;
};

export const UNAVAILABLE_MESSAGE =
  "This feature isn't available on your account. Contact support if you believe this is a mistake.";

export function getCapabilities(): Capabilities {
  const live = isNoahLive();
  return {
    receiving: live,
    payouts: live,
    cryptoWithdrawals: live,
    kyc: live,
    conversion: false,
    bills: false,
  };
}
