import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleReconciliationIssues, circleTreasuries, circleTransactions, circleWallets, transactions, withdrawalRequests } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { ApiError } from "@/lib/http";
import { credit, debit, record } from "@/lib/ledger";
import { applyPercent, formatUnits, parseDecimal, toDbFixed8 } from "@/lib/decimal";
import { getActivePricing, type PricingRule } from "@/lib/pricing";
import { getCircleConfig, isCircleWalletMutationsEnabled, isCircleWithdrawalsEnabled } from "./config";
import { circleAssetPrecision, circleNetworkById, circleTokenId, validateCircleAddress } from "./catalog";
import { CircleError, isDefinitiveCircleRejection } from "./errors";
import { assertTreasuryCapacity, getNetworkWithdrawalLiquidity, getTreasuryLiquidity, resolveTreasury } from "./treasury";
import { createTransfer, getTransaction, type CircleTransaction } from "./transactions";
import { releaseCircleWithdrawal, reserveCircleWithdrawal, settleCircleWithdrawal } from "./ledger";
import { evaluateWithdrawalReview } from "./review-policy";

/**
 * Customer withdrawal lifecycle.
 *
 * A request reserves funds, then waits for explicit admin approval. Only the
 * approved executor submits a Circle transaction. Circle submission is not a
 * completed withdrawal: settlement happens on the terminal COMPLETE webhook or
 * reconciliation result, and a definitive failure releases the reservation.
 */

export const WITHDRAWAL_MIN = "1";
export const WITHDRAWAL_MAX = "100000";

function feeFor(rule: PricingRule, amount: bigint): { fee: bigint; feeDb: string } {
  let fee = applyPercent(amount, rule.pct.toFixed(4)) + parseDecimal(rule.flat.toFixed(8));
  if (rule.minFee !== null) {
    const min = parseDecimal(rule.minFee.toFixed(8));
    if (fee < min) fee = min;
  }
  if (rule.maxFee !== null) {
    const max = parseDecimal(rule.maxFee.toFixed(8));
    if (fee > max) fee = max;
  }
  // A fee cannot exceed the principal for a withdrawal request.
  if (fee > amount) fee = amount;
  return { fee, feeDb: toDbFixed8(fee) };
}

export type WithdrawalRequestRow = typeof withdrawalRequests.$inferSelect;

export type CreateWithdrawalInput = {
  user: SessionUser;
  asset: string;
  network: string;
  address: string;
  amount: string;
  idempotencyKey: string;
};

export type WithdrawalLiquidity = {
  network: string;
  label: string;
  available: string;
  withdrawable: boolean;
  reason: string | null;
};

/** Customer-facing network availability from the treasury registry only. */
export async function getWithdrawalLiquidity(networkId: string): Promise<WithdrawalLiquidity> {
  const network = circleNetworkById(networkId);
  if (!network) return { network: networkId, label: networkId, available: "0", withdrawable: false, reason: "Unsupported network." };
  const liquidity = await getNetworkWithdrawalLiquidity(networkId);
  return { network: network.id, label: network.label, ...liquidity };
}

async function recordPreflightFailure(input: {
  userId: string;
  network: ReturnType<typeof circleNetworkById>;
  available: string;
}): Promise<void> {
  if (!input.network) return;
  const providerRef = `withdrawal-preflight:${input.network.id}:${input.userId}`;
  const [existing] = await db
    .select({ id: circleReconciliationIssues.id })
    .from(circleReconciliationIssues)
    .where(and(eq(circleReconciliationIssues.kind, "withdrawal_preflight_unavailable"), eq(circleReconciliationIssues.providerRef, providerRef), eq(circleReconciliationIssues.status, "open")))
    .limit(1);
  if (existing) return;
  await db.insert(circleReconciliationIssues).values({
    environment: getCircleConfig().environment,
    kind: "withdrawal_preflight_unavailable",
    severity: "medium",
    entityType: "customer_network",
    entityId: input.userId,
    providerRef,
    detail: `${input.network.label} treasury has ${input.available} USDC available; no withdrawal was reserved.`,
  });
}

export async function createWithdrawalRequest(input: CreateWithdrawalInput): Promise<{
  withdrawal: WithdrawalRequestRow;
  duplicate: boolean;
}> {
  const config = getCircleConfig();
  if (!isCircleWithdrawalsEnabled()) {
    throw new ApiError(503, "Crypto withdrawals aren't available on this account.", "provider_unavailable");
  }
  if (input.asset !== "USDC") throw new ApiError(400, "Only USDC withdrawals are supported");
  const precision = circleAssetPrecision(input.asset);
  if (!precision.compatible) throw new ApiError(400, precision.reason ?? "This asset's precision is not supported");
  const network = circleNetworkById(input.network);
  if (!network) throw new ApiError(400, "Choose a supported network for USDC");
  if (!validateCircleAddress(network.addressKind, input.address)) {
    throw new ApiError(400, `That doesn't look like a valid ${network.label} address`);
  }
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(input.amount)) {
    throw new ApiError(400, "Enter a USDC amount with at most 6 decimal places");
  }
  const amount = parseDecimal(input.amount);
  if (amount <= 0n) throw new ApiError(400, "Amount must be greater than zero");
  if (amount < parseDecimal(WITHDRAWAL_MIN)) throw new ApiError(400, `The minimum withdrawal is ${WITHDRAWAL_MIN} USDC`);
  if (amount > parseDecimal(WITHDRAWAL_MAX)) throw new ApiError(400, `The maximum withdrawal is ${WITHDRAWAL_MAX} USDC`);

  const idempotencyKey = `withdraw:${input.user.id}:${input.idempotencyKey}`.slice(0, 200);
  const [existing] = await db
    .select()
    .from(withdrawalRequests)
    .where(eq(withdrawalRequests.idempotencyKey, idempotencyKey))
    .limit(1);
  if (existing) {
    if (existing.userId !== input.user.id) throw new ApiError(409, "This idempotency key is already in use");
    return { withdrawal: existing, duplicate: true };
  }

  const blockchain = network.blockchain[config.environment];
  const tokenId = circleTokenId("USDC", network.id, config.environment);
  if (!tokenId) throw new ApiError(500, "This network is not configured for the active Circle environment");

  const pricing = await getActivePricing();
  const { fee, feeDb } = feeFor(pricing.crypto_withdrawal, amount);
  if (pricing.crypto_withdrawal.minAmount !== null && amount < parseDecimal(pricing.crypto_withdrawal.minAmount.toFixed(8))) {
    throw new ApiError(400, `The minimum withdrawal is ${pricing.crypto_withdrawal.minAmount} USDC`);
  }
  if (pricing.crypto_withdrawal.maxAmount !== null && amount > parseDecimal(pricing.crypto_withdrawal.maxAmount.toFixed(8))) {
    throw new ApiError(400, `The maximum withdrawal is ${pricing.crypto_withdrawal.maxAmount} USDC`);
  }

  // One authoritative source: the registered DamFi treasury for this exact
  // environment, blockchain and asset. Customer wallets are never a source.
  const treasury = await resolveTreasury(config.environment, blockchain, "USDC");
  if (!treasury || treasury.tokenId !== tokenId) {
    await recordPreflightFailure({ userId: input.user.id, network, available: "0" }).catch(() => undefined);
    throw new ApiError(409, "Withdrawals on this network are temporarily unavailable.", "treasury_unavailable");
  }

  const amountDb = toDbFixed8(amount);
  const total = toDbFixed8(amount + fee);
  const review = evaluateWithdrawalReview({ user: input.user, network: network.id, amount: amountDb });
  const automatic = !review.required;

  const inserted = await db.transaction(async (tx) => {
    const transferId = crypto.randomUUID();
    const [activeTreasury] = await tx
      .select()
      .from(circleTreasuries)
      .where(and(eq(circleTreasuries.id, treasury.id), eq(circleTreasuries.status, "active")))
      .limit(1);
    if (!activeTreasury) throw new ApiError(409, "Withdrawals on this network are temporarily unavailable.", "treasury_unavailable");
    await assertTreasuryCapacity(tx, activeTreasury, amount);
    await debit(tx, input.user.id, "USDC", total);
    await record(tx, {
      id: transferId,
      userId: input.user.id,
      kind: "withdraw",
      asset: "USDC",
      amount: `-${amountDb}`,
      fee: feeDb,
      status: "pending",
      title: `Withdraw USDC · ${network.label}`,
      counterparty: `${input.address.slice(0, 6)}…${input.address.slice(-4)}`,
      provider: "circle",
      idempotencyKey: input.idempotencyKey,
      meta: {
        provider: "circle",
        network: network.id,
        blockchain,
        address: input.address,
        phase: "reserved",
        source: "treasury",
        treasuryId: treasury.id,
      },
    });

    const { journalId, total: reserved } = await reserveCircleWithdrawal(tx, {
      userId: input.user.id,
      asset: "USDC",
      amount: amountDb,
      fee: feeDb,
      withdrawalId: transferId,
    });
    if (reserved !== total) throw new ApiError(500, "Reservation accounting mismatch");

    const [withdrawal] = await tx
      .insert(withdrawalRequests)
      .values({
        id: transferId,
        userId: input.user.id,
        asset: "USDC",
        network: network.id,
        blockchain,
        destinationAddress: input.address,
        amount: amountDb,
        fee: feeDb,
        total,
        status: automatic ? "approved" : "awaiting_approval",
        idempotencyKey,
        circleWalletRecordId: treasury.walletRecordId,
        treasuryId: treasury.id,
        reviewedBy: automatic ? "system:auto-withdrawal" : null,
        reviewedAt: automatic ? new Date() : null,
        approvedAt: automatic ? new Date() : null,
        metadata: {
          provider: "circle",
          tokenId,
          source: "treasury",
          treasuryId: treasury.id,
          pricingVersion: pricing.crypto_withdrawal.version,
          reserveJournalId: journalId,
          ledgerTransactionId: transferId,
          approvalMode: automatic ? "automatic" : "manual",
          reviewReasons: review.reasons,
          reviewPolicy: review.policy,
        },
      })
      .returning();

    await tx
      .update(transactions)
      .set({ meta: { provider: "circle", network: network.id, blockchain, address: input.address, phase: "reserved", withdrawalId: transferId, reserveJournalId: journalId, source: "treasury", treasuryId: treasury.id, approvalMode: automatic ? "automatic" : "manual", reviewReasons: review.reasons } })
      .where(eq(transactions.id, transferId));

    return withdrawal;
  });

  return { withdrawal: inserted, duplicate: false };
}

export async function approveWithdrawal(id: string, actorEmail: string): Promise<WithdrawalRequestRow> {
  const [row] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1);
  if (!row) throw new ApiError(404, "Withdrawal request not found");
  if (row.status !== "awaiting_approval") throw new ApiError(409, "This request is not awaiting approval");

  const [updated] = await db
    .update(withdrawalRequests)
    .set({ status: "approved", reviewedBy: actorEmail, reviewedAt: new Date(), approvedAt: new Date() })
    .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.status, "awaiting_approval")))
    .returning();
  if (!updated) throw new ApiError(409, "This request was already reviewed");
  return updated;
}

export async function rejectWithdrawal(id: string, actorEmail: string, reason: string): Promise<WithdrawalRequestRow> {
  const [row] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1);
  if (!row) throw new ApiError(404, "Withdrawal request not found");
  if (row.status !== "awaiting_approval" && row.status !== "approved") {
    throw new ApiError(409, "This request can no longer be rejected");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(withdrawalRequests)
      .set({
        status: "cancelled",
        reviewedBy: actorEmail,
        reviewedAt: new Date(),
        rejectionReason: reason,
        failureCode: "rejected",
        failureDetail: reason,
      })
      .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.status, row.status)))
      .returning();
    if (!updated) throw new ApiError(409, "This request was already reviewed");

    await releaseCircleWithdrawal(tx, {
      userId: row.userId,
      asset: "USDC",
      amount: row.amount,
      fee: row.fee,
      withdrawalId: row.id,
    });
    await credit(tx, row.userId, "USDC", toDbFixed8(parseDecimal(row.amount) + parseDecimal(row.fee)));
    await tx
      .update(transactions)
      .set({ status: "failed", meta: { phase: "released", withdrawalId: row.id, failureCode: "rejected" } })
      .where(eq(transactions.id, row.id));
    return updated;
  });
}

/**
 * Submit the approved request to Circle. A definitive API rejection releases
 * the reservation. An uncertain outcome keeps it reserved and marks the request
 * for reconciliation; it is never treated as complete.
 */
export async function executeWithdrawal(id: string, actorEmail: string): Promise<WithdrawalRequestRow> {
  const [row] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1);
  if (!row) throw new ApiError(404, "Withdrawal request not found");
  if (row.status !== "approved") throw new ApiError(409, "Approve this request before submitting it");
  if (!row.treasuryId) throw new ApiError(500, "Withdrawal has no registered treasury");

  const config = getCircleConfig();
  const network = circleNetworkById(row.network);
  const tokenId = network ? circleTokenId("USDC", row.network, config.environment) : null;
  if (!network || !tokenId) {
    await failSubmission(row.id, "circle_network_unsupported", "The selected network is not configured");
    throw new ApiError(500, "Network configuration is incomplete");
  }

  const [treasury] = await db
    .select()
    .from(circleTreasuries)
    .where(and(eq(circleTreasuries.id, row.treasuryId), eq(circleTreasuries.status, "active")))
    .limit(1);
  if (!treasury) {
    await failSubmission(row.id, "treasury_inactive", "The registered treasury is not active");
    throw new ApiError(409, "The withdrawal treasury is not active. Your reservation was released.", "treasury_inactive");
  }
  if (
    treasury.environment !== config.environment ||
    treasury.blockchain !== row.blockchain ||
    treasury.asset !== "USDC" ||
    treasury.tokenId !== tokenId
  ) {
    await failSubmission(row.id, "treasury_mismatch", "The registered treasury does not match the withdrawal");
    throw new ApiError(409, "The withdrawal treasury does not match this network. Your reservation was released.", "treasury_mismatch");
  }

  const claimed = await db
    .update(withdrawalRequests)
    .set({ status: "submitting", metadata: { ...(row.metadata ?? {}), submittedBy: actorEmail } })
    .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.status, "approved")))
    .returning();
  if (!claimed.length) throw new ApiError(409, "This request was already submitted");

  try {
    const result = await createTransfer({
      walletId: treasury.circleWalletId,
      tokenId,
      destinationAddress: row.destinationAddress,
      amount: formatUnits(parseDecimal(row.amount), 6),
      idempotencyKey: row.id,
      refId: row.id,
      feeLevel: "MEDIUM",
    });

    await db.transaction(async (tx) => {
      await tx
        .update(withdrawalRequests)
        .set({
          status: "submitted",
          circleTransactionId: result.id,
          submittedAt: new Date(),
          metadata: { ...(row.metadata ?? {}), circleTransactionId: result.id, submittedBy: actorEmail },
        })
        .where(eq(withdrawalRequests.id, row.id));

      await tx
        .insert(circleTransactions)
        .values({
          userId: row.userId,
          walletId: treasury.walletRecordId,
          circleTransactionId: result.id,
          transactionType: "OUTBOUND",
          state: result.state,
          blockchain: row.blockchain,
          tokenId,
          asset: "USDC",
          amount: formatUnits(parseDecimal(row.amount), 6),
          destinationAddress: row.destinationAddress,
          transactionId: row.id,
          raw: { source: "api-submission", treasuryId: treasury.id },
        })
        .onConflictDoNothing({ target: circleTransactions.circleTransactionId });

      await tx
        .update(transactions)
        .set({ circleRef: result.id, meta: { phase: "submitted", withdrawalId: row.id, circleTransactionId: result.id, network: row.network } })
        .where(eq(transactions.id, row.id));
    });

    const [updated] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, row.id)).limit(1);
    return updated;
  } catch (error) {
    if (isDefinitiveCircleRejection(error)) {
      const detail = error instanceof CircleError ? error.message : "Circle rejected the withdrawal";
      await db.transaction(async (tx) => {
        await releaseCircleWithdrawal(tx, {
          userId: row.userId,
          asset: "USDC",
          amount: row.amount,
          fee: row.fee,
          withdrawalId: row.id,
        });
        await credit(tx, row.userId, "USDC", toDbFixed8(parseDecimal(row.amount) + parseDecimal(row.fee)));
        await tx
          .update(withdrawalRequests)
          .set({ status: "failed", failureCode: "circle_rejected", failureDetail: detail, completedAt: new Date() })
          .where(eq(withdrawalRequests.id, row.id));
        await tx
          .update(transactions)
          .set({ status: "failed", meta: { phase: "released", withdrawalId: row.id, failureCode: "circle_rejected" } })
          .where(eq(transactions.id, row.id));
      });
      throw error;
    }

    // Unknown outcome: keep the reservation. Reconciliation resolves it by
    // reading the provider transaction, never by resubmitting blindly.
    const detail = error instanceof CircleError ? error.message : "Circle submission outcome is unknown";
    await db
      .update(withdrawalRequests)
      .set({ status: "submission_uncertain", failureDetail: detail })
      .where(eq(withdrawalRequests.id, row.id));
    await db
      .update(transactions)
      .set({ meta: { phase: "uncertain", withdrawalId: row.id } })
      .where(eq(transactions.id, row.id));
    throw new ApiError(
      202,
      "The provider did not return a definitive result. Your funds remain reserved and will be reconciled; do not resubmit.",
      "provider_uncertain",
    );
  }
}

async function failSubmission(id: string, code: string, detail: string) {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, id)).limit(1);
    if (!row) return;
    if (row.status === "completed" || row.status === "cancelled" || row.status === "failed") return;
    await releaseCircleWithdrawal(tx, {
      userId: row.userId,
      asset: "USDC",
      amount: row.amount,
      fee: row.fee,
      withdrawalId: row.id,
    });
    await credit(tx, row.userId, "USDC", toDbFixed8(parseDecimal(row.amount) + parseDecimal(row.fee)));
    await tx
      .update(withdrawalRequests)
      .set({ status: "failed", failureCode: code, failureDetail: detail, completedAt: new Date() })
      .where(eq(withdrawalRequests.id, id));
    await tx.update(transactions).set({ status: "failed" }).where(eq(transactions.id, id));
  });
}

/**
 * Apply an authoritative Circle transaction state to a withdrawal. Safe to call
 * more than once and with out-of-order state updates: terminal states never
 * regress, and ledger postings are idempotent.
 */
export async function applyWithdrawalProviderState(
  withdrawalId: string,
  provider: CircleTransaction,
): Promise<"settled" | "released" | "updated" | "ignored"> {
  const [row] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, withdrawalId)).limit(1);
  if (!row) return "ignored";
  if (row.status === "completed" || row.status === "cancelled") return "ignored";

  // Never apply a transaction that does not match the reviewed request. This
  // protects against a wrong reference, a substituted payload or a provider
  // bug that would otherwise settle an unrelated transfer.
  const network = circleNetworkById(row.network);
  const expectedToken = network ? circleTokenId("USDC", row.network, getCircleConfig().environment) : null;
  if (provider.transactionType !== "OUTBOUND") {
    throw new ApiError(409, "Provider transaction is not an outbound withdrawal");
  }
  if (!Array.isArray(provider.amounts) || provider.amounts.length !== 1) {
    throw new ApiError(409, "Provider transaction does not carry exactly one amount");
  }
  if (parseDecimal(provider.amounts[0]) !== parseDecimal(row.amount)) {
    throw new ApiError(409, "Provider transaction amount does not match the withdrawal request");
  }
  if (expectedToken && provider.tokenId !== expectedToken) {
    throw new ApiError(409, "Provider transaction token does not match the withdrawal network");
  }
  if (!provider.destinationAddress) {
    throw new ApiError(409, "Provider transaction has no destination");
  }
  const sameDestination =
    network?.addressKind === "evm"
      ? provider.destinationAddress.toLowerCase() === row.destinationAddress.toLowerCase()
      : provider.destinationAddress === row.destinationAddress;
  if (!sameDestination) {
    throw new ApiError(409, "Provider transaction destination does not match the withdrawal request");
  }
  if (row.treasuryId) {
    const [treasury] = await db.select().from(circleTreasuries).where(eq(circleTreasuries.id, row.treasuryId)).limit(1);
    if (!treasury || (provider.walletId && provider.walletId !== treasury.circleWalletId)) {
      throw new ApiError(409, "Provider transaction source treasury does not match the withdrawal request");
    }
  }

  if (provider.state === "COMPLETE") {
    return db.transaction(async (tx) => {
      const [current] = await tx.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, withdrawalId)).limit(1);
      if (!current || current.status === "completed") return "ignored" as const;
      await settleCircleWithdrawal(tx, {
        userId: current.userId,
        asset: "USDC",
        amount: current.amount,
        fee: current.fee,
        withdrawalId: current.id,
      });
      await tx
        .update(withdrawalRequests)
        .set({ status: "completed", completedAt: new Date(), circleTransactionId: provider.id, failureCode: null, failureDetail: null })
        .where(eq(withdrawalRequests.id, withdrawalId));
      await tx
        .update(transactions)
        .set({
          status: "completed",
          circleRef: provider.id,
          meta: { phase: "settled", withdrawalId, circleTransactionId: provider.id, network: current.network },
        })
        .where(eq(transactions.id, withdrawalId));
      await tx
        .update(circleTransactions)
        .set({ state: provider.state, txHash: provider.txHash ?? null, completedAt: new Date(), lastSyncedAt: new Date() })
        .where(eq(circleTransactions.circleTransactionId, provider.id));
      return "settled" as const;
    });
  }

  if (provider.state === "FAILED" || provider.state === "DENIED" || provider.state === "CANCELLED") {
    return db.transaction(async (tx) => {
      const [current] = await tx.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, withdrawalId)).limit(1);
      if (!current || current.status === "completed" || current.status === "cancelled") return "ignored" as const;
      await releaseCircleWithdrawal(tx, {
        userId: current.userId,
        asset: "USDC",
        amount: current.amount,
        fee: current.fee,
        withdrawalId: current.id,
      });
      await credit(tx, current.userId, "USDC", toDbFixed8(parseDecimal(current.amount) + parseDecimal(current.fee)));
      await tx
        .update(withdrawalRequests)
        .set({
          status: provider.state === "CANCELLED" ? "cancelled" : "failed",
          failureCode: `circle_${provider.state.toLowerCase()}`,
          failureDetail: provider.errorReason ?? null,
          completedAt: new Date(),
          circleTransactionId: provider.id,
        })
        .where(eq(withdrawalRequests.id, withdrawalId));
      await tx
        .update(transactions)
        .set({ status: "failed", meta: { phase: "released", withdrawalId, failureCode: `circle_${provider.state.toLowerCase()}` } })
        .where(eq(transactions.id, withdrawalId));
      await tx
        .update(circleTransactions)
        .set({ state: provider.state, failureReason: provider.errorReason ?? null, lastSyncedAt: new Date() })
        .where(eq(circleTransactions.circleTransactionId, provider.id));
      return "released" as const;
    });
  }

  await db
    .update(withdrawalRequests)
    .set({ status: "submitted", circleTransactionId: provider.id })
    .where(eq(withdrawalRequests.id, withdrawalId));
  await db
    .update(circleTransactions)
    .set({
      state: provider.state,
      txHash: provider.txHash ?? null,
      networkFee: provider.networkFee ?? null,
      lastSyncedAt: new Date(),
    })
    .where(eq(circleTransactions.circleTransactionId, provider.id));
  return "updated";
}

/** Fetch the provider transaction and apply it. Used by webhooks and reconciliation. */
export async function syncWithdrawal(withdrawalId: string): Promise<string> {
  const [row] = await db.select().from(withdrawalRequests).where(eq(withdrawalRequests.id, withdrawalId)).limit(1);
  if (!row?.circleTransactionId) return "ignored";
  const provider = await getTransaction(row.circleTransactionId);
  return applyWithdrawalProviderState(withdrawalId, provider);
}

export function publicWithdrawal(row: WithdrawalRequestRow) {
  return {
    id: row.id,
    asset: row.asset,
    network: row.network,
    address: row.destinationAddress,
    amount: row.amount,
    fee: row.fee,
    total: row.total,
    status: row.status,
    requestedAt: row.requestedAt,
    reviewedAt: row.reviewedAt,
    submittedAt: row.submittedAt,
    completedAt: row.completedAt,
    circleTransactionId: row.circleTransactionId,
    reviewReason: row.status === "awaiting_approval" ? ((row.metadata as Record<string, unknown>)?.reviewReasons as string[] | undefined) ?? [] : [],
    failureCode: row.failureCode,
    failureDetail: row.failureDetail,
    rejectionReason: row.rejectionReason,
  };
}

/** Customer cancellation before provider submission. Funds return immediately. */
export async function cancelOwnWithdrawal(userId: string, id: string): Promise<WithdrawalRequestRow> {
  const [row] = await db
    .select()
    .from(withdrawalRequests)
    .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.userId, userId)))
    .limit(1);
  if (!row) throw new ApiError(404, "Withdrawal request not found");
  if (row.status !== "awaiting_approval" && row.status !== "approved") {
    throw new ApiError(409, "This withdrawal can no longer be cancelled online. Contact support.");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(withdrawalRequests)
      .set({ status: "cancelled", failureCode: "customer_cancelled", completedAt: new Date() })
      .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.status, row.status)))
      .returning();
    if (!updated) throw new ApiError(409, "This withdrawal changed state. Refresh and try again.");

    await releaseCircleWithdrawal(tx, {
      userId: row.userId,
      asset: "USDC",
      amount: row.amount,
      fee: row.fee,
      withdrawalId: row.id,
    });
    await credit(tx, row.userId, "USDC", toDbFixed8(parseDecimal(row.amount) + parseDecimal(row.fee)));
    await tx
      .update(transactions)
      .set({ status: "failed", meta: { phase: "released", withdrawalId: row.id, failureCode: "customer_cancelled" } })
      .where(eq(transactions.id, row.id));
    return updated;
  });
}

export async function getOwnWithdrawal(userId: string, id: string): Promise<WithdrawalRequestRow | null> {
  const [row] = await db
    .select()
    .from(withdrawalRequests)
    .where(and(eq(withdrawalRequests.id, id), eq(withdrawalRequests.userId, userId)))
    .limit(1);
  return row ?? null;
}

async function customerAvailable(userId: string): Promise<bigint> {
  const { balances } = await import("@/db/schema");
  const [row] = await db
    .select({ amount: balances.amount })
    .from(balances)
    .where(and(eq(balances.userId, userId), eq(balances.asset, "USDC")))
    .limit(1);
  return parseDecimal(row?.amount ?? "0");
}

/** Exact fee, limits, customer balance and treasury liquidity for the review screen. */
export async function quoteWithdrawal(input: { userId: string; asset: string; network: string; amount: string; address?: string }): Promise<{
  amount: string;
  fee: string;
  total: string;
  min: string;
  max: string;
  network: string;
  blockchain: string;
  feeRule: { pct: number; flat: number; minFee: number | null; maxFee: number | null };
  pricingVersion: number;
  availableCapacity: string;
  quoteExpiresAt: string;
}> {
  if (input.asset !== "USDC") throw new ApiError(400, "Only USDC withdrawals are supported");
  const precision = circleAssetPrecision(input.asset);
  if (!precision.compatible) throw new ApiError(400, precision.reason ?? "This asset's precision is not supported");
  const config = getCircleConfig();
  const network = circleNetworkById(input.network);
  if (!network) throw new ApiError(400, "Choose a supported network for USDC");
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(input.amount)) {
    throw new ApiError(400, "Enter a USDC amount with at most 6 decimal places");
  }
  const amount = parseDecimal(input.amount);
  if (amount <= 0n) throw new ApiError(400, "Amount must be greater than zero");

  const pricing = await getActivePricing();
  const rule = pricing.crypto_withdrawal;
  const { fee, feeDb } = feeFor(rule, amount);
  const min = rule.minAmount !== null ? toDbFixed8(parseDecimal(rule.minAmount.toFixed(8))) : WITHDRAWAL_MIN;
  const max = rule.maxAmount !== null ? toDbFixed8(parseDecimal(rule.maxAmount.toFixed(8))) : WITHDRAWAL_MAX;
  if (amount < parseDecimal(min)) throw new ApiError(400, `The minimum withdrawal is ${Number(min)} USDC`);
  if (amount > parseDecimal(max)) throw new ApiError(400, `The maximum withdrawal is ${Number(max)} USDC`);
  if (input.address && !validateCircleAddress(network.addressKind, input.address)) {
    throw new ApiError(400, `That doesn't look like a valid ${network.label} address`);
  }

  const treasury = await resolveTreasury(config.environment, network.blockchain[config.environment], "USDC");
  if (!treasury) throw new ApiError(409, "Withdrawals on this network are temporarily unavailable.", "treasury_unavailable");
  const liquidity = await getTreasuryLiquidity(treasury);
  if (!liquidity.withdrawable || parseDecimal(liquidity.available) < amount) {
    throw new ApiError(409, "Withdrawals on this network are temporarily unavailable.", "treasury_liquidity");
  }
  const available = await customerAvailable(input.userId);
  if (available < amount + fee) throw new ApiError(400, "Insufficient USDC balance");

  return {
    amount: toDbFixed8(amount),
    fee: feeDb,
    total: toDbFixed8(amount + fee),
    min: String(Number(min)),
    max: String(Number(max)),
    network: network.id,
    blockchain: network.blockchain[config.environment],
    feeRule: { pct: rule.pct, flat: rule.flat, minFee: rule.minFee, maxFee: rule.maxFee },
    pricingVersion: rule.version,
    availableCapacity: liquidity.available,
    quoteExpiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
  };
}
