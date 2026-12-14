import { and, desc, ilike } from "drizzle-orm";
import { db } from "@/db";
import { adminAuditLogs } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ actor?: string; action?: string }> }) {
  await requireAdminPage("audit.view");
  const params = await searchParams;
  const actor = typeof params.actor === "string" ? params.actor.trim() : "";
  const action = typeof params.action === "string" ? params.action.trim() : "";
  const filters = [
    actor ? ilike(adminAuditLogs.actorEmail, `%${actor}%`) : undefined,
    action ? ilike(adminAuditLogs.action, `%${action}%`) : undefined,
  ].filter(Boolean);
  const logs = await db.select().from(adminAuditLogs).where(filters.length ? and(...filters) : undefined).orderBy(desc(adminAuditLogs.createdAt)).limit(300);
  return (
    <div className="max-w-[88rem]">
      <div className="eyebrow">Audit logs</div>
      <h1 className="mt-3 type-h1">Administration changes</h1>
      <p className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Every pricing change records the actor, old and new values, reason and timestamp. Historical transactions are
        never rewritten.
      </p>
      <form method="get" className="mt-6 flex flex-wrap items-end gap-3">
        <label className="text-[0.6875rem] text-ink-muted">Actor<input name="actor" defaultValue={actor} className="mt-1 block h-9 border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem]" /></label>
        <label className="text-[0.6875rem] text-ink-muted">Action<input name="action" defaultValue={action} className="mt-1 block h-9 border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem]" /></label>
        <button className="h-9 border border-[var(--line-strong)] px-3 text-[0.75rem] font-semibold">Filter</button>
      </form>
      <div className="mt-4 overflow-x-auto border border-[var(--line)]">
        <table className="w-full min-w-[58rem] text-left text-[0.8125rem]">
          <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["When", "Actor", "Action", "Entity", "Reason", "Before", "After"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-[var(--line)]">
            {logs.length ? logs.map((l) => (
              <tr key={l.id}>
                <td className="p-3 text-ink-muted">{l.createdAt.toISOString()}</td>
                <td className="p-3">{l.actorEmail}</td>
                <td className="p-3">{l.action}</td>
                <td className="p-3">{l.entity}</td>
                <td className="max-w-[16rem] p-3 text-[0.75rem] text-ink-muted">{l.reason ?? "—"}</td>
                <td className="max-w-[14rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{l.before ? JSON.stringify(l.before) : "—"}</td>
                <td className="max-w-[14rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{l.after ? JSON.stringify(l.after) : "—"}</td>
              </tr>
            )) : <tr><td colSpan={7} className="p-4 text-[0.8125rem] text-ink-muted">No administration changes recorded yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
