import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pricingRules } from "@/db/schema";

/**
 * Central DamFi pricing. UI and API routes must call this module; do not embed
 * fee numbers in components.
 *
 * A rule is a percentage plus a flat amount, optionally clamped by min/max fee
 * and min/max transaction amount. A saved rule is versioned; completed
 * transactions retain their own fee snapshot in transaction metadata.
 */
export const PRICING_SERVICES = [
  "ach",
  "fednow",
  "wire_domestic",
  "wire_international",
  "fx_conversion",
  "crypto_conversion",
  "crypto_withdrawal",
] as const;

export type PricingService = (typeof PRICING_SERVICES)[number];

export type PricingRule = {
  service: PricingService;
  currency: string;
  country: string | null;
  pct: number;
  flat: number;
  minFee: number | null;
  maxFee: number | null;
  minAmount: number | null;
  maxAmount: number | null;
  version: number;
  active: boolean;
  effectiveAt: string;
  createdBy: string;
  reason: string;
};

export const SERVICE_LABEL: Record<PricingService, string> = {
  ach: "ACH payout",
  fednow: "FedNow payout",
  wire_domestic: "Domestic wire (Fedwire)",
  wire_international: "International wire (SWIFT)",
  fx_conversion: "Currency conversion",
  crypto_conversion: "Crypto conversion",
  crypto_withdrawal: "Crypto withdrawal",
};

/** Initial DamFi schedule. Numbers are configuration, not provider claims. */
export const DEFAULT_PRICING: Record<PricingService, Omit<PricingRule, "service" | "active" | "effectiveAt" | "createdBy" | "reason">> = {
  ach: { currency: "USD", country: null, pct: 0.8, flat: 0, minFee: 2, maxFee: 10, minAmount: null, maxAmount: null, version: 0 },
  fednow: { currency: "USD", country: null, pct: 0.8, flat: 0, minFee: 2, maxFee: 10, minAmount: null, maxAmount: null, version: 0 },
  wire_domestic: { currency: "USD", country: null, pct: 0, flat: 20, minFee: null, maxFee: null, minAmount: null, maxAmount: null, version: 0 },
  wire_international: { currency: "USD", country: null, pct: 0, flat: 20, minFee: null, maxFee: null, minAmount: null, maxAmount: null, version: 0 },
  fx_conversion: { currency: "USD", country: null, pct: 0.75, flat: 0, minFee: null, maxFee: null, minAmount: null, maxAmount: null, version: 0 },
  crypto_conversion: { currency: "USD", country: null, pct: 1.4, flat: 0, minFee: null, maxFee: null, minAmount: null, maxAmount: null, version: 0 },
  crypto_withdrawal: { currency: "USD", country: null, pct: 3, flat: 0, minFee: null, maxFee: null, minAmount: null, maxAmount: null, version: 0 },
};

/** Bounds enforced by validation and the admin form. */
export const PRICING_BOUNDS: Record<PricingService, { pct: [number, number]; flat: [number, number] }> = {
  ach: { pct: [0, 5], flat: [0, 100] },
  fednow: { pct: [0, 5], flat: [0, 100] },
  wire_domestic: { pct: [0, 5], flat: [0, 100] },
  wire_international: { pct: [0, 5], flat: [0, 100] },
  fx_conversion: { pct: [0.5, 1], flat: [0, 100] },
  crypto_conversion: { pct: [0.8, 2], flat: [0, 100] },
  crypto_withdrawal: { pct: [1.5, 5], flat: [0, 100] },
};

export function validatePricing(input: {
  service: PricingService;
  pct: number;
  flat: number;
  minFee: number | null;
  maxFee: number | null;
}): string | null {
  const bounds = PRICING_BOUNDS[input.service];
  if (!Number.isFinite(input.pct) || input.pct < bounds.pct[0] || input.pct > bounds.pct[1]) {
    return `Percentage must be between ${bounds.pct[0]}% and ${bounds.pct[1]}%`;
  }
  if (!Number.isFinite(input.flat) || input.flat < bounds.flat[0] || input.flat > bounds.flat[1]) {
    return `Flat fee must be between ${bounds.flat[0]} and ${bounds.flat[1]}`;
  }
  if (input.minFee !== null && input.maxFee !== null && input.minFee > input.maxFee) return "Minimum fee cannot exceed maximum fee";
  return null;
}

export function calculateFee(
  rule: Pick<PricingRule, "pct" | "flat" | "minFee" | "maxFee">,
  amount: number,
  opts: { roundTo?: number } = {},
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  const raw = (amount * rule.pct) / 100 + rule.flat;
  let fee = raw;
  if (rule.minFee !== null) fee = Math.max(fee, rule.minFee);
  if (rule.maxFee !== null) fee = Math.min(fee, rule.maxFee);
  const decimals = opts.roundTo ?? 2;
  return Number(fee.toFixed(decimals));
}

/** DB override wins over the initial schedule. Null rows are not invented. */
export async function getActivePricing(): Promise<Record<PricingService, PricingRule>> {
  const rows = await db
    .select()
    .from(pricingRules)
    .where(eq(pricingRules.active, true))
    .orderBy(desc(pricingRules.version), desc(pricingRules.createdAt));
  const out = {} as Record<PricingService, PricingRule>;
  for (const service of PRICING_SERVICES) {
    const row = rows.find((r) => r.service === service);
    if (row) {
      out[service] = {
        service,
        currency: row.currency,
        country: row.country,
        pct: Number(row.pct),
        flat: Number(row.flat),
        minFee: row.minFee === null ? null : Number(row.minFee),
        maxFee: row.maxFee === null ? null : Number(row.maxFee),
        minAmount: row.minAmount === null ? null : Number(row.minAmount),
        maxAmount: row.maxAmount === null ? null : Number(row.maxAmount),
        version: row.version,
        active: row.active,
        effectiveAt: row.effectiveAt.toISOString(),
        createdBy: row.createdBy,
        reason: row.reason,
      };
    } else {
      const d = DEFAULT_PRICING[service];
      out[service] = {
        service,
        ...d,
        active: true,
        effectiveAt: new Date(0).toISOString(),
        createdBy: "system-default",
        reason: "Initial DamFi schedule (not yet saved by an administrator)",
      };
    }
  }
  return out;
}

export async function getPricingHistory(service: PricingService) {
  return db
    .select()
    .from(pricingRules)
    .where(and(eq(pricingRules.service, service)))
    .orderBy(desc(pricingRules.version))
    .limit(20);
}
