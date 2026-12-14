import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import { FEATURES, getFeatureState, type FeatureKey } from "@/lib/features";
import { db } from "@/db";
import { featureControls } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export const POST = route(async (req: Request, ctx: { params: Promise<{ key: string }> }) => {
  const { user: admin } = await requireAdminPermission("features.manage");
  const { key } = await ctx.params;
  const definition = FEATURES.find((feature) => feature.key === key);
  if (!definition) throw new ApiError(404, "Feature not found");
  if (!definition.configurable) throw new ApiError(409, "This feature is provider-managed and cannot be toggled here");
  const body = await readJson(req);
  const enabled = Boolean(body.enabled);
  const maintenance = Boolean(body.maintenance);
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";
  if (reason.length < 5) throw new ApiError(400, "A reason of at least five characters is required");
  const before = await getFeatureState(definition.key as FeatureKey);
  await db.insert(featureControls).values({ key: definition.key, enabled, maintenance, reason, updatedBy: admin.email }).onConflictDoUpdate({
    target: featureControls.key,
    set: { enabled, maintenance, reason, updatedBy: admin.email, updatedAt: new Date() },
  });
  await writeAdminAudit({
    actorEmail: admin.email, action: "feature.update", entity: "feature", entityId: definition.key,
    before: { enabled: before.enabled, maintenance: before.maintenance, reason: before.reason },
    after: { enabled, maintenance, reason }, reason,
  });
  const state = await getFeatureState(definition.key as FeatureKey);
  return NextResponse.json({ ok: true, state });
});
