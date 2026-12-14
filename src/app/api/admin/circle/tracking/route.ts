import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { runChainTracking } from "@/lib/chains/tracker";

export const dynamic = "force-dynamic";

/** POST /api/admin/circle/tracking — run a chain observation pass now. */
export const POST = route(async () => {
  const { user: admin } = await requireAdminPermission("tracking.run");
  const summary = await runChainTracking(100);
  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.chain_tracking.run",
    entity: "circle_transaction",
    after: { ...summary },
  });
  return NextResponse.json({ ok: true, summary });
});
