import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { getCircleReadiness } from "@/lib/circle/readiness-server";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/readiness — local readiness only; no Circle API call. */
export const GET = route(async () => {
  await requireAdminApi();
  const readiness = await getCircleReadiness();
  return NextResponse.json({ readiness });
});
