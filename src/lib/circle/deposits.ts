import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleWallets, transactions } from "@/db/schema";
import { ApiError } from "@/lib/http";
import { parseDecimal, toDbFixed8 } from "@/lib/decimal";
import { getCircleConfig } from "./config";
import { isLedgerCompatibleCircleAsset, networkByBlockchain } from "./catalog";
import { CircleError } from "./errors";
import { getTransaction, type CircleTransaction } from "./transactions";
import { postCircleDeposit } from "./ledger";

/**
 * Inbound deposit processing.
 *
 * A webhook is only a signal. The amount, token, destination and final state
 * are taken from the authoritative Circle transaction API. Credits happen only
 * at COMPLETE and only for a wallet DamFi itself mapped to a customer.
 */

const sameAddress = (kind: "evm" | "sol", left: string, right: string) =>
  kind === "evm" ? left.toLowerCase() === right.toLowerCase() : left === right;

function singleAmount(provider: CircleTransaction): string {
  if (!Array.isArray(provider.amounts) || provider.amounts.length !== 1) {
    throw new CircleError("Circle transaction does not carry exactly one amount", {
      status: 422,
      code: "circle_amount_invalid",
    });
  }
  const amount = provider.amounts[0];
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,6})?$/.test(amount) || parseDecimal(amount) <= 0n) {
    throw new CircleError("Circle transaction amount is not a positive USDC decimal", {
      status: 422,
      code: "circle_amount_invalid",
    });
  }
  return formatUsdc(amount);
}

function formatUsdc(amount: string): string {
  // Normalise to six decimal places without changing the value.
  const [whole, fraction = ""] = amount.split(".");
  return `${whole}.${fraction.padEnd(6, "0")}`;
}

export type InboundResult =
  | { status: "credited"; transactionId: string; journalId: string }
  | { status: "pending"; state: string }
  | { status: "duplicate" }
  | { status: "treasury" }
  | { status: "ignored"; reason: string };

export async function applyInboundTransaction(
  provider: CircleTransaction,
  opts: { eventId?: string } = {},
): Promise<InboundResult> {
  if (provider.transactionType !== "INBOUND") {
    throw new ApiError(422, "Not an inbound Circle transaction");
  }
  if (!provider.walletId) throw new ApiError(422, "Circle transaction has no wallet id");

  const [wallet] = await db.select().from(circleWallets).where(eq(circleWallets.circleWalletId, provider.walletId)).limit(1);
  if (!wallet) {
    throw new ApiError(409, "Circle transaction belongs to a wallet DamFi does not recognise");
  }

  if (!isLedgerCompatibleCircleAsset("USDC")) {
    return { status: "ignored", reason: "USDC precision is not supported by the DamFi ledger" };
  }

  const config = getCircleConfig();
  const network = networkByBlockchain(provider.blockchain, config.environment);
  if (!network) {
    return { status: "ignored", reason: "Unsupported Circle blockchain" };
  }

  // The caller fetched this object from Circle by id; its fields are the
  // authoritative evidence. The webhook payload is never used for amounts.
  const canonical = provider;
  const amount = singleAmount(canonical);
  const expectedToken = network.tokenId[config.environment];
  if (canonical.tokenId !== expectedToken) {
    return { status: "ignored", reason: "Token is not the supported USDC token for this network" };
  }
  if (!canonical.destinationAddress || !sameAddress(network.addressKind, canonical.destinationAddress, wallet.address)) {
    return { status: "ignored", reason: "Destination does not match the recorded wallet address" };
  }

  if (wallet.purpose === "treasury") {
    await db
      .insert(circleTransactions)
      .values({
        userId: null,
        walletId: wallet.id,
        circleTransactionId: canonical.id,
        transactionType: "INBOUND",
        state: canonical.state,
        blockchain: canonical.blockchain,
        tokenId: canonical.tokenId ?? null,
        asset: "USDC",
        amount,
        destinationAddress: canonical.destinationAddress ?? null,
        sourceAddress: canonical.sourceAddress ?? null,
        txHash: canonical.txHash ?? null,
        networkFee: canonical.networkFee ?? null,
        webhookEventId: opts.eventId ?? null,
        raw: canonical as unknown as Record<string, unknown>,
        lastSyncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: circleTransactions.circleTransactionId,
        set: {
          state: canonical.state,
          txHash: canonical.txHash ?? null,
          lastSyncedAt: new Date(),
        },
      });
    return { status: "treasury" };
  }

  if (!wallet.userId) return { status: "ignored", reason: "Wallet has no customer owner" };

  const [existing] = await db
    .select({ transactionId: circleTransactions.transactionId, state: circleTransactions.state })
    .from(circleTransactions)
    .where(eq(circleTransactions.circleTransactionId, canonical.id))
    .limit(1);
  if (existing?.transactionId) return { status: "duplicate" };

  if (canonical.state !== "COMPLETE") {
    await db
      .insert(circleTransactions)
      .values({
        userId: wallet.userId,
        walletId: wallet.id,
        circleTransactionId: canonical.id,
        transactionType: "INBOUND",
        state: canonical.state,
        blockchain: canonical.blockchain,
        tokenId: canonical.tokenId ?? null,
        asset: "USDC",
        amount,
        destinationAddress: canonical.destinationAddress ?? null,
        sourceAddress: canonical.sourceAddress ?? null,
        txHash: canonical.txHash ?? null,
        networkFee: canonical.networkFee ?? null,
        webhookEventId: opts.eventId ?? null,
        raw: canonical as unknown as Record<string, unknown>,
        lastSyncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: circleTransactions.circleTransactionId,
        set: { state: canonical.state, txHash: canonical.txHash ?? null, lastSyncedAt: new Date() },
      });
    return { status: "pending", state: canonical.state };
  }

  return db.transaction(async (tx) => {
    // Ensure the provider evidence row exists, then serialize on it so
    // concurrent webhook retries cannot post the same deposit twice.
    await tx
      .insert(circleTransactions)
      .values({
        userId: wallet.userId,
        walletId: wallet.id,
        circleTransactionId: canonical.id,
        transactionType: "INBOUND",
        state: canonical.state,
        blockchain: canonical.blockchain,
        tokenId: canonical.tokenId ?? null,
        asset: "USDC",
        amount,
        destinationAddress: canonical.destinationAddress ?? null,
        sourceAddress: canonical.sourceAddress ?? null,
        txHash: canonical.txHash ?? null,
        networkFee: canonical.networkFee ?? null,
        webhookEventId: opts.eventId ?? null,
        raw: canonical as unknown as Record<string, unknown>,
        lastSyncedAt: new Date(),
      })
      .onConflictDoNothing({ target: circleTransactions.circleTransactionId });

    const [locked] = await tx
      .select({ id: circleTransactions.id, transactionId: circleTransactions.transactionId })
      .from(circleTransactions)
      .where(eq(circleTransactions.circleTransactionId, canonical.id))
      .for("update")
      .limit(1);
    if (locked?.transactionId) return { status: "duplicate" as const };

    const [ledgerTransaction] = await tx
      .insert(transactions)
      .values({
        userId: wallet.userId!,
        kind: "deposit",
        asset: "USDC",
        amount,
        fee: "0",
        status: "completed",
        title: `USDC deposit · ${network.label}`,
        counterparty: canonical.sourceAddress ? `${canonical.sourceAddress.slice(0, 6)}…${canonical.sourceAddress.slice(-4)}` : null,
        provider: "circle",
        circleRef: canonical.id,
        meta: {
          provider: "circle",
          network: network.id,
          blockchain: canonical.blockchain,
          tokenId: canonical.tokenId,
          txHash: canonical.txHash ?? null,
          walletId: wallet.id,
          eventId: opts.eventId ?? null,
        },
      })
      .returning({ id: transactions.id });

    const { journalId } = await postCircleDeposit(tx, {
      userId: wallet.userId!,
      asset: "USDC",
      amount,
      circleTransactionId: canonical.id,
    });

    await tx
      .update(transactions)
      .set({
        meta: {
          provider: "circle",
          network: network.id,
          blockchain: canonical.blockchain,
          tokenId: canonical.tokenId,
          txHash: canonical.txHash ?? null,
          walletId: wallet.id,
          eventId: opts.eventId ?? null,
          journalId,
        },
      })
      .where(eq(transactions.id, ledgerTransaction.id));

    await tx
      .update(circleTransactions)
      .set({
        transactionId: ledgerTransaction.id,
        state: canonical.state,
        txHash: canonical.txHash ?? null,
        webhookEventId: opts.eventId ?? null,
        completedAt: new Date(),
        lastSyncedAt: new Date(),
      })
      .where(eq(circleTransactions.circleTransactionId, canonical.id));

    return { status: "credited" as const, transactionId: ledgerTransaction.id, journalId };
  });
}

/**
 * Resolve an inbound notification against Circle's API before processing.
 * Unverified payload fields are never used as the source of truth.
 */
export async function processInboundNotification(
  notification: Record<string, unknown>,
  eventId: string,
): Promise<InboundResult> {
  const transactionId = typeof notification.id === "string" ? notification.id : null;
  if (!transactionId) throw new ApiError(422, "Inbound notification has no transaction id");
  const provider = await getTransaction(transactionId);
  if (notification.walletId && provider.walletId !== notification.walletId) {
    throw new ApiError(409, "Provider transaction wallet does not match the notification");
  }
  return applyInboundTransaction(provider, { eventId });
}

/** Link an inbound Circle transaction id to a DamFi ledger transaction, if any. */
export async function findInboundTransaction(circleTransactionId: string) {
  const [row] = await db
    .select()
    .from(circleTransactions)
    .where(and(eq(circleTransactions.circleTransactionId, circleTransactionId)))
    .limit(1);
  return row ?? null;
}
