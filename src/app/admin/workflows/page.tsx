import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { providerQuotes, providerWorkflows, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function WorkflowsPage() {
  await requireAdmin();
  const workflows = await db
    .select({
      id: providerWorkflows.id,
      customer: users.email,
      ruleId: providerWorkflows.ruleId,
      asset: providerWorkflows.cryptoCurrency,
      network: providerWorkflows.network,
      depositAddress: providerWorkflows.depositAddress,
      sourceAddress: providerWorkflows.sourceAddress,
      status: providerWorkflows.status,
      failure: providerWorkflows.failureClassification,
      createdAt: providerWorkflows.createdAt,
      lastSyncedAt: providerWorkflows.lastSyncedAt,
    })
    .from(providerWorkflows)
    .innerJoin(users, eq(users.id, providerWorkflows.userId))
    .orderBy(desc(providerWorkflows.createdAt))
    .limit(100);
  const quotes = await db
    .select({
      id: providerQuotes.id,
      customer: users.email,
      asset: providerQuotes.cryptoCurrency,
      fiatCurrency: providerQuotes.fiatCurrency,
      fiatAmount: providerQuotes.fiatAmount,
      expiry: providerQuotes.expiry,
      status: providerQuotes.status,
    })
    .from(providerQuotes)
    .innerJoin(users, eq(users.id, providerQuotes.userId))
    .orderBy(desc(providerQuotes.createdAt))
    .limit(50);

  return (
    <div className="max-w-[90rem]">
      <div className="eyebrow">Crypto workflows</div>
      <h1 className="mt-3 type-h1">Automated-payout rules and quotes</h1>
      <p className="mt-3 max-w-[50rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Persisted genuine provider records only. Signed quotes are never rendered. A workflow is not active until Noah
        returns a RuleID and generated destination address; empty tables mean no workflow has been created.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Workflows ({workflows.length})</div>
        {workflows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[70rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Customer", "RuleID", "Asset", "Network", "Destination", "Source", "Status", "Failure", "Created"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">{workflows.map((w) => <tr key={w.id}><td className="p-3">{w.customer}</td><td className="p-3 font-mono text-[0.625rem]">{w.ruleId ?? "—"}</td><td className="p-3">{w.asset}</td><td className="p-3">{w.network}</td><td className="max-w-[14rem] break-all p-3 font-mono text-[0.5625rem]">{w.depositAddress ?? "—"}</td><td className="max-w-[12rem] break-all p-3 font-mono text-[0.5625rem]">{w.sourceAddress}</td><td className="p-3">{w.status}</td><td className="p-3 text-[0.75rem] text-ink-muted">{w.failure ?? "—"}</td><td className="p-3 text-ink-muted">{w.createdAt.toISOString()}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No workflow exists. Creation requires a funded prepare FormSessionID and quote; no RuleID or address has been fabricated.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Quotes ({quotes.length})</div>
        {quotes.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Customer", "Asset", "Fiat", "Amount", "Expiry", "Status"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">{quotes.map((q) => <tr key={q.id}><td className="p-3">{q.customer}</td><td className="p-3">{q.asset}</td><td className="p-3">{q.fiatCurrency ?? "—"}</td><td className="p-3 font-mono text-[0.6875rem]">{q.fiatAmount ?? "—"}</td><td className="p-3">{q.expiry.toISOString()}</td><td className="p-3">{q.status}</td></tr>)}</tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No fixed quote has been issued. Provider prepare currently fails at the empty business balance, so no quote is created.</p>}
      </section>
    </div>
  );
}
