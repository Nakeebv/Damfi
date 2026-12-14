export type FeatureKey =
  | "statements" | "receipts" | "crypto_deposits" | "crypto_withdrawals"
  | "blockchain_tracking" | "customer_onboarding" | "usd_accounts" | "eur_accounts";

export type FeatureDefinition = {
  key: FeatureKey;
  label: string;
  description: string;
  configurable: boolean;
  defaultEnabled: boolean;
  dependency: string | null;
  routes: string[];
};

export const FEATURES: FeatureDefinition[] = [
  { key: "statements", label: "Account statements", description: "Customer ledger statement generation and delivery.", configurable: true, defaultEnabled: true, dependency: null, routes: ["/app/statements", "/statements/[id]", "/api/statements", "/api/documents/statements/[id]"] },
  { key: "receipts", label: "Transaction receipts", description: "Immutable fiat and crypto receipt delivery.", configurable: true, defaultEnabled: true, dependency: null, routes: ["/api/documents/receipts/[id]"] },
  { key: "crypto_deposits", label: "Crypto deposits", description: "Circle deposit discovery and chain verification.", configurable: false, defaultEnabled: true, dependency: "Circle deposits capability", routes: ["/app/receive", "/app/wallet"] },
  { key: "crypto_withdrawals", label: "Crypto withdrawals", description: "Treasury-funded Circle withdrawal execution.", configurable: false, defaultEnabled: true, dependency: "Circle withdrawals capability", routes: ["/app/send/onchain", "/api/circle/withdrawals"] },
  { key: "blockchain_tracking", label: "Blockchain tracking", description: "Independent receipt, finality and reorg observation.", configurable: false, defaultEnabled: true, dependency: "RPC provider health", routes: ["/admin/circle/tracking"] },
  { key: "customer_onboarding", label: "Customer onboarding", description: "Account registration and identity verification.", configurable: false, defaultEnabled: true, dependency: "KYC provider", routes: ["/signup", "/login"] },
  { key: "usd_accounts", label: "USD accounts", description: "Customer USD receiving capabilities.", configurable: false, defaultEnabled: false, dependency: "Fiat provider approval", routes: ["/app/receive"] },
  { key: "eur_accounts", label: "EUR accounts", description: "Customer EUR receiving capabilities.", configurable: false, defaultEnabled: false, dependency: "Fiat provider approval", routes: ["/app/receive"] },
];
