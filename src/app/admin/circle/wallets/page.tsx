import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  circleTransactions,
  circleWalletCreationRequests,
  circleWallets,
  users,
} from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getCircleConfig } from "@/lib/circle/config";
import { networkByBlockchain } from "@/lib/circle/catalog";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  succeeded: "border-positive/30 text-positive",
  pending: "border-warning/30 text-warning",
  failed: "border-negative/30 text-negative",
};

export default async function CircleWalletsAdminPage() {
  await requireAdmin();
  const config = getCircleConfig();
  const [wallets, attempts, providerTransactions, treasury, [deposits]] = await Promise.all([
    db
      .select({ wallet: circleWallets, email: users.email, name: users.fullName })
      .from(circleWallets)
      .leftJoin(users, eq(users.id, circleWallets.userId))
      .where(eq(circleWallets.purpose, "customer"))
      .orderBy(desc(circleWallets.createdAt))
      .limit(300),
    db
      .select({ request: circleWalletCreationRequests, email: users.email, name: users.fullName })
      .from(circleWalletCreationRequests)
      .innerJoin(users, eq(users.id, circleWalletCreationRequests.userId))
      .orderBy(desc(circleWalletCreationRequests.updatedAt))
      .limit(300),
    db
      .select({
        transaction: circleTransactions,
        email: users.email,
      })
      .from(circleTransactions)
      .leftJoin(users, eq(users.id, circleTransactions.userId))
      .leftJoin(circleWallets, eq(circleWallets.id, circleTransactions.walletId))
      .orderBy(desc(circleTransactions.firstSeenAt))
      .limit(100),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(eq(circleWallets.purpose, "treasury")),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(circleTransactions)
      .where(eq(circleTransactions.transactionType, "INBOUND")),
  ]);

  const failed = attempts.filter((row) => row.request.status === "failed");
  const pending = attempts.filter((row) => row.request.status === "pending");

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Customer wallets</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Persisted customer wallet mappings and creation attempts. This page reads local records only; it does not call Circle
        and never renders provider credentials.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["Customer wallets", wallets.length],
          ["Treasury wallets", treasury[0]?.n ?? 0],
          ["Pending creation", pending.length],
          ["Failed creation", failed.length],
          ["Inbound deposits", deposits.n],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 amount-lg text-ink">{value}</div>
          </div>
        ))}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Customer wallets ({wallets.length})</div>
        {wallets.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[76rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Created", "Customer", "Network", "Asset", "Address", "Circle wallet id", "State", "Account"].map((header) => <th key={header} className="p-3 font-medium">{header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {wallets.map(({ wallet, email, name }) => {
                  const network = networkByBlockchain(wallet.blockchain, config.environment);
                  return (
                    <tr key={wallet.id} className="align-top">
                      <td className="p-3 text-ink-muted">{wallet.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                      <td className="p-3">
                        <div className="font-medium text-ink-2">{name ?? "DamFi customer"}</div>
                        <div className="text-[0.6875rem] text-ink-muted">{email ?? "—"}</div>
                      </td>
                      <td className="p-3">
                        <div>{network?.label ?? wallet.blockchain}</div>
                        <div className="font-mono text-[0.5625rem] text-ink-muted">{wallet.blockchain}</div>
                      </td>
                      <td className="p-3 font-mono text-[0.6875rem]">USDC</td>
                      <td className="max-w-[18rem] break-all p-3 font-mono text-[0.625rem] text-ink-2">{wallet.address}</td>
                      <td className="max-w-[16rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{wallet.circleWalletId}</td>
                      <td className="p-3 font-mono text-[0.625rem] uppercase">{wallet.state}</td>
                      <td className="p-3 text-[0.75rem]">{wallet.accountType}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No customer wallet has been created.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Creation attempts ({attempts.length})</div>
        {attempts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[70rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Updated", "Customer", "Network", "Status", "Circle wallet id", "Address", "Error"].map((header) => <th key={header} className="p-3 font-medium">{header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {attempts.map(({ request, email, name }) => (
                  <tr key={request.id} className="align-top">
                    <td className="p-3 text-ink-muted">{request.updatedAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3">
                      <div className="font-medium text-ink-2">{name}</div>
                      <div className="text-[0.6875rem] text-ink-muted">{email}</div>
                    </td>
                    <td className="p-3">
                      <div>{networkByBlockchain(request.blockchain, config.environment)?.label ?? request.network}</div>
                      <div className="font-mono text-[0.5625rem] text-ink-muted">{request.blockchain}</div>
                    </td>
                    <td className="p-3">
                      <span className={`tag ${STATUS_TONE[request.status] ?? ""}`}>{request.status}</span>
                    </td>
                    <td className="max-w-[14rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{request.circleWalletId ?? "—"}</td>
                    <td className="max-w-[16rem] break-all p-3 font-mono text-[0.625rem] text-ink-muted">{request.address ?? "—"}</td>
                    <td className="max-w-[24rem] p-3 text-[0.6875rem] leading-relaxed text-negative">
                      {request.errorCode ? `${request.errorCode}: ${request.errorDetail ?? ""}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No wallet creation attempt has been recorded.</p>}
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Recent provider transactions ({providerTransactions.length})</div>
        {providerTransactions.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[80rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted">
                <tr>{["Seen", "Customer", "Type", "State", "Asset", "Amount", "Network", "Circle reference", "Tx hash"].map((header) => <th key={header} className="p-3 font-medium">{header}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {providerTransactions.map(({ transaction, email }) => (
                  <tr key={transaction.id} className="align-top">
                    <td className="p-3 text-ink-muted">{transaction.firstSeenAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                    <td className="p-3 text-[0.75rem]">{email ?? "Treasury"}</td>
                    <td className="p-3 font-mono text-[0.625rem]">{transaction.transactionType ?? "—"}</td>
                    <td className="p-3 font-mono text-[0.625rem] uppercase">{transaction.state}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{transaction.asset}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{transaction.amount}</td>
                    <td className="p-3">{networkByBlockchain(transaction.blockchain, config.environment)?.label ?? transaction.blockchain}</td>
                    <td className="max-w-[14rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{transaction.circleTransactionId}</td>
                    <td className="max-w-[12rem] break-all p-3 font-mono text-[0.5625rem] text-ink-muted">{transaction.txHash ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No provider transaction has been observed.</p>}
      </section>

      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/admin/circle" className="link-underline text-[0.75rem] font-medium text-ink-2">Circle overview</Link>
        <Link href="/admin/circle/reconciliation" className="link-underline text-[0.75rem] font-medium text-ink-2">Reconciliation</Link>
        <Link href="/admin/circle/webhooks" className="link-underline text-[0.75rem] font-medium text-ink-2">Webhook events</Link>
      </div>
    </div>
  );
}
