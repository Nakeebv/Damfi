import type { AssetCode } from "./assets";

/**
 * Receiving-account eligibility, expressed as a policy rather than a provider
 * call so the UI never offers an account Noah will refuse.
 *
 * Verified against Noah on 2026-12-05: a Nigeria-resident Standard customer
 * received HTTP 403 "no allowed channels for currency and payment method type"
 * when requesting a EUR/SEPA virtual account. USD ACH was issued successfully.
 * Noah's supported-fiat-country documentation defines country-policy limits for
 * virtual accounts. Other countries are allowed to attempt the documented
 * workflow; the provider remains authoritative.
 */
export type ReceivingPolicy = {
  available: boolean;
  code?: "provider_policy_restricted";
  reason?: string;
};

export function receivingPolicy(country: string | null | undefined, currency: "USD" | "EUR"): ReceivingPolicy {
  if (currency === "EUR" && (country ?? "").toUpperCase() === "NG") {
    return {
      available: false,
      code: "provider_policy_restricted",
      reason: "EUR receiving accounts are not available for customers resident in Nigeria.",
    };
  }
  return { available: true };
}

export function receivingPolicies(country: string | null | undefined): Record<"USD" | "EUR", ReceivingPolicy> {
  return { USD: receivingPolicy(country, "USD"), EUR: receivingPolicy(country, "EUR") };
}

export type ReceivingCurrency = Extract<AssetCode, "USD" | "EUR">;
