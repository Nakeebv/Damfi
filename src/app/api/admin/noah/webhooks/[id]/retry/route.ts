import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { requireAdminPermission, writeAdminAudit } from "@/lib/admin-access";
import { ApiError, route } from "@/lib/http";
import { processNoahEvent, type NoahEvent } from "@/lib/noah/webhook-processor";

export const dynamic = "force-dynamic";

export const POST = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { user: admin } = await requireAdminPermission("webhooks.retry");
  const { id } = await ctx.params;
  const [row] = await db.select().from(webhookEvents).where(eq(webhookEvents.id, id)).limit(1);
  if (!row) throw new ApiError(404, "Webhook event not found");
  if (row.status === "processed") return NextResponse.json({ ok: true, duplicate: true, status: "processed" });

  await db.update(webhookEvents).set({ status: "received", attempts: row.attempts + 1, lastError: null }).where(eq(webhookEvents.id, id));
  try {
    await processNoahEvent(row.payload as NoahEvent, row.id);
    await db.update(webhookEvents).set({ status: "processed", processedAt: new Date(), lastError: null }).where(eq(webhookEvents.id, id));
    await writeAdminAudit({ actorEmail: admin.email, action: "noah.webhook.retry", entity: "webhook_event", entityId: id, after: { status: "processed" } });
    return NextResponse.json({ ok: true, status: "processed" });
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "Processing failed";
    await db.update(webhookEvents).set({ status: "failed", lastError: detail }).where(eq(webhookEvents.id, id));
    throw new ApiError(500, "Event still failed to process");
  }
});
