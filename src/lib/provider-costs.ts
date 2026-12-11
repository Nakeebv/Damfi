/**
 * Observed Noah cost inputs. These are evidence, not guesses, and are kept
 * separate from DamFi customer pricing. Channel FeeConfig values below were read
 * from live sandbox channel responses on 2026-12-05; they are not proof of the
 * signed commercial agreement.
 */
export type ProviderCost = {
  provider: "Noah";
  service: string;
  currency: string;
  source: "channel_fee_config" | "commercial_input";
  pct: number | null;
  flat: number | null;
  observedAt: string | null;
  verification: "observed_sandbox" | "unverified_commercial_input";
  note: string;
};

export const PROVIDER_COSTS: ProviderCost[] = [
  {
    provider: "Noah",
    service: "ACH payout (US, customer-specific channel)",
    currency: "USD",
    source: "channel_fee_config",
    pct: 0.03,
    flat: 0,
    observedAt: "2026-12-05",
    verification: "observed_sandbox",
    note: "FeeConfig from GET /channels/sell for the designated customer. A different amount may apply in production.",
  },
  {
    provider: "Noah",
    service: "Fedwire payout (US, customer-specific channel)",
    currency: "USD",
    source: "channel_fee_config",
    pct: 0.03,
    flat: 20,
    observedAt: "2026-12-05",
    verification: "observed_sandbox",
    note: "FeeConfig from the customer-scoped channel. Provider cost only, not DamFi pricing.",
  },
  {
    provider: "Noah",
    service: "SWIFT payout (business-scoped channel only)",
    currency: "USD",
    source: "channel_fee_config",
    pct: 0.15,
    flat: 35,
    observedAt: "2026-12-05",
    verification: "observed_sandbox",
    note: "Business-scoped channel; the designated customer was not eligible. Not used for customer pricing.",
  },
  {
    provider: "Noah",
    service: "Local bank payout (NGN)",
    currency: "NGN",
    source: "channel_fee_config",
    pct: 0.2,
    flat: 0,
    observedAt: "2026-12-05",
    verification: "observed_sandbox",
    note: "Customer-specific BankLocal channel. Prepare failed with provider HTTP 500; cost is not settled.",
  },
  {
    provider: "Noah",
    service: "Reported processing fee (unverified commercial input)",
    currency: "USD",
    source: "commercial_input",
    pct: 0.05,
    flat: 2,
    observedAt: null,
    verification: "unverified_commercial_input",
    note: "Reported by the operator (USD 2 + 0.05%, 1-2 business days). Not confirmed by Noah dashboard/invoice and not applied automatically.",
  },
];
