import { desc } from "drizzle-orm";
import { db } from "@/db";
import { circleReconciliationIssues } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { RunReconciliation } from "../action-button";

export const dynamic = "force-dynamic";

const SEVERITY: Record<string, string> = {
  critical: "border-negative/40 text-negative",
  high: "border-negative/30 text-negative",
  medium: "border-warning/30 text-warning",
  low: "border-[var(--line)] text-ink-muted",
};

export default async function CircleReconciliationPage() {
  await requireAdmin();
  const issues = await db
    .select()
    .from(circleReconciliationIssues)
    .orderBy(desc(circleReconciliationIssues.detectedAt))
    .limit(200);
  const open = issues.filter((issue) => issue.status === "open");

  return (
    <div className="max-w-[92rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Reconciliation</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Reconciliation applies authoritative Circle state to withdrawals and deposits, and records exceptions. It never invents a
        customer credit and never resolves a shortfall automatically.
      </p>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border border-[var(--line)] bg-[var(--surface)] p-4">
        <div>
          <div className="text-[0.875rem] font-semibold text-ink">Run a reconciliation pass</div>
          <p className="mt-1 max-w-[44rem] text-[0.75rem] leading-relaxed text-ink-muted">
            Checks pending withdrawals, confirmed deposits and provider solvency coverage. Requires Circle Wallets to be enabled;
            otherwise it skips without changing state.
          </p>
        </div>
        <RunReconciliation />
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Open exceptions ({open.length})</div>
        {open.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[76rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Detected", "Severity", "Kind", "Entity", "Provider ref", "Detail"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {open.map((issue) => (
                  <tr key={issue.id}>
                    <td className="p-3 text-ink-muted">{issue.detectedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3"><span className={`tag ${SEVERITY[issue.severity] ?? ""}`}>{issue.severity}</span></td>
                    <td className="p-3 font-mono text-[0.625rem]">{issue.kind}</td>
                    <td className="p-3 text-[0.75rem]">{issue.entityType}{issue.entityId ? ` · ${issue.entityId.slice(0, 8)}` : ""}</td>
                    <td className="max-w-[16rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{issue.providerRef ?? "—"}</td>
                    <td className="max-w-[34rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">{issue.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No open exceptions.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recently resolved or ignored</div>
        {issues.filter((issue) => issue.status !== "open").length ? (
          <ul className="divide-y divide-[var(--line)] text-[0.8125rem]">
            {issues.filter((issue) => issue.status !== "open").slice(0, 40).map((issue) => (
              <li key={issue.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="font-mono text-[0.625rem] text-ink-muted">{issue.kind} · {issue.providerRef ?? issue.entityId ?? "—"}</span>
                <span className="text-ink-muted">{issue.status} · {issue.resolvedBy ?? "system"}</span>
              </li>
            ))}
          </ul>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">Nothing resolved yet.</p>}
      </section>
    </div>
  );
}
