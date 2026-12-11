import { sql } from "drizzle-orm";
import { db } from "@/db";
import { transactions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getActivePricing, PRICING_SERVICES, SERVICE_LABEL } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function RevenuePage() {
  await requireAdmin();
  const fees = await db
    .select({ kind: transactions.kind, asset: transactions.asset, sum: sql<string>`coalesce(sum(${transactions.fee}), 0)`, n: sql<number>`count(*)::int` })
    .from(transactions)
    .where(sql`${transactions.fee} > 0`)
    .groupBy(transactions.kind, transactions.asset);
  const pricing = await getActivePricing();

  return (
    <div className="max-w-[80rem]">
      <div className="eyebrow">Revenue</div>
      <h1 className="mt-3 type-h1">Customer fees and contribution</h1>
      <p className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Only fees actually recorded on ledger transactions appear here. Provider costs are not posted to the ledger, so
        this page does not label any figure as net profit.
      </p>

      <div className="mt-8 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recorded customer fees</div>
          {fees.length ? (
            <table className="w-full text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr><th className="p-3 font-medium">Service</th><th className="p-3 font-medium">Asset</th><th className="p-3 font-medium">Fees</th><th className="p-3 font-medium">Count</th></tr></thead>
              <tbody className="divide-y divide-[var(--line)]">{fees.map((f) => <tr key={f.kind + f.asset}><td className="p-3">{f.kind}</td><td className="p-3 font-mono text-[0.6875rem]">{f.asset}</td><td className="p-3">{f.sum}</td><td className="p-3">{f.n}</td></tr>)}</tbody>
            </table>
          ) : (
            <p className="p-4 text-[0.8125rem] text-ink-muted">No settled customer fee has been recorded on the ledger yet. Pricing configured here is not revenue until a transaction settles.</p>
          )}
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="eyebrow">Current customer schedule</div>
          <dl className="mt-3 divide-y divide-[var(--line)] text-[0.8125rem]">
            {PRICING_SERVICES.map((s) => (
              <div key={s} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{SERVICE_LABEL[s]}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{pricing[s].pct}% + {pricing[s].flat} {pricing[s].currency}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
