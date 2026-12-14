import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { accountStatements, documentDeliveryEvents, documentGenerationEvents, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-access";
import { AdminAction } from "../circle/action-button";

export const dynamic = "force-dynamic";

export default async function AdminStatementsPage() {
  await requireAdminPage("documents.view");
  const [rows, events, deliveries] = await Promise.all([
    db.select({ statement: accountStatements, email: users.email }).from(accountStatements).leftJoin(users, eq(users.id, accountStatements.userId)).orderBy(desc(accountStatements.generatedAt)).limit(300),
    db.select({ event: documentGenerationEvents, email: users.email }).from(documentGenerationEvents).leftJoin(users, eq(users.id, documentGenerationEvents.userId)).orderBy(desc(documentGenerationEvents.createdAt)).limit(100),
    db.select({ event: documentDeliveryEvents }).from(documentDeliveryEvents).orderBy(desc(documentDeliveryEvents.createdAt)).limit(100),
  ]);
  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Financial operations</div>
      <h1 className="mt-3 type-h1">Account statements</h1>
      <div className="mt-4"><AdminAction label="Recover stale generations" path="/api/admin/documents/recover" confirmText="Mark stale generation records failed without issuing incomplete documents?" /></div>
      <p className="mt-3 max-w-[62rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Generation metadata only. Statements are private to the authenticated customer; admins cannot edit statement contents or
        historical ledger values from this view.
      </p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[86rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Generated", "Customer", "Currency", "Period", "Status", "Entries", "Opening", "Closing", "PDF hash", "Version", "Integrity", "Reference", "Supersession", "PDF", "Action"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map(({ statement, email }) => (
                <tr key={statement.id}>
                  <td className="p-3 text-ink-muted">{statement.generatedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="p-3">{email ?? "—"}</td>
                  <td className="p-3 font-mono">{statement.currency}</td>
                  <td className="p-3 text-[0.6875rem]">{statement.periodStart.toISOString().slice(0, 10)} → {new Date(statement.periodEnd.getTime() - 1).toISOString().slice(0, 10)}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{statement.status}</td>
                  <td className="p-3">{statement.transactionCount}</td>
                  <td className="p-3 font-mono">{Number(statement.openingBalance).toFixed(2)}</td>
                  <td className="p-3 font-mono">{Number(statement.closingBalance).toFixed(2)}</td>
                  <td className="p-3 font-mono text-[0.5625rem] text-ink-muted">{statement.pdfSha256 ? `${statement.pdfSha256.slice(0, 14)}…` : "—"}</td>
                  <td className="p-3 font-mono text-[0.5625rem]">{statement.generationVersion}</td>
                  <td className="p-3 font-mono text-[0.5625rem] text-ink-muted">{statement.integrityHash.slice(0, 14)}…</td>
                  <td className="max-w-[20rem] break-all p-3 font-mono text-[0.5625rem]">{statement.reference}</td>
                  <td className="max-w-[18rem] p-3 text-[0.6875rem]">{statement.supersededBy ? <><div>{statement.supersessionReason}</div><div className="text-ink-muted">{statement.supersededByActor} · {statement.supersededAt?.toISOString().slice(0, 16).replace("T", " ")}</div></> : statement.supersedes ? <span className="text-ink-muted">Replacement of {statement.supersedes.slice(0, 8)}</span> : "—"}</td>
                  <td className="p-3">{statement.pdfDocumentId ? <a className="underline" href={`/api/admin/documents/${statement.pdfDocumentId}`}>PDF</a> : "—"}</td>
                  <td className="p-3">{statement.status === "issued" ? <AdminAction label="Replace" path={`/api/admin/documents/statements/${statement.id}/supersede`} confirmText="Create a new statement reference and retain the previous document?" reasonPrompt="Reason for statement replacement" variant="outline" /> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No customer statement has been generated.</p> : null}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Generation events</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[72rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Started", "Customer", "Type", "Status", "Failure", "Duration", "Correlation"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {events.map(({ event, email }) => (
                <tr key={event.id}>
                  <td className="p-3 text-ink-muted">{event.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="p-3">{email ?? "—"}</td>
                  <td className="p-3">{event.documentType}</td>
                  <td className="p-3"><span className={event.status === "succeeded" ? "text-positive" : "text-negative"}>{event.status}</span></td>
                  <td className="p-3 text-[0.6875rem]">{event.failureCategory ?? "—"}{event.diagnostic ? ` · ${event.diagnostic}` : ""}</td>
                  <td className="p-3 font-mono">{event.durationMs} ms</td>
                  <td className="p-3 font-mono text-[0.5625rem]">{event.correlationId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!events.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No generation attempts.</p> : null}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Delivery events</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[52rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Time", "Status", "Reason"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {deliveries.map(({ event }) => <tr key={event.id}><td className="p-3">{event.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td><td className="p-3">{event.status}</td><td className="p-3 text-[0.6875rem]">{event.reason ?? "—"}</td></tr>)}
            </tbody>
          </table>
        </div>
        {!deliveries.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No delivery events.</p> : null}
      </section>
    </div>
  );
}
