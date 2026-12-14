import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { checkCircleHealth } from "@/lib/circle/health";
import { isExternalProbeAllowed } from "@/lib/circle/config";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/health — authenticated read-only provider probe. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("providers.view");
  if (!isExternalProbeAllowed()) {
    return NextResponse.json(
      {
        error: "External Circle probes are disabled. This is the pre-API readiness phase.",
        code: "external_probes_disabled",
      },
      { status: 409 },
    );
  }
  const checks = await checkCircleHealth();
  return NextResponse.json({ checks });
});
