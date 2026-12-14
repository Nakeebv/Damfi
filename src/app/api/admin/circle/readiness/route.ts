import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { getCircleReadiness } from "@/lib/circle/readiness-server";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/readiness — local readiness only; no Circle API call. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("system.view");
  const readiness = await getCircleReadiness();
  return NextResponse.json({ readiness });
});
