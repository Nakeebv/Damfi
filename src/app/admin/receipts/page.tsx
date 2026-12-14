import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { financialDocuments, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/admin-access";
import { AdminAction } from "../circle/action-button";

export const dynamic = "force-dynamic";

export default async function AdminReceiptsPage() {
  await requireAdminPage("documents.view");
  const rows = await db.select({ document: financialDocuments, email: users.email }).from(financialDocuments).leftJoin(users, eq(users.id, financialDocuments.userId)).where(eq(financialDocuments.documentType, "receipt")).orderBy(desc(financialDocuments.createdAt)).limit(300);
  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Financial documents</div>
      <h1 className="mt-3 type-h1">Receipt versions</h1>
      <p className="mt-3 max-w-[64rem] text-[0.9375rem] leading-relaxed text-ink-muted">Issued receipts are immutable. A replacement requires a reason, creates a new version and preserves the prior PDF/hash.</p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[86rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Issued", "Customer", "Transaction", "Version", "Status", "PDF hash", "Previous", "Supersession", "PDF", "Action"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map(({ document, email }) => (
                <tr key={document.id}>
                  <td className="p-3 text-ink-muted">{document.issuedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td className="p-3">{email ?? "—"}</td>
                  <td className="max-w-[16rem] break-all p-3 font-mono text-[0.5625rem]">{document.transactionId}</td>
                  <td className="p-3">{document.version}</td>
                  <td className="p-3"><span className={document.status === "issued" ? "text-positive" : "text-ink-muted"}>{document.status}</span></td>
                  <td className="p-3 font-mono text-[0.5625rem]">{document.sha256.slice(0, 16)}…</td>
                  <td className="p-3 font-mono text-[0.5625rem]">{document.previousDocumentId ? "Linked" : "—"}</td>
                  <td className="max-w-[18rem] p-3 text-[0.6875rem]">{document.supersededBy ? <><div>{document.supersessionReason}</div><div className="text-ink-muted">{document.supersededByActor}</div></> : "—"}</td>
                  <td className="p-3"><a className="underline" href={`/api/admin/documents/${document.id}`}>PDF</a></td>
                  <td className="p-3">{document.status === "issued" ? <AdminAction label="Reissue" path={`/api/admin/documents/receipts/${document.transactionId}/reissue`} confirmText="Create a new immutable receipt version from current transaction facts?" reasonPrompt="Reason for receipt replacement" variant="outline" /> : "Superseded"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length ? <p className="p-4 text-[0.8125rem] text-ink-muted">No issued receipt versions yet. A receipt is persisted on first download.</p> : null}
      </section>
    </div>
  );
}
