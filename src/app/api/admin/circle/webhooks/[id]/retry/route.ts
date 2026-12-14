import { NextResponse } from "next/server";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, route } from "@/lib/http";
import { retryEvent } from "@/lib/circle/webhook-processor";

export const dynamic = "force-dynamic";

/** POST /api/admin/circle/webhooks/[id]/retry — reprocess a stored failed event. */
export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("webhooks.retry");
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Webhook event not found");

  const outcome = await retryEvent(id);
  await writeAdminAudit({
    actorEmail: admin.email,
    action: "circle.webhook.retry",
    entity: "circle_webhook_event",
    entityId: id,
    after: { status: outcome.status },
  });

  return NextResponse.json({ ok: true, outcome });
});
