import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleTreasuries, documentGenerationEvents, transactions, withdrawalRequests } from "@/db/schema";
import { chainExplorerUrl, chainNetworkByBlockchain } from "@/lib/chains/config";
import { getCircleConfig } from "@/lib/circle/config";
import { renderReceiptPdf, type ReceiptPdfData } from "./pdf";

const STATUS: Record<string, string> = {
  COMPLETE: "Completed", COMPLETED: "Completed", FAILED: "Failed", CANCELLED: "Cancelled",
  PENDING: "Pending", PROCESSING: "Processing", SUBMITTED: "Submitted", AWAITING_APPROVAL: "Review required",
  SUBMISSION_UNCERTAIN: "Processing", REORGED: "Reorganized", INCLUDED: "Included", CONFIRMING: "Confirming",
  FINALIZED: "Finalized",
};
const label = (value: string | null | undefined) => value ? (STATUS[value.toUpperCase()] ?? value.replaceAll("_", " ").toLowerCase()) : "Not available";
const amount = (value: string) => Math.abs(Number(value)).toFixed(2);

export async function buildReceiptPdfData(userId: string, transactionId: string): Promise<ReceiptPdfData | null> {
  const [tx] = await db.select().from(transactions).where(and(eq(transactions.id, transactionId), eq(transactions.userId, userId))).limit(1);
  if (!tx) return null;
  const crypto = !["USD", "EUR"].includes(tx.asset) && (tx.kind === "deposit" || tx.kind === "withdraw");
  const meta = tx.meta ?? {};
  const fee = Number(tx.fee) > 0 ? Number(tx.fee).toFixed(2) : null;
  const direction = Number(tx.amount) > 0 ? "credit" : "debit";
  const total = (direction === "credit" ? Math.abs(Number(tx.amount)) - Number(tx.fee) : Math.abs(Number(tx.amount)) + Number(tx.fee)).toFixed(2);
  const common: ReceiptPdfData = {
    reference: tx.id,
    type: crypto ? (tx.kind === "deposit" ? "Crypto Deposit" : "Crypto Withdrawal") : (direction === "credit" ? "Fiat Deposit" : "Fiat Withdrawal"),
    currency: tx.asset,
    amount: amount(tx.amount),
    status: label(tx.status),
    date: tx.createdAt.toISOString(),
    direction,
    principal: amount(tx.amount),
    fee,
    total,
    counterparty: typeof meta.recipientName === "string" ? meta.recipientName : typeof meta.senderName === "string" ? meta.senderName : tx.counterparty,
    rail: typeof meta.rail === "string" ? meta.rail : typeof meta.paymentMethod === "string" ? meta.paymentMethod : null,
    providerReference: typeof meta.providerReference === "string" ? meta.providerReference : null,
    hash: null, source: null, destination: null, block: null, confirmations: null, finality: null, explorer: null,
    providerState: null, chainState: null,
  };
  if (!crypto) return common;

  const [withdrawal] = await db.select().from(withdrawalRequests).where(and(eq(withdrawalRequests.id, tx.id), eq(withdrawalRequests.userId, userId))).limit(1);
  let provider = null;
  if (withdrawal?.circleTransactionId) {
    [provider] = await db.select().from(circleTransactions).where(eq(circleTransactions.circleTransactionId, withdrawal.circleTransactionId)).limit(1);
  }
  if (!provider) {
    [provider] = await db.select().from(circleTransactions).where(and(eq(circleTransactions.transactionId, tx.id), eq(circleTransactions.userId, userId))).limit(1);
  }
  if (!provider) return common;
  const config = getCircleConfig();
  const network = chainNetworkByBlockchain(provider.blockchain, config.environment);
  const treasury = withdrawal?.treasuryId ? (await db.select({ address: circleTreasuries.address }).from(circleTreasuries).where(eq(circleTreasuries.id, withdrawal.treasuryId)).limit(1))[0] : null;
  return {
    ...common,
    hash: provider.txHash,
    source: provider.sourceAddress ?? treasury?.address ?? null,
    destination: provider.destinationAddress ?? withdrawal?.destinationAddress ?? null,
    block: provider.chainBlockNumber ? String(provider.chainBlockNumber) : provider.chainSlot ? String(provider.chainSlot) : null,
    confirmations: provider.chainConfirmations !== null && provider.chainConfirmations !== undefined
      ? `${provider.chainConfirmations}${provider.chainRequiredConfirmations ? ` / ${provider.chainRequiredConfirmations}` : ""}`
      : provider.chainCommitment,
    finality: provider.chainFinalized ? "Finalized" : provider.chainState ? label(provider.chainState) : null,
    explorer: provider.txHash && network ? chainExplorerUrl(network, provider.txHash) : null,
    providerState: label(provider.state),
    chainState: provider.chainState ? label(provider.chainState) : null,
  };
}

export async function generateReceiptPdf(userId: string, transactionId: string) {
  const startedAt = Date.now();
  const correlationId = crypto.randomUUID();
  try {
    const data = await buildReceiptPdfData(userId, transactionId);
    if (!data) return null;
    const result = await renderReceiptPdf(data);
    await db.insert(documentGenerationEvents).values({
      userId, documentType: "receipt", transactionId, reference: data.reference, currency: data.currency,
      status: "succeeded", correlationId, durationMs: Math.max(0, Date.now() - startedAt),
    });
    return { bytes: Buffer.from(result.bytes), filename: `DamFi_Receipt_${data.currency}_${data.reference.slice(0, 8)}.pdf`, data };
  } catch (error) {
    await db.insert(documentGenerationEvents).values({
      userId, documentType: "receipt", transactionId, reference: transactionId, status: "failed",
      failureCategory: "render", diagnostic: (error instanceof Error ? error.message : "Receipt generation failed").slice(0, 300),
      correlationId, durationMs: Math.max(0, Date.now() - startedAt),
    });
    throw error;
  }
}
