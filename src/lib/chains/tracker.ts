import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWallets, type circleTransactions as circleTransactionsType } from "@/db/schema";
import { parseDecimal } from "@/lib/decimal";
import { getCircleConfig } from "@/lib/circle/config";
import { chainNetworkByBlockchain } from "./config";
import { ChainProviderError, decodeTransferLog, evmProvider, FailoverEvmProvider, type EvmProvider, type EvmReceipt } from "./evm";
import { solanaProvider } from "./solana";
import { evmChainState, solanaChainState } from "./confirmation";

type CircleTxRow = typeof circleTransactionsType.$inferSelect;

function now() {
  return new Date();
}

function formatWei(gasUsed: string | null, gasPrice: string | null): string | null {
  if (!gasUsed || !gasPrice) return null;
  try {
    return (BigInt(gasUsed) * BigInt(gasPrice)).toString();
  } catch {
    return null;
  }
}

async function walletAddress(row: CircleTxRow): Promise<string | null> {
  const [wallet] = await db.select({ address: circleWallets.address }).from(circleWallets).where(eq(circleWallets.id, row.walletId)).limit(1);
  return wallet?.address ?? null;
}

function matchingTransfer(receipt: EvmReceipt, row: CircleTxRow, networkToken: string, wallet: string | null) {
  const dest = row.transactionType === "INBOUND" ? wallet : row.destinationAddress;
  if (!dest) return null;
  const expected = parseDecimal(row.amount) / 10n ** 12n;
  return receipt.logs
    .map(decodeTransferLog)
    .filter((transfer): transfer is NonNullable<typeof transfer> => Boolean(transfer))
    .find((transfer) =>
      transfer &&
      transfer.tokenAddress === networkToken.toLowerCase() &&
      transfer.to === dest.toLowerCase() &&
      BigInt(transfer.amountRaw) === expected,
    ) ?? null;
}

async function refreshEvm(row: CircleTxRow, network: ReturnType<typeof chainNetworkByBlockchain>): Promise<void> {
  if (!network || !row.txHash) return;
  const provider = evmProvider(network);
  const checkedAt = now();
  try {
    const actualChainId = await provider.chainId();
    if (actualChainId !== network.chainId) throw new ChainProviderError(`Chain id mismatch: expected ${network.chainId}, received ${actualChainId}`, false);
    const [latest, receipt, tx] = await Promise.all([
      provider.blockNumber(),
      provider.receipt(row.txHash),
      provider.transaction(row.txHash),
    ]);
    if (!receipt) {
      const wasIncluded = row.chainBlockNumber !== null || row.chainState === "included" || row.chainState === "confirming" || row.chainFinalized;
      await db.update(circleTransactions).set({
        chainState: wasIncluded ? "reorged" : "pending",
        chainFinalized: false,
        chainFailureReason: wasIncluded ? "Previously included block is no longer canonical." : null,
        chainLastCheckedAt: checkedAt,
        chainObservedAt: checkedAt,
        chainRequiredConfirmations: network.requiredConfirmations,
        chainEvidence: { provider: provider.name, txFound: Boolean(tx), latestBlock: latest },
      }).where(eq(circleTransactions.id, row.id));
      return;
    }

    if (row.chainBlockHash && row.chainBlockHash !== receipt.blockHash) {
      await db.update(circleTransactions).set({
        chainState: "reorged",
        chainFinalized: false,
        chainFailureReason: "Block hash changed; transaction was reorganized.",
        chainBlockNumber: receipt.blockNumber,
        chainBlockHash: receipt.blockHash,
        chainConfirmations: 0,
        chainLastCheckedAt: checkedAt,
        chainObservedAt: checkedAt,
        chainEvidence: { provider: provider.name, previousBlockHash: row.chainBlockHash, newBlockHash: receipt.blockHash },
      }).where(eq(circleTransactions.id, row.id));
      return;
    }

    const failed = receipt.status === "failed";
    const chain = evmChainState({ latest, included: receipt.blockNumber, required: network.requiredConfirmations, failed });
    const confirmations = chain.confirmations;
    const finalized = chain.finalized;
    const transfer = matchingTransfer(receipt, row, network.usdcAddress, await walletAddress(row));
    await db.update(circleTransactions).set({
      chainState: chain.state,
      chainBlockNumber: receipt.blockNumber,
      chainBlockHash: receipt.blockHash,
      chainConfirmations: confirmations,
      chainRequiredConfirmations: network.requiredConfirmations,
      chainFinalized: !failed && finalized,
      chainFailureReason: failed ? "Transaction reverted on-chain." : null,
      chainGasUsed: receipt.gasUsed,
      chainFee: formatWei(receipt.gasUsed, receipt.effectiveGasPrice),
      chainLogIndex: transfer?.logIndex ?? null,
      chainLastCheckedAt: checkedAt,
      chainObservedAt: checkedAt,
      chainEvidence: {
        provider: provider instanceof FailoverEvmProvider ? provider.lastProvider : provider.name,
        txStatus: receipt.status,
        latestBlock: latest,
        blockNumber: receipt.blockNumber,
        blockHash: receipt.blockHash,
        from: tx?.from ?? null,
        to: tx?.to ?? null,
        matchedTransfer: transfer ? { from: transfer.from, to: transfer.to, amountRaw: transfer.amountRaw } : null,
      },
    }).where(eq(circleTransactions.id, row.id));
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "chain lookup failed";
    await db.update(circleTransactions).set({
      chainFailureReason: detail,
      chainLastCheckedAt: checkedAt,
      chainEvidence: { provider: provider instanceof FailoverEvmProvider ? provider.lastProvider : provider.name, error: detail, retryable: error instanceof ChainProviderError ? error.retryable : true },
    }).where(eq(circleTransactions.id, row.id));
  }
}

async function refreshSolana(row: CircleTxRow, network: ReturnType<typeof chainNetworkByBlockchain>): Promise<void> {
  if (!network || !row.txHash) return;
  const provider = solanaProvider(network);
  const checkedAt = now();
  try {
    const [latest, status, transaction] = await Promise.all([
      provider.slot(),
      provider.getStatus(row.txHash),
      provider.getTransaction(row.txHash),
    ]);
    if (!status && !transaction) {
      const wasIncluded = row.chainSlot !== null || row.chainState === "included" || row.chainState === "confirming" || row.chainFinalized;
      await db.update(circleTransactions).set({
        chainState: wasIncluded ? "reorged" : "pending",
        chainFinalized: false,
        chainFailureReason: wasIncluded ? "Previously observed signature is no longer available." : null,
        chainLastCheckedAt: checkedAt,
        chainObservedAt: checkedAt,
        chainEvidence: { provider: provider.name, latestSlot: latest },
      }).where(eq(circleTransactions.id, row.id));
      return;
    }
    const commitment = status?.commitment ?? transaction?.commitment ?? "processed";
    const failed = transaction?.success === false;
    const finalized = commitment === "finalized";
    const chainState = solanaChainState(commitment, failed);
    const wallet = await walletAddress(row);
    const destination = row.transactionType === "INBOUND" ? wallet : row.destinationAddress;
    const transfer = transaction?.tokenTransfers.find((item) => item.mint === network.usdcAddress && item.to === destination);
    await db.update(circleTransactions).set({
      chainState,
      chainSlot: status?.slot ?? transaction?.slot ?? null,
      chainCommitment: commitment,
      chainFinalized: !failed && finalized,
      chainConfirmations: null,
      chainRequiredConfirmations: null,
      chainFailureReason: failed ? transaction?.error ?? "Solana transaction failed" : null,
      chainLastCheckedAt: checkedAt,
      chainObservedAt: checkedAt,
      chainLogIndex: null,
      chainEvidence: {
        provider: provider.name,
        latestSlot: latest,
        commitment,
        success: transaction?.success ?? null,
        matchedTransfer: transfer ?? null,
      },
    }).where(eq(circleTransactions.id, row.id));
  } catch (error) {
    const detail = error instanceof Error ? error.message.slice(0, 500) : "chain lookup failed";
    await db.update(circleTransactions).set({
      chainFailureReason: detail,
      chainLastCheckedAt: checkedAt,
      chainEvidence: { provider: provider.name, error: detail },
    }).where(eq(circleTransactions.id, row.id));
  }
}

export async function refreshChainTransaction(row: CircleTxRow): Promise<void> {
  if (!row.txHash) return;
  const config = getCircleConfig();
  const network = chainNetworkByBlockchain(row.blockchain, config.environment);
  if (!network) {
    await db.update(circleTransactions).set({ chainFailureReason: "No chain provider configured", chainLastCheckedAt: now() }).where(eq(circleTransactions.id, row.id));
    return;
  }
  if (network.kind === "solana") return refreshSolana(row, network);
  return refreshEvm(row, network);
}

export type ChainTrackingSummary = { checked: number; finalized: number; failed: number; errors: number; skipped: boolean };

/**
 * Durable, cross-instance polling pass. A database advisory lock prevents
 * overlapping runs. Finalized rows are skipped permanently.
 */
export async function runChainTracking(limit = 100): Promise<ChainTrackingSummary> {
  const lock = (await db.execute(sql`select pg_try_advisory_lock(hashtext('damfi-chain-tracker')) as locked`)) as unknown as { rows: { locked: boolean }[] };
  if (!lock.rows[0]?.locked) return { checked: 0, finalized: 0, failed: 0, errors: 0, skipped: true };
  try {
    const stale = new Date(Date.now() - 30_000);
    const rows = await db
      .select()
      .from(circleTransactions)
      .where(
        and(
          sql`${circleTransactions.txHash} is not null`,
          eq(circleTransactions.chainFinalized, false),
          or(isNull(circleTransactions.chainLastCheckedAt), sql`${circleTransactions.chainLastCheckedAt} < ${stale}`),
        ),
      )
      .orderBy(asc(circleTransactions.chainLastCheckedAt))
      .limit(limit);
    let finalized = 0;
    let failed = 0;
    let errors = 0;
    for (const row of rows) {
      await refreshChainTransaction(row);
      const [after] = await db.select({ state: circleTransactions.chainState, error: circleTransactions.chainFailureReason }).from(circleTransactions).where(eq(circleTransactions.id, row.id)).limit(1);
      if (after?.state === "finalized") finalized += 1;
      if (after?.state === "failed") failed += 1;
      if (after?.error) errors += 1;
    }
    return { checked: rows.length, finalized, failed, errors, skipped: false };
  } finally {
    await db.execute(sql`select pg_advisory_unlock(hashtext('damfi-chain-tracker'))`);
  }
}

export type ChainView = {
  state: string | null;
  blockNumber: number | null;
  blockHash: string | null;
  confirmations: number | null;
  requiredConfirmations: number | null;
  finalized: boolean;
  commitment: string | null;
  slot: number | null;
  logIndex: number | null;
  gasUsed: string | null;
  fee: string | null;
  failureReason: string | null;
  lastCheckedAt: Date | null;
  observedAt: Date | null;
};

export function publicChainView(row: CircleTxRow): ChainView {
  return {
    state: row.chainState,
    blockNumber: row.chainBlockNumber ?? null,
    blockHash: row.chainBlockHash ?? null,
    confirmations: row.chainConfirmations ?? null,
    requiredConfirmations: row.chainRequiredConfirmations ?? null,
    finalized: row.chainFinalized,
    commitment: row.chainCommitment ?? null,
    slot: row.chainSlot ?? null,
    logIndex: row.chainLogIndex ?? null,
    gasUsed: row.chainGasUsed ?? null,
    fee: row.chainFee ?? null,
    failureReason: row.chainFailureReason ?? null,
    lastCheckedAt: row.chainLastCheckedAt ?? null,
    observedAt: row.chainObservedAt ?? null,
  };
}
