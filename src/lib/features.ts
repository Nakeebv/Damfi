import { eq } from "drizzle-orm";
import { db } from "@/db";
import { featureControls } from "@/db/schema";
import { ApiError } from "@/lib/http";
import { getCapabilities } from "@/lib/capabilities";

export type { FeatureKey, FeatureDefinition } from "@/lib/feature-definitions";
export { FEATURES } from "@/lib/feature-definitions";
import { FEATURES } from "@/lib/feature-definitions";
import type { FeatureKey } from "@/lib/feature-definitions";

export async function getFeatureState(key: FeatureKey) {
  const definition = FEATURES.find((feature) => feature.key === key);
  if (!definition) throw new Error("Unknown feature");
  const [override] = await db.select().from(featureControls).where(eq(featureControls.key, key)).limit(1);
  const enabled = override?.enabled ?? definition.defaultEnabled;
  const maintenance = override?.maintenance ?? false;
  const caps = getCapabilities();
  const providerAvailable = definition.key === "crypto_deposits" ? caps.cryptoDeposits
    : definition.key === "crypto_withdrawals" ? caps.cryptoWithdrawals
    : definition.key === "usd_accounts" || definition.key === "eur_accounts" ? caps.receiving
    : true;
  const available = enabled && !maintenance && providerAvailable;
  const reason = !providerAvailable ? "Required provider capability is unavailable." : override?.reason ?? null;
  return { definition, enabled, maintenance, available, reason, updatedAt: override?.updatedAt ?? null, updatedBy: override?.updatedBy ?? null };
}

export async function requireFeature(key: FeatureKey) {
  const state = await getFeatureState(key);
  if (!state.available) {
    throw new ApiError(503, state.maintenance ? "This feature is temporarily under maintenance." : state.reason ?? "This feature is currently unavailable.");
  }
  return state;
}

export async function listFeatureStates() {
  return Promise.all(FEATURES.map((definition) => getFeatureState(definition.key)));
}
