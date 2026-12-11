import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { circleReconciliationIssues } from "@/db/schema";
import { requireAdminApi, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { runCircleReconciliation } from "@/lib/circle/reconciliation";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/reconciliation — open and recent exceptions. */
export const GET = route(async () => {
  await requireAdminApi();
  const items = await db
    .select()
    .from(circleReconciliationIssues)
    .orderBy(desc(circleReconciliationIssues.detectedAt))
    .limit(200);
  return NextResponse.json({ items });
});

/** POST /api/admin/circle/reconciliation — run a reconciliation pass. */
export const POST = route(async () => {
  const admin = await requireAdminApi();
  const summary = await runCircleReconciliation(admin.email);
  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.reconciliation.run",
    entity: "circle_reconciliation",
    after: { ...summary },
  });
  return NextResponse.json({ ok: true, summary });
});
