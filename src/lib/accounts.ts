import type { virtualAccounts } from "@/db/schema";

type VirtualAccountRow = typeof virtualAccounts.$inferSelect;

/**
 * Customer projection of a virtual account.
 *
 * Internal columns (the demo isolation flag, payment-method id and provider
 * virtual-account id) stay server-side. The browser only receives the details
 * a customer is allowed to see and copy.
 */
export function publicAccount(a: VirtualAccountRow) {
  return {
    id: a.id,
    currency: a.currency,
    rail: a.rail,
    accountNumber: a.accountNumber,
    bankCode: a.bankCode,
    bankName: a.bankName,
    holderName: a.holderName,
    bankAddress: a.bankAddress,
    related: a.related,
    provider: a.provider,
    status: a.status,
  };
}
