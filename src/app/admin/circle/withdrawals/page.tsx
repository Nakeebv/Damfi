import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { users, withdrawalRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { publicWithdrawal } from "@/lib/circle/withdrawals";
import { AdminAction } from "../action-button";

export const dynamic = "force-dynamic";

const STATUS_ORDER = ["awaiting_approval", "approved", "submitting", "submitted", "submission_uncertain"];

export default async function WithdrawalsPage() {
  await requireAdmin();
  const rows = await db
    .select({ withdrawal: withdrawalRequests, email: users.email, name: users.fullName })
    .from(withdrawalRequests)
    .innerJoin(users, eq(users.id, withdrawalRequests.userId))
    .orderBy(desc(withdrawalRequests.requestedAt))
    .limit(300);

  const pending = rows.filter((row) => STATUS_ORDER.includes(row.withdrawal.status));
  const history = rows.filter((row) => !STATUS_ORDER.includes(row.withdrawal.status));

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Withdrawal queue</h1>
      <p className="mt-3 max-w-[52rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Approval and submission are separate privileged actions. Funds are reserved when the customer requests the withdrawal
        and remain reserved until Circle reports a terminal state.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Needs attention ({pending.length})</div>
        {pending.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[78rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Requested", "Customer", "Amount", "Fee", "Network", "Destination", "Status", "Actions"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {pending.map((row) => {
                  const item = publicWithdrawal(row.withdrawal);
                  return (
                    <tr key={item.id} className="align-top">
                      <td className="p-3 text-ink-muted">{item.requestedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                      <td className="p-3">
                        <div className="font-medium text-ink-2">{row.name}</div>
                        <div className="text-[0.6875rem] text-ink-muted">{row.email}</div>
                      </td>
                      <td className="p-3 font-mono text-[0.6875rem]">{item.amount} USDC</td>
                      <td className="p-3 font-mono text-[0.6875rem]">{item.fee}</td>
                      <td className="p-3">{item.network}</td>
                      <td className="max-w-[18rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{item.address}</td>
                      <td className="p-3 font-mono text-[0.625rem] uppercase tracking-[0.06em]">{item.status.replaceAll("_", " ")}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5">
                          {item.status === "awaiting_approval" ? (
                            <>
                              <AdminAction label="Approve" path={`/api/admin/circle/withdrawals/${item.id}`} body={{ action: "approve" }} />
                              <AdminAction label="Reject" variant="ghost" path={`/api/admin/circle/withdrawals/${item.id}`} body={{ action: "reject" }} reasonPrompt="Reason for rejection" />
                            </>
                          ) : null}
                          {item.status === "approved" ? (
                            <AdminAction
                              label="Submit to Circle"
                              path={`/api/admin/circle/withdrawals/${item.id}`}
                              body={{ action: "execute" }}
                              confirmText="Submit this withdrawal to Circle? The reservation is already in place."
                            />
                          ) : null}
                          {item.status === "submitted" || item.status === "submission_uncertain" ? (
                            <AdminAction label="Reconcile" variant="ghost" path={`/api/admin/circle/withdrawals/${item.id}`} body={{ action: "reconcile" }} />
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No withdrawal needs attention.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recent history ({history.length})</div>
        {history.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[64rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Requested", "Customer", "Amount", "Network", "Status", "Circle reference", "Reason"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {history.map((row) => {
                  const item = publicWithdrawal(row.withdrawal);
                  return (
                    <tr key={item.id}>
                      <td className="p-3 text-ink-muted">{item.requestedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                      <td className="p-3">{row.email}</td>
                      <td className="p-3 font-mono text-[0.6875rem]">{item.amount} USDC</td>
                      <td className="p-3">{item.network}</td>
                      <td className="p-3 font-mono text-[0.625rem] uppercase tracking-[0.06em]">{item.status.replaceAll("_", " ")}</td>
                      <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{item.circleTransactionId ?? "—"}</td>
                      <td className="max-w-[20rem] p-3 text-[0.75rem] text-ink-muted">{item.failureDetail ?? item.rejectionReason ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No completed or failed withdrawals.</p>}
      </section>
    </div>
  );
}
