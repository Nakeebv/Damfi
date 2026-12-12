import { NextResponse } from "next/server";
import { requireAdminApi, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { runNoahReconciliation } from "@/lib/noah/reconcile";

export const dynamic = "force-dynamic";

export const POST = route(async () => {
  const admin = await requireAdminApi();
  const summary = await runNoahReconciliation(100);
  await writeAdminAudit({ actorEmail: admin.email, action: "noah.reconciliation.run", entity: "noah_customer", after: { ...summary } });
  return NextResponse.json({ ok: true, summary });
});
