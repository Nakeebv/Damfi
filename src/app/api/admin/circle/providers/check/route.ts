import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { runProviderHealthChecks } from "@/lib/chains/health";

export const dynamic = "force-dynamic";

export const POST = route(async () => {
  const { user: admin } = await requireAdminPermission("providers.check");
  const items = await runProviderHealthChecks();
  await writeAdminAudit({ actorEmail: admin.email, action: "circle.chain_providers.health_check", entity: "chain_provider_health", after: { checked: items.length } });
  return NextResponse.json({ ok: true, items });
});
