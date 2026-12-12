import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ApiError, route } from "@/lib/http";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { getOwnWithdrawal, publicWithdrawal, syncWithdrawal } from "@/lib/circle/withdrawals";
import { circleExplorerUrl, networkByBlockchain } from "@/lib/circle/catalog";
import { getCircleConfig } from "@/lib/circle/config";
import { publicChainView } from "@/lib/chains/tracker";

export const dynamic = "force-dynamic";

/**
 * GET /api/circle/transactions/[id] — authoritative status for one of the
 * customer's withdrawal requests or confirmed deposits. A submitted withdrawal
 * is re-read from Circle; a read failure never changes local state.
 */
export const GET = route(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new ApiError(404, "Transaction not found");

  const withdrawal = await getOwnWithdrawal(user.id, id);
  if (withdrawal) {
    let live: string | null = null;
    if (getCircleCapabilities().withdrawals.available && withdrawal.circleTransactionId) {
      try {
        live = await syncWithdrawal(withdrawal.id);
      } catch {
        live = null;
      }
    }
    const row = live ? (await getOwnWithdrawal(user.id, id)) ?? withdrawal : withdrawal;
    const config = getCircleConfig();
    const network = networkByBlockchain(row.blockchain, config.environment);
    const [provider] = row.circleTransactionId
      ? await db
          .select()
          .from(circleTransactions)
          .where(eq(circleTransactions.circleTransactionId, row.circleTransactionId))
          .limit(1)
      : [];
    return NextResponse.json({
      kind: "withdrawal",
      withdrawal: publicWithdrawal(row),
      providerState: provider?.state ?? null,
      txHash: provider?.txHash ?? null,
      chain: provider ? publicChainView(provider) : null,
      explorerUrl: provider?.txHash && network ? circleExplorerUrl(network.id, provider.txHash) : null,
      reconciled: live,
    });
  }

  const [deposit] = await db
    .select()
    .from(circleTransactions)
    .where(and(eq(circleTransactions.userId, user.id), eq(circleTransactions.transactionId, id)))
    .limit(1);
  if (!deposit) throw new ApiError(404, "Transaction not found");

  const config = getCircleConfig();
  const network = networkByBlockchain(deposit.blockchain, config.environment);
  return NextResponse.json({
    kind: "deposit",
    deposit: {
      id: deposit.transactionId,
      circleTransactionId: deposit.circleTransactionId,
      state: deposit.state,
      blockchain: deposit.blockchain,
      network: network?.id ?? deposit.blockchain,
      amount: deposit.amount,
      txHash: deposit.txHash,
      firstSeenAt: deposit.firstSeenAt,
      completedAt: deposit.completedAt,
    },
    chain: publicChainView(deposit),
    explorerUrl: deposit.txHash && network ? circleExplorerUrl(network.id, deposit.txHash) : null,
  });
});
