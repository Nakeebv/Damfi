import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWallets, users } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getCircleConfig } from "@/lib/circle/config";
import { getWalletBalances, type WalletBalance } from "@/lib/circle/wallets";
import { networkByBlockchain } from "@/lib/circle/catalog";

export const dynamic = "force-dynamic";

type Row = {
  wallet: typeof circleWallets.$inferSelect;
  email: string | null;
  balances: WalletBalance[] | null;
  error: string | null;
};

export default async function CircleLiquidityPage() {
  await requireAdmin();
  const config = getCircleConfig();
  const wallets = await db
    .select({ wallet: circleWallets, email: users.email })
    .from(circleWallets)
    .leftJoin(users, eq(users.id, circleWallets.userId))
    .orderBy(circleWallets.blockchain, circleWallets.createdAt);

  const rows: Row[] = await Promise.all(
    wallets.map(async ({ wallet, email }) => {
      try {
        return { wallet, email, balances: await getWalletBalances(wallet.circleWalletId), error: null };
      } catch {
        return { wallet, email, balances: null, error: "Provider balance unavailable" };
      }
    }),
  );

  const recent = await db
    .select()
    .from(circleTransactions)
    .where(eq(circleTransactions.state, "COMPLETE"))
    .orderBy(desc(circleTransactions.completedAt))
    .limit(10);

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Network liquidity</h1>
      <p className="mt-3 max-w-[60rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Actual provider balances for each wallet. A network is listed as withdrawable only when its source wallet holds at least
        1 USDC. Gas Station status is configuration only; it is not proof of sponsorship.
      </p>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Wallets and balances ({rows.length})</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[86rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>{["Network", "Owner", "Purpose", "Address", "USDC", "Other balances", "Preflight"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {rows.map(({ wallet, email, balances, error }) => {
                const network = networkByBlockchain(wallet.blockchain, config.environment);
                const usdc = balances?.find((b) => b.symbol === "USDC");
                const amount = Number(usdc?.amount ?? 0);
                return (
                  <tr key={wallet.id} className="align-top">
                    <td className="p-3"><div>{network?.label ?? wallet.blockchain}</div><div className="font-mono text-[0.5625rem] text-ink-muted">{wallet.blockchain}</div></td>
                    <td className="p-3 text-[0.75rem]">{email ?? "Treasury"}</td>
                    <td className="p-3 text-[0.75rem]">{wallet.purpose}</td>
                    <td className="max-w-[18rem] break-all p-3 font-mono text-[0.625rem]">{wallet.address}</td>
                    <td className="p-3 font-mono">{error ? "—" : usdc?.amount ?? "0"}</td>
                    <td className="max-w-[16rem] p-3 font-mono text-[0.625rem] text-ink-muted">
                      {error ? error : balances?.filter((b) => b.symbol !== "USDC").map((b) => `${b.symbol ?? b.tokenId.slice(0, 8)} ${b.amount}`).join(" · ") || "—"}
                    </td>
                    <td className="p-3"><span className={amount >= 1 ? "tag border-positive/30 text-positive" : "tag border-warning/30 text-warning"}>{amount >= 1 ? "Withdrawable" : "No liquidity"}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Provider execution settings</div>
        <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
          {[
            ["Withdrawals enabled", config.wallets.withdrawalsEnabled ? "Yes" : "No"],
            ["Gas Station enabled", config.wallets.gasStationEnabled ? "Yes" : "No / unverified"],
            ["Environment", config.environment],
            ["Provider host", config.wallets.baseUrl],
          ].map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-ink-muted">{k}</dt><dd className="font-mono text-[0.6875rem] text-ink-2">{v}</dd></div>)}
        </dl>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Last completed provider transactions ({recent.length})</div>
        {recent.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {recent.map((tx) => (
              <li key={tx.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="font-mono text-[0.625rem]">{tx.blockchain} · {tx.amount} {tx.asset} · {tx.transactionType}</div>
                <div className="max-w-[28rem] break-all text-right font-mono text-[0.5625rem] text-ink-muted">{tx.txHash ?? tx.circleTransactionId}</div>
              </li>
            ))}
          </ul>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No completed provider transaction.</p>}
      </section>
    </div>
  );
}
