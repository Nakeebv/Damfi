import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { route } from "@/lib/http";
import { recoverStaleStatementGenerations } from "@/lib/documents/service";

export const dynamic = "force-dynamic";

export const POST = route(async () => {
  const { user: admin } = await requireAdminPermission("documents.recover");
  const result = await recoverStaleStatementGenerations(10);
  await writeAdminAudit({ actorEmail: admin.email, action: "document.recover_stale", entity: "statement_generation", after: result, reason: "Stale generation recovery" });
  return NextResponse.json({ ok: true, ...result });
});
