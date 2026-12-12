import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, withdrawalRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getCircleConfig } from "@/lib/circle/config";
import { getTreasuryLiquidity, listTreasuryRegistry } from "@/lib/circle/treasury";
import { networkByBlockchain } from "@/lib/circle/catalog";
import { AdminAction } from "../action-button";
import { RegisterTreasuryForm } from "../treasury-form";

export const dynamic = "force-dynamic";

export default async function CircleLiquidityPage() {
  await requireAdmin();
  const config = getCircleConfig();
  const rows = await listTreasuryRegistry();
  const items = await Promise.all(rows.map(async (treasury) => ({ treasury, liquidity: await getTreasuryLiquidity(treasury) })));
  const recent = await db
    .select()
    .from(circleTransactions)
    .where(eq(circleTransactions.state, "COMPLETE"))
    .orderBy(desc(circleTransactions.completedAt))
    .limit(8);
  const unresolved = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.status, "submission_uncertain"))
    .limit(20);

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Treasury</h1>
      <p className="mt-3 max-w-[62rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Registered DamFi treasury wallets fund customer withdrawals. Balances below are read from Circle; committed exposure is
        the principal of open withdrawals. A treasury must be verified, active and funded on its exact network.
      </p>

      <RegisterTreasuryForm />

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Registered treasuries ({items.length})</div>
        {items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[94rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Network", "Asset", "Address", "Wallet ID", "Status", "Provider balance", "Committed", "Available", "Controls"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {items.map(({ treasury, liquidity }) => (
                  <tr key={treasury.id} className="align-top">
                    <td className="p-3"><div>{networkByBlockchain(treasury.blockchain, config.environment)?.label ?? treasury.network}</div><div className="font-mono text-[0.5625rem] text-ink-muted">{treasury.environment} · {treasury.blockchain}</div></td>
                    <td className="p-3 font-mono">{treasury.asset}</td>
                    <td className="max-w-[17rem] break-all p-3 font-mono text-[0.625rem]">{treasury.address}</td>
                    <td className="max-w-[17rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{treasury.circleWalletId}</td>
                    <td className="p-3"><span className={treasury.status === "active" ? "tag border-positive/30 text-positive" : "tag border-warning/30 text-warning"}>{treasury.status}</span></td>
                    <td className="p-3 font-mono">{liquidity.providerBalance}</td>
                    <td className="p-3 font-mono">{liquidity.committed}</td>
                    <td className="p-3 font-mono">{liquidity.available}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {treasury.status !== "active" ? <AdminAction label="Activate" path="/api/admin/circle/treasury" body={{ action: "status", id: treasury.id, status: "active" }} /> : null}
                        {treasury.status === "active" ? <AdminAction label="Deactivate" path="/api/admin/circle/treasury" body={{ action: "status", id: treasury.id, status: "inactive" }} confirmText="Deactivate this treasury for new withdrawals?" /> : null}
                        {treasury.status !== "restricted" ? <AdminAction label="Restrict" path="/api/admin/circle/treasury" body={{ action: "status", id: treasury.id, status: "restricted" }} /> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No treasury registered. Withdrawals remain unavailable until an existing Circle treasury wallet is registered and activated.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Provider execution</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Withdrawals enabled", config.wallets.withdrawalsEnabled ? "Yes" : "No"],
            ["Gas Station enabled", config.wallets.gasStationEnabled ? "Yes" : "No / unverified"],
            ["Environment", config.environment],
          ].map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="font-mono text-[0.6875rem] text-ink-2">{v}</dd></div>)}
        </dl>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Unresolved executions ({unresolved.length})</div>
        {unresolved.length ? <ul className="divide-y divide-[var(--line)]">{unresolved.map((w) => <li key={w.id} className="flex flex-wrap justify-between gap-2 p-3 text-[0.75rem]"><span>{w.network} · {w.amount} USDC</span><span className="font-mono text-[0.625rem] text-ink-muted">{w.circleTransactionId ?? "no provider id"}</span></li>)}</ul> : <p className="p-4 text-[0.8125rem] text-ink-muted">No uncertain withdrawals.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Last completed provider transactions ({recent.length})</div>
        {recent.length ? <ul className="divide-y divide-[var(--line)]">{recent.map((tx) => <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span className="font-mono text-[0.625rem]">{tx.blockchain} · {tx.amount} {tx.asset} · {tx.transactionType}</span><span className="max-w-[28rem] break-all font-mono text-[0.5625rem] text-ink-muted">{tx.txHash ?? tx.circleTransactionId}</span></li>)}</ul> : <p className="p-4 text-[0.8125rem] text-ink-muted">No completed provider transaction.</p>}
      </section>
    </div>
  );
}
