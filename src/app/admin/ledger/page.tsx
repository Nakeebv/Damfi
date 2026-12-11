import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries, journals, ledgerAccounts, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function LedgerPage() {
  await requireAdmin();
  const accounts = await db
    .select({
      code: ledgerAccounts.code,
      name: ledgerAccounts.name,
      type: ledgerAccounts.type,
      currency: ledgerAccounts.currency,
      owner: users.email,
      debit: sql<string>`coalesce(sum(${journalEntries.debit}), 0)`,
      credit: sql<string>`coalesce(sum(${journalEntries.credit}), 0)`,
    })
    .from(ledgerAccounts)
    .leftJoin(journalEntries, eq(journalEntries.accountId, ledgerAccounts.id))
    .leftJoin(users, eq(users.id, ledgerAccounts.ownerUserId))
    .groupBy(ledgerAccounts.id, ledgerAccounts.code, ledgerAccounts.name, ledgerAccounts.type, ledgerAccounts.currency, users.email)
    .orderBy(ledgerAccounts.type, ledgerAccounts.code);
  const recent = await db
    .select({ id: journals.id, reference: journals.reference, kind: journals.kind, description: journals.description, status: journals.status, createdAt: journals.createdAt })
    .from(journals)
    .orderBy(desc(journals.createdAt))
    .limit(20);

  return (
    <div className="max-w-[90rem]">
      <div className="eyebrow">Ledger</div>
      <h1 className="mt-3 type-h1">Double-entry journal</h1>
      <p className="mt-3 max-w-[48rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Chart of accounts and append-only journals. Liability balances are customer balances; system accounts are not
        customer funds. Every journal must balance per currency before the database accepts the commit.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Chart of accounts</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Code", "Name", "Type", "Currency", "Owner", "Debits", "Credits", "Balance"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {accounts.map((a) => {
                const balance = Number(a.credit) - Number(a.debit);
                return (
                  <tr key={a.code}>
                    <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{a.code}</td>
                    <td className="p-3 text-ink-2">{a.name}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase">{a.type}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{a.currency}</td>
                    <td className="p-3 text-ink-muted">{a.owner ?? "system"}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{Number(a.debit).toFixed(2)}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{Number(a.credit).toFixed(2)}</td>
                    <td className="p-3 font-mono text-[0.6875rem] font-semibold">{balance.toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recent journals</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Reference", "Kind", "Description", "Status", "Posted"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {recent.map((j) => (
                <tr key={j.id}>
                  <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{j.reference}</td>
                  <td className="p-3">{j.kind}</td>
                  <td className="p-3 text-ink-muted">{j.description}</td>
                  <td className="p-3 font-mono text-[0.625rem] uppercase">{j.status}</td>
                  <td className="p-3 text-ink-muted">{j.createdAt.toISOString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
