import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions, users, webhookEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function ReconciliationPage() {
  await requireAdmin();
  const pending = await db
    .select({
      id: transactions.id,
      email: users.email,
      kind: transactions.kind,
      asset: transactions.asset,
      amount: transactions.amount,
      status: transactions.status,
      title: transactions.title,
      provider: transactions.provider,
      circleRef: transactions.circleRef,
      createdAt: transactions.createdAt,
    })
    .from(transactions)
    .innerJoin(users, eq(users.id, transactions.userId))
    .where(sql`${transactions.status} = 'pending'`)
    .orderBy(desc(transactions.createdAt))
    .limit(50);
  const events = await db.select().from(webhookEvents).orderBy(desc(webhookEvents.createdAt)).limit(20);

  return (
    <div className="max-w-[88rem]">
      <div className="eyebrow">Reconciliation</div>
      <h1 className="mt-3 type-h1">Pending transactions and provider events</h1>
      <p className="mt-3 max-w-[48rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Nothing here is auto-resolved. A pending transaction only becomes completed when the verified Circle lifecycle
        establishes settlement; a webhook alone is not a balance edit. Use Circle reconciliation for provider exceptions.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Pending ({pending.length})</div>
        {pending.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[58rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Created", "Customer", "Type", "Amount", "Circle ref", "DamFi status"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {pending.map((t) => (
                  <tr key={t.id}>
                    <td className="p-3 text-ink-muted">{t.createdAt.toISOString()}</td>
                    <td className="p-3">{t.email}</td>
                    <td className="p-3">{t.kind}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{t.amount} {t.asset}</td>
                    <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{t.circleRef ?? "—"}</td>
                    <td className="p-3">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No pending ledger transactions.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Latest webhook events ({events.length})</div>
        {events.length ? (
          <ul className="divide-y divide-[var(--line)] text-[0.8125rem]">
            {events.map((e) => (
              <li key={e.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-mono text-[0.625rem] text-ink-muted">{e.id}</span>
                <span className="text-ink-muted">{e.createdAt.toISOString()}</span>
              </li>
            ))}
          </ul>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No provider webhook has been received. A local signature test is not provider delivery.</p>}
      </section>
    </div>
  );
}
