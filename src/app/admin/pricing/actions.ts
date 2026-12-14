"use server";

import { revalidatePath } from "next/cache";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs, pricingRules } from "@/db/schema";
import { requireAdminPermission } from "@/lib/admin-access";
import { PRICING_SERVICES, validatePricing, type PricingService } from "@/lib/pricing";
import { enforceRateLimit, userKey } from "@/lib/rate-limit";

function num(value: FormDataEntryValue | null): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export async function savePricing(formData: FormData) {
  const { user: admin } = await requireAdminPermission("finance.fees");
  await enforceRateLimit(userKey(admin.id, "admin-pricing"), 20, 60_000);
  const service = String(formData.get("service") ?? "") as PricingService;
  if (!PRICING_SERVICES.includes(service)) throw new Error("Unknown pricing service");

  const pct = num(formData.get("pct")) ?? 0;
  const flat = num(formData.get("flat")) ?? 0;
  const minFee = num(formData.get("minFee"));
  const maxFee = num(formData.get("maxFee"));
  const minAmount = num(formData.get("minAmount"));
  const maxAmount = num(formData.get("maxAmount"));
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  if (!reason) throw new Error("A change reason is required");

  const invalid = validatePricing({ service, pct, flat, minFee, maxFee });
  if (invalid) throw new Error(invalid);
  if (minAmount !== null && maxAmount !== null && minAmount > maxAmount) throw new Error("Minimum amount cannot exceed maximum amount");

  const current = await db
    .select()
    .from(pricingRules)
    .where(and(eq(pricingRules.service, service), eq(pricingRules.active, true)))
    .orderBy(desc(pricingRules.version))
    .limit(1);
  const nextVersion = (current[0]?.version ?? 0) + 1;
  const before = current[0]
    ? { pct: current[0].pct, flat: current[0].flat, minFee: current[0].minFee, maxFee: current[0].maxFee, version: current[0].version }
    : null;

  await db.transaction(async (tx) => {
    if (current[0]) {
      await tx.update(pricingRules).set({ active: false, replacedAt: new Date() }).where(eq(pricingRules.id, current[0].id));
    }
    const inserted = await tx
      .insert(pricingRules)
      .values({
        service,
        currency: "USD",
        pct: String(pct),
        flat: String(flat),
        minFee: minFee === null ? null : String(minFee),
        maxFee: maxFee === null ? null : String(maxFee),
        minAmount: minAmount === null ? null : String(minAmount),
        maxAmount: maxAmount === null ? null : String(maxAmount),
        version: nextVersion,
        active: true,
        createdBy: admin.email,
        reason,
      })
      .returning({ id: pricingRules.id });
    await tx.insert(adminAuditLogs).values({
      actorEmail: admin.email,
      action: "pricing.update",
      entity: "pricing_rule",
      entityId: inserted[0].id,
      before,
      after: { service, pct, flat, minFee, maxFee, minAmount, maxAmount, version: nextVersion },
      reason,
    });
  });

  revalidatePath("/admin/pricing");
  revalidatePath("/admin/audit");
}
