/**
 * Customer fiat receiving policy.
 *
 * Circle Wallets does not provide individual customer bank accounts. Circle
 * Mint provides business-level funding instructions for Damcospace, not USD or
 * EUR account numbers for customers. Both fiat receiving options are therefore
 * unavailable and are shown as such; no account number is fabricated.
 */
export type ReceivingPolicy = {
  available: false;
  code: "provider_unavailable";
  reason: string;
};

const REASON =
  "Individual USD and EUR receiving accounts aren't available on this account. Contact support if you believe this is a mistake.";

export function receivingPolicy(_country: string | null | undefined, _currency: "USD" | "EUR"): ReceivingPolicy {
  return { available: false, code: "provider_unavailable", reason: REASON };
}

export function receivingPolicies(_country: string | null | undefined): Record<"USD" | "EUR", ReceivingPolicy> {
  return { USD: receivingPolicy(_country, "USD"), EUR: receivingPolicy(_country, "EUR") };
}
