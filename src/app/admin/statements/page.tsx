import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { accountStatements, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";

export const dynamic = "force-dynamic";

export default async function AdminStatementsPage() {
  await requireAdmin();
  const rows = await db
    .select({ statement: accountStatements, email: users.email })
    .from(accountStatements)
    .leftJoin(users, eq(users.id, accountStatements.userId))
    .orderBy(desc(accountStatements.generatedAt))
    .limit(300);
  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Financial operations</div>
      <h1 className="mt-3 type-h1">Account statements</h1>
      <p className="mt-3 max-w-[62rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Generation metadata only. Statements are private to the authenticated customer; admins cannot edit statement contents or
        historical ledger values from this view.
      </p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[86rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Generated", "Customer", "Currency", "Period", "Opening", "Closing", "Entries", "Integrity", "Reference"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map(({ statement, email }) => (
                <tr key={statement.id}>
                  <td className="p-3 text-ink-muted">{statement.generatedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="p-3">{email ?? "—"}</td>
                  <td className="p-3 font-mono">{statement.currency}</td>
                  <td className="p-3 text-[0.6875rem]">{statement.periodStart.toISOString().slice(0, 10)} → {new Date(statement.periodEnd.getTime() - 1).toISOString().slice(0, 10)}</td>
                  <td className="p-3 font-mono">{Number(statement.openingBalance).toFixed(2)}</td>
                  <td className="p-3 font-mono">{Number(statement.closingBalance).toFixed(2)}</td>
                  <td className="p-3">{statement.transactionCount}</td>
                  <td className="p-3 font-mono text-[0.5625rem] text-ink-muted">{statement.integrityHash.slice(0, 16)}…</td>
                  <td className="max-w-[20rem] break-all p-3 font-mono text-[0.5625rem]">{statement.reference}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No customer statement has been generated.</p> : null}
      </section>
    </div>
  );
}
