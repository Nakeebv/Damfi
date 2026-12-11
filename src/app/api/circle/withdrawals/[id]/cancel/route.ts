import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { ApiError, assertSameOrigin, route } from "@/lib/http";
import { cancelOwnWithdrawal, publicWithdrawal } from "@/lib/circle/withdrawals";
import { writeAdminAudit } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

/** POST /api/circle/withdrawals/[id]/cancel — customer cancellation before submission. */
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  assertSameOrigin(_req);
  const user = await requireUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Withdrawal request not found");

  const cancelled = await cancelOwnWithdrawal(user.id, id);
  await writeAdminAudit({
    actorEmail: user.email,
    action: "circle.withdrawal.customer_cancel",
    entity: "withdrawal",
    entityId: id,
    after: { status: cancelled.status },
    reason: "Customer cancelled before provider submission",
  });

  return NextResponse.json({ ok: true, withdrawal: publicWithdrawal(cancelled) });
});
