/**
 * Rail capability registry built from actual Noah sandbox observations on
 * 2026-12-05. It records what was observed, not a promise that the rail works.
 * Live channel and quote checks remain authoritative.
 */
export type RailStatus =
  | "customer_channel_found"
  | "not_offered"
  | "business_only"
  | "provider_error"
  | "provider_unavailable"
  | "not_verified";

export const RAIL_CAPABILITIES = [
  {
    rail: "ACH",
    currency: "USD",
    status: "customer_channel_found",
    detail: "Customer-scoped BankAch channel returned. Prepare with the complete documented form returned provider 404.",
    evidence: "GET /channels/sell (CustomerID) 200; POST /transactions/sell/prepare 404",
  },
  {
    rail: "FedNow",
    currency: "USD",
    status: "not_offered",
    detail: "No FedNow channel was returned for the designated customer in the US/USD channel query.",
    evidence: "GET /channels/sell (CustomerID, US, USD) 200 — BankFedwire and BankAch only",
  },
  {
    rail: "Domestic wire / Fedwire",
    currency: "USD",
    status: "customer_channel_found",
    detail: "Customer-scoped BankFedwire channel returned. Execution requires a funded crypto balance and a working quote.",
    evidence: "GET /channels/sell (CustomerID) 200 — BankFedwire",
  },
  {
    rail: "International wire / SWIFT",
    currency: "USD",
    status: "business_only",
    detail: "BankSwift appeared only in the business-scoped result; the designated customer query did not return it.",
    evidence: "GET /channels/sell (business) 200 — BankSwift; customer query omitted",
  },
  {
    rail: "Local bank payout / NGN",
    currency: "NGN",
    status: "provider_error",
    detail: "Customer-scoped BankLocal channel returned; POST /transactions/sell/prepare returned HTTP 500 Unexpected twice.",
    evidence: "GET /channels/sell 200; prepare 500 Instance b0678b94… and 6e74f690…",
  },
  {
    rail: "Currency conversion",
    currency: "multi",
    status: "provider_unavailable",
    detail: "No documented Noah endpoint converts one customer balance into another. /prices is quote-only; /transactions/sell is a payout.",
    evidence: "Current OpenAPI paths and API reference",
  },
  {
    rail: "Crypto withdrawal",
    currency: "multi",
    status: "not_verified",
    detail: "Route and UI exist; no crypto ledger balance was available to submit a live withdrawal.",
    evidence: "USD-only sandbox funding; zero crypto balances",
  },
  {
    rail: "Crypto deposit address",
    currency: "multi",
    status: "provider_unavailable",
    detail: "Noah exposes no customer deposit-address creation endpoint; onchain workflow requires a customer source address.",
    evidence: "Current OpenAPI paths",
  },
] as const;
