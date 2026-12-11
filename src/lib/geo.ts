// Country helpers. Flags are never used as icons — an ISO code is shown instead.

export function countryName(cc: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(cc.toUpperCase()) ?? cc;
  } catch {
    return cc;
  }
}

export function isoCode(cc: string) {
  return /^[A-Za-z]{2}$/.test(cc) ? cc.toUpperCase() : "—";
}

/**
 * Markets where receiving/payout rails are commonly available through licensed
 * partners. Final availability is always resolved by the provider and by the
 * customer's verification level — this list is marketing context, not a promise.
 */
export const MARKET_FOOTPRINT = [
  "NG", "GH", "KE", "ZA", "GB", "DE", "FR", "US", "CA", "BR", "MX", "IN", "PH", "AE", "SG", "AU",
] as const;
