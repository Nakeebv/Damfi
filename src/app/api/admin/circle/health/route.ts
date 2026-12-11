import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { checkCircleHealth } from "@/lib/circle/health";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/health — authenticated read-only provider probe. */
export const GET = route(async () => {
  await requireAdminApi();
  const checks = await checkCircleHealth();
  return NextResponse.json({ checks });
});
