import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { withdrawalRequests } from "@/db/schema";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, readJson, route } from "@/lib/http";
import {
  approveWithdrawal,
  executeWithdrawal,
  publicWithdrawal,
  rejectWithdrawal,
  syncWithdrawal,
} from "@/lib/circle/withdrawals";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/circle/withdrawals/[id] { action, reason? }
 *
 * Approval, submission and reconciliation are separate privileged operations.
 * Every transition is audited; execution is enforced here, not in the UI.
 */
export const POST = route(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("finance.approve");
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Withdrawal request not found");

  const body = await readJson(req);
  const action = body.action;
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 500) : "";

  const [before] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1);
  if (!before) throw new ApiError(404, "Withdrawal request not found");

  let result;
  switch (action) {
    case "approve":
      result = await approveWithdrawal(id, admin.email);
      await writeAdminAudit({
        actorEmail: admin.email,
        action: "circle.withdrawal.approve",
        entity: "withdrawal",
        entityId: id,
        before: { status: before.status },
        after: { status: result.status },
        reason: reason || null,
      });
      break;
    case "reject":
      if (reason.length < 3) throw new ApiError(400, "A rejection reason is required");
      result = await rejectWithdrawal(id, admin.email, reason);
      await writeAdminAudit({
        actorEmail: admin.email,
        action: "circle.withdrawal.reject",
        entity: "withdrawal",
        entityId: id,
        before: { status: before.status },
        after: { status: result.status },
        reason,
      });
      break;
    case "execute":
      result = await executeWithdrawal(id, admin.email);
      await writeAdminAudit({
        actorEmail: admin.email,
        action: "circle.withdrawal.execute",
        entity: "withdrawal",
        entityId: id,
        before: { status: before.status },
        after: { status: result.status, circleTransactionId: result.circleTransactionId },
        reason: reason || null,
      });
      break;
    case "reconcile": {
      const sync = await syncWithdrawal(id);
      result = (await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1))[0];
      await writeAdminAudit({
        actorEmail: admin.email,
        action: "circle.withdrawal.reconcile",
        entity: "withdrawal",
        entityId: id,
        before: { status: before.status },
        after: { status: result.status, sync },
        reason: reason || null,
      });
      break;
    }
    default:
      throw new ApiError(400, "Unknown withdrawal action");
  }

  return NextResponse.json({ ok: true, withdrawal: publicWithdrawal(result) });
});
