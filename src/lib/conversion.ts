/**
 * Conversion capability summary.
 *
 * DamFi does not offer customer conversion. Circle Mint cross-currency trades
 * are a business-account treasury product: they move the business's own funds
 * and do not settle an individual customer's DamFi balance. No conversion is
 * exposed to customers.
 */
export const CONVERSION_STATUS = {
  available: false,
  code: "provider_unavailable" as const,
  customerReason: "Conversion isn't available on your account. Contact support if you believe this is a mistake.",
  adminReason:
    "No customer conversion provider is integrated. Circle Mint FX is a business-account product and cannot settle customer ledger balances.",
  requiredProviderAction:
    "A customer-facing conversion product with documented quote, execution and settlement APIs would be required before this feature can be enabled.",
};
