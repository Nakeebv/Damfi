import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { circleWebhookEvents } from "@/db/schema";
import { requireAdminPermission } from "@/lib/admin-access";
import { route } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/admin/circle/webhooks — receipt/processing state of every event. */
export const GET = route(async () => {
  const { user: _admin } = await requireAdminPermission("webhooks.view");
  const rows = await db
    .select({
      notificationId: circleWebhookEvents.notificationId,
      subscriptionId: circleWebhookEvents.subscriptionId,
      notificationType: circleWebhookEvents.notificationType,
      status: circleWebhookEvents.status,
      attempts: circleWebhookEvents.attempts,
      lastError: circleWebhookEvents.lastError,
      receivedAt: circleWebhookEvents.receivedAt,
      verifiedAt: circleWebhookEvents.verifiedAt,
      processedAt: circleWebhookEvents.processedAt,
      signatureKeyId: circleWebhookEvents.signatureKeyId,
    })
    .from(circleWebhookEvents)
    .orderBy(desc(circleWebhookEvents.receivedAt))
    .limit(200);

  return NextResponse.json({
    items: rows.map((row) => ({
      ...row,
      signatureVerified: Boolean(row.signatureKeyId && row.verifiedAt),
    })),
  });
});
