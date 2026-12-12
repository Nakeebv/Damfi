import { desc } from "drizzle-orm";
import { db } from "@/db";
import { circleWebhookEvents, circleWebhookSubscriptions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { AdminAction } from "../action-button";

export const dynamic = "force-dynamic";

export default async function WebhooksPage() {
  await requireAdmin();
  const [events, subscriptions] = await Promise.all([
    db
      .select()
      .from(circleWebhookEvents)
      .orderBy(desc(circleWebhookEvents.receivedAt))
      .limit(200),
    db
      .select()
      .from(circleWebhookSubscriptions)
      .orderBy(desc(circleWebhookSubscriptions.createdAt))
      .limit(20),
  ]);

  const counts = events.reduce<Record<string, number>>((acc, event) => {
    acc[event.status] = (acc[event.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="max-w-[92rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Webhook events</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Receipt, verification, persistence and processing are separate states. Only a verified event whose handler committed is
        marked processed. A failed event keeps its original signed payload for a controlled retry.
      </p>

      <div className="mt-8 grid grid-cols-3 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-6">
        {["verified", "processing", "processed", "failed", "ignored", "duplicate"].map((status) => (
          <div key={status} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{status}</div>
            <div className="mt-2 amount-lg text-ink">{counts[status] ?? 0}</div>
          </div>
        ))}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Registered subscriptions ({subscriptions.length})</div>
        {subscriptions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Registered", "Environment", "Endpoint", "Provider id", "Enabled"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {subscriptions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="p-3 text-ink-muted">{sub.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase">{sub.environment}</td>
                    <td className="max-w-[24rem] break-all p-3 font-mono text-[0.625rem]">{sub.endpoint}</td>
                    <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{sub.providerSubscriptionId.slice(0, 8)}…</td>
                    <td className="p-3"><span className={sub.enabled ? "tag border-positive/30 text-positive" : "tag"}>{sub.enabled ? "Enabled" : "Disabled"}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No provider subscription is stored.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recent deliveries ({events.length})</div>
        {events.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[78rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Received", "Type", "Status", "Signature", "Attempts", "Notification id", "Last error", ""].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {events.map((event) => (
                  <tr key={event.notificationId}>
                    <td className="p-3 text-ink-muted">{event.receivedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{event.notificationType}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase tracking-[0.06em]">{event.status}</td>
                    <td className="p-3 text-[0.75rem]">{event.verifiedAt ? "Verified" : "Not verified"}</td>
                    <td className="p-3">{event.attempts}</td>
                    <td className="max-w-[16rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{event.notificationId}</td>
                    <td className="max-w-[22rem] p-3 text-[0.6875rem] text-negative">{event.lastError ?? "—"}</td>
                    <td className="p-3">
                      {event.status === "failed" || event.status === "verified" || event.status === "processing" ? (
                        <AdminAction
                          label="Retry"
                          variant="ghost"
                          path={`/api/admin/circle/webhooks/${event.notificationId}/retry`}
                          body={{}}
                          confirmText="Reprocess this stored event? Processing is idempotent."
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-4 text-[0.8125rem] text-ink-muted">
            No Circle webhook has been received. A local signature test is not provider delivery.
          </p>
        )}
      </section>
    </div>
  );
}
