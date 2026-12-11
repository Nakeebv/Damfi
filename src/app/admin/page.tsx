import { sql } from "drizzle-orm";
import { db } from "@/db";
import { balances, transactions, users, virtualAccounts, webhookEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getProviderConfig } from "@/lib/env";
import { isNoahLive } from "@/lib/noah";
import { CONVERSION_STATUS } from "@/lib/conversion";

export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requireAdmin();
  const provider = getProviderConfig();
  const [[customers], [accounts], [tx], [pending], [events], [balanceRows]] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(users),
    db.select({ n: sql<number>`count(*)::int` }).from(virtualAccounts),
    db.select({ n: sql<number>`count(*)::int` }).from(transactions),
    db.select({ n: sql<number>`count(*)::int` }).from(transactions).where(sql`${transactions.status} = 'pending'`),
    db.select({ n: sql<number>`count(*)::int` }).from(webhookEvents),
    db.select({ n: sql<number>`count(*)::int` }).from(balances),
  ]);

  return (
    <div className="max-w-[72rem]">
      <div className="eyebrow">Administration</div>
      <h1 className="mt-3 type-h1">Operational overview</h1>
      <p className="mt-3 max-w-[44rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Actual state from the ledger and the configured provider. No demo figures. Provider capability and customer
        eligibility are separate from DamFi enablement.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Customers", customers.n],
          ["Virtual accounts", accounts.n],
          ["Transactions", tx.n],
          ["Pending", pending.n],
          ["Webhook events", events.n],
          ["Asset balances", balanceRows.n],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 amount-lg text-ink">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="eyebrow">Provider</div>
          <dl className="mt-3 divide-y divide-[var(--line)] text-[0.8125rem]">
            {[
              ["Configured", isNoahLive() ? "Yes" : "No"],
              ["Environment", provider.environment],
              ["Signing", provider.signingKey ? "Configured" : "Not configured"],
              ["Base host", provider.baseUrl],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{k}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="eyebrow">Currency conversion</div>
          <p className="mt-3 font-display text-[1.25rem] font-semibold text-ink">PROVIDER_UNAVAILABLE</p>
          <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">{CONVERSION_STATUS.adminReason}</p>
          <p className="mt-3 border-t border-[var(--line)] pt-3 text-[0.75rem] text-ink-muted">{CONVERSION_STATUS.requiredProviderAction}</p>
        </section>
      </div>
    </div>
  );
}
