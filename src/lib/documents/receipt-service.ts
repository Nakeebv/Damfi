import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { circleTransactions, circleTreasuries, documentDeliveryEvents, documentGenerationEvents, financialDocuments, transactions, withdrawalRequests } from "@/db/schema";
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
const sha256 = (value: Buffer) => crypto.createHash("sha256").update(value).digest("hex");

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

function receiptFilename(data: ReceiptPdfData) {
  return `DamFi_Receipt_${data.currency.replace(/[^A-Z0-9]/gi, "").slice(0, 8).toUpperCase()}_${data.reference.slice(0, 8)}.pdf`;
}

async function currentReceipt(userId: string, transactionId: string) {
  const [document] = await db.select().from(financialDocuments).where(and(
    eq(financialDocuments.userId, userId),
    eq(financialDocuments.transactionId, transactionId),
    eq(financialDocuments.documentType, "receipt"),
    eq(financialDocuments.status, "issued"),
  )).limit(1);
  return document ?? null;
}

export async function getReceiptPdf(userId: string, transactionId: string) {
  const existing = await currentReceipt(userId, transactionId);
  if (existing) {
    const bytes = Buffer.from(existing.pdfBase64, "base64");
    if (sha256(bytes) !== existing.sha256) {
      await db.insert(documentDeliveryEvents).values({ documentId: existing.id, userId, status: "refused", reason: "receipt_pdf_hash_mismatch" });
      throw new Error("Receipt integrity verification failed");
    }
    return { bytes, filename: receiptFilename(existing.snapshot as unknown as ReceiptPdfData), documentId: existing.id, data: existing.snapshot as unknown as ReceiptPdfData, version: existing.version };
  }

  const startedAt = Date.now();
  const correlationId = crypto.randomUUID();
  try {
    const data = await buildReceiptPdfData(userId, transactionId);
    if (!data) return null;
    const result = await renderReceiptPdf(data);
    const bytes = Buffer.from(result.bytes);
    const hash = sha256(bytes);
    const [created] = await db.insert(financialDocuments).values({
      userId, documentType: "receipt", transactionId, reference: data.reference,
      contentType: "application/pdf", pdfBase64: bytes.toString("base64"), sha256: hash,
      byteSize: bytes.byteLength, generationVersion: "receipt-pdf-v1", status: "issued",
      version: 1, snapshot: data as unknown as Record<string, unknown>,
    }).onConflictDoNothing().returning();
    if (!created) {
      const raced = await currentReceipt(userId, transactionId);
      if (!raced) throw new Error("Receipt issuance conflict could not be resolved");
      const racedBytes = Buffer.from(raced.pdfBase64, "base64");
      if (sha256(racedBytes) !== raced.sha256) throw new Error("Receipt integrity verification failed");
      return { bytes: racedBytes, filename: receiptFilename(raced.snapshot as unknown as ReceiptPdfData), documentId: raced.id, data: raced.snapshot as unknown as ReceiptPdfData, version: raced.version };
    }
    await db.insert(documentGenerationEvents).values({
      userId, documentType: "receipt", transactionId, reference: data.reference, currency: data.currency,
      status: "succeeded", correlationId, durationMs: Math.max(0, Date.now() - startedAt),
    });
    return { bytes, filename: receiptFilename(data), documentId: created.id, data, version: 1 };
  } catch (error) {
    await db.insert(documentGenerationEvents).values({
      userId, documentType: "receipt", transactionId, reference: transactionId, status: "failed",
      failureCategory: "render", diagnostic: (error instanceof Error ? error.message : "Receipt generation failed").slice(0, 300),
      correlationId, durationMs: Math.max(0, Date.now() - startedAt),
    });
    throw error;
  }
}

export async function reissueReceipt(actorEmail: string, userId: string, transactionId: string, reason: string) {
  const previous = await currentReceipt(userId, transactionId);
  if (!previous) throw new Error("No issued receipt exists");
  const data = await buildReceiptPdfData(userId, transactionId);
  if (!data) throw new Error("Transaction not found");
  const result = await renderReceiptPdf(data);
  const bytes = Buffer.from(result.bytes);
  const hash = sha256(bytes);
  const next = await db.transaction(async (tx) => {
    const [superseded] = await tx.update(financialDocuments).set({
      status: "superseded", supersededAt: new Date(), supersededByActor: actorEmail, supersessionReason: reason,
    }).where(and(eq(financialDocuments.id, previous.id), eq(financialDocuments.status, "issued"))).returning();
    if (!superseded) throw new Error("Receipt was already superseded");
    const [created] = await tx.insert(financialDocuments).values({
      userId, documentType: "receipt", transactionId, reference: data.reference,
      contentType: "application/pdf", pdfBase64: bytes.toString("base64"), sha256: hash,
      byteSize: bytes.byteLength, generationVersion: "receipt-pdf-v1", status: "issued",
      version: previous.version + 1, previousDocumentId: previous.id,
      snapshot: data as unknown as Record<string, unknown>,
    }).returning();
    await tx.update(financialDocuments).set({ supersededBy: created.id }).where(eq(financialDocuments.id, previous.id));
    return created;
  });
  await db.insert(documentGenerationEvents).values({
    userId, documentType: "receipt", transactionId, reference: data.reference, currency: data.currency,
    status: "succeeded", correlationId: crypto.randomUUID(), durationMs: 0,
  });
  return { document: next, data, bytes, filename: receiptFilename(data) };
}

export async function listReceiptVersions(userId: string, transactionId: string) {
  return db.select().from(financialDocuments).where(and(eq(financialDocuments.userId, userId), eq(financialDocuments.transactionId, transactionId), eq(financialDocuments.documentType, "receipt"))).orderBy(financialDocuments.version);
}
