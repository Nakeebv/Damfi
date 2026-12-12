import { desc } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { AdminAction } from "../action-button";

export const dynamic = "force-dynamic";

export default async function CircleTrackingPage() {
  await requireAdmin();
  const rows = await db
    .select()
    .from(circleTransactions)
    .orderBy(desc(circleTransactions.firstSeenAt))
    .limit(200);

  return (
    <div className="max-w-[100rem]">
      <div className="eyebrow">Circle operations</div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <h1 className="type-h1">Blockchain tracking</h1>
        <AdminAction label="Run chain lookup" path="/api/admin/circle/tracking" body={{}} />
      </div>
      <p className="mt-3 max-w-[64rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Chain observations are stored separately from Circle provider state. Confirmations are calculated from the actual
        inclusion block and current chain height. Finalized rows stop polling. Provider errors remain visible without
        overwriting the last observation.
      </p>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Observed transactions ({rows.length})</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[110rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>{["Network", "Direction", "Amount", "Source", "Destination", "Circle state", "Chain state", "Block / slot", "Confirmations", "Gas used", "Fee (wei)", "Finality", "Hash", "Last lookup", "Error"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map((row) => (
                <tr key={row.id} className="align-top">
                  <td className="p-3"><div>{row.blockchain}</div><div className="font-mono text-[0.5625rem] text-ink-muted">{row.transactionType ?? "—"}</div></td>
                  <td className="p-3">{row.transactionType ?? "—"}</td>
                  <td className="p-3 font-mono">{row.amount} {row.asset}</td>
                  <td className="max-w-[13rem] break-all p-3 font-mono text-[0.5625rem]">{row.sourceAddress ?? "—"}</td>
                  <td className="max-w-[13rem] break-all p-3 font-mono text-[0.5625rem]">{row.destinationAddress ?? "—"}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.state}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.chainState ?? "not tracked"}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.chainBlockNumber ?? row.chainSlot ?? "—"}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.chainConfirmations ?? row.chainCommitment ?? "—"}{row.chainRequiredConfirmations ? ` / ${row.chainRequiredConfirmations}` : ""}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.chainGasUsed ?? "—"}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{row.chainFee ?? "—"}</td>
                  <td className="p-3">{row.chainFinalized ? <span className="tag border-positive/30 text-positive">Finalized</span> : <span className="tag border-warning/30 text-warning">Pending</span>}</td>
                  <td className="max-w-[17rem] break-all p-3 font-mono text-[0.5625rem]">{row.txHash ?? "—"}</td>
                  <td className="p-3 text-[0.6875rem] text-ink-muted">{row.chainLastCheckedAt?.toISOString().slice(0, 19).replace("T", " ") ?? "—"}</td>
                  <td className="max-w-[22rem] p-3 text-[0.6875rem] text-negative">{row.chainFailureReason ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
