import { desc } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { AdminAction } from "../../circle/action-button";

export const dynamic = "force-dynamic";

export default async function NoahWebhooksPage() {
  await requireAdmin();
  const events = await db.select().from(webhookEvents).orderBy(desc(webhookEvents.receivedAt)).limit(200);
  const counts = events.reduce<Record<string, number>>((acc, event) => {
    acc[event.status] = (acc[event.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="max-w-[92rem]">
      <div className="eyebrow">Fiat operations</div>
      <h1 className="mt-3 type-h1">Noah webhooks</h1>
      <p className="mt-3 max-w-[58rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Signed events are stored before financial processing. Failed events retain their payload for an audited retry; an
        accepted HTTP response is not a customer credit.
      </p>
      <div className="mt-6 grid grid-cols-3 gap-px border border-[var(--line)] bg-[var(--line)]">
        {["received", "processed", "failed"].map((status) => (
          <div key={status} className="bg-[var(--surface)] p-4"><div className="eyebrow">{status}</div><div className="mt-2 amount-lg">{counts[status] ?? 0}</div></div>
        ))}
      </div>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Deliveries ({events.length})</div>
        {events.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[80rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Received", "Type", "Status", "Attempts", "Last error", "Event id", ""].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {events.map((event) => (
                  <tr key={event.id}>
                    <td className="p-3 text-ink-muted">{event.receivedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{event.type}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase">{event.status}</td>
                    <td className="p-3">{event.attempts}</td>
                    <td className="max-w-[26rem] p-3 text-[0.6875rem] text-negative">{event.lastError ?? "—"}</td>
                    <td className="max-w-[30rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{event.id}</td>
                    <td className="p-3">{event.status !== "processed" ? <AdminAction label="Retry" variant="ghost" path={`/api/admin/noah/webhooks/${encodeURIComponent(event.id)}/retry`} body={{}} /> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No Noah webhook has been received.</p>}
      </section>
    </div>
  );
}
