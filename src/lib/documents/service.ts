import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { accountStatements, documentDeliveryEvents, documentGenerationEvents, financialDocuments, type accountStatements as StatementTable } from "@/db/schema";
import type { StatementRow } from "@/lib/statements";
import { parseDecimal, formatUnits } from "@/lib/decimal";
import { getStatement, createStatement, statementAccountHolder } from "@/lib/statements";
import { renderStatementPdf, pdfPageCount, type StatementPdfData } from "./pdf";

type StatementRowDb = typeof StatementTable.$inferSelect;

const sha256 = (value: Buffer | string) => crypto.createHash("sha256").update(value).digest("hex");

const normalizedAmount = (value: string) => formatUnits(parseDecimal(value), 8);

function snapshotPayload(statement: StatementRowDb, canonical: boolean) {
  const rows = statement.rows as StatementRow[];
  return JSON.stringify({
    userId: statement.userId,
    currency: statement.currency,
    start: statement.periodStart.toISOString(),
    end: statement.periodEnd.toISOString(),
    opening: normalizedAmount(statement.openingBalance),
    credits: normalizedAmount(statement.totalCredits),
    debits: normalizedAmount(statement.totalDebits),
    closing: normalizedAmount(statement.closingBalance),
    rows: canonical
      ? rows.map((row) => [row.date, row.description, row.reference, row.debit, row.credit, row.balance])
      : rows.map((row) => ({ date: row.date, description: row.description, reference: row.reference, debit: row.debit, credit: row.credit, balance: row.balance })),
  });
}

export function verifyStatementSnapshot(statement: StatementRowDb): boolean {
  return sha256(snapshotPayload(statement, true)) === statement.integrityHash || sha256(snapshotPayload(statement, false)) === statement.integrityHash;
}

type FailureInput = {
  userId: string;
  statementId?: string | null;
  currency?: string | null;
  start?: Date | null;
  end?: Date | null;
  correlationId: string;
  startedAt: number;
  error: unknown;
  category?: string;
};

function failureCategory(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/snapshot integrity|hash/i.test(message)) return "integrity";
  if (/exceeds the .*day limit|more than .*posted entries|future|after start|Unsupported currency|No ledger account/.test(message)) return "validation";
  if (/font|pdf|render|image/i.test(message)) return "render";
  if (/storage|base64|document/i.test(message)) return "storage";
  return "unknown";
}

export async function recordGenerationFailure(input: FailureInput) {
  const message = input.error instanceof Error ? input.error.message : String(input.error);
  await db.insert(documentGenerationEvents).values({
    userId: input.userId,
    documentType: "statement",
    statementId: input.statementId ?? null,
    currency: input.currency ?? null,
    periodStart: input.start ?? null,
    periodEnd: input.end ?? null,
    status: "failed",
    failureCategory: input.category ?? failureCategory(input.error),
    diagnostic: message.replace(/[\u0000-\u001f]/g, " ").slice(0, 300),
    correlationId: input.correlationId,
    durationMs: Math.max(0, Date.now() - input.startedAt),
  });
}

async function recordDelivery(documentId: string, userId: string, status: "delivered" | "refused", reason: string | null) {
  await db.insert(documentDeliveryEvents).values({ documentId, userId, status, reason });
}

function pdfData(statement: StatementRowDb, holderName: string): StatementPdfData {
  return {
    reference: statement.reference,
    currency: statement.currency,
    periodStart: statement.periodStart.toISOString(),
    periodEnd: new Date(statement.periodEnd.getTime() - 1).toISOString(),
    generatedAt: statement.generatedAt.toISOString(),
    openingBalance: statement.openingBalance,
    closingBalance: statement.closingBalance,
    totalCredits: statement.totalCredits,
    totalDebits: statement.totalDebits,
    totalFees: statement.totalFees,
    holderName,
    maskedAccount: `DF-${statement.userId.slice(0, 8).toUpperCase()}`,
    rows: (statement.rows ?? []) as StatementRow[],
    accountingPolicy: statement.accountingPolicy,
  };
}

async function claimStatement(statementId: string, owner: string) {
  const [claimed] = await db.update(accountStatements).set({
    status: "generating",
    generationOwner: owner,
    leaseUntil: new Date(Date.now() + 120_000),
  }).where(and(
    eq(accountStatements.id, statementId),
    sql`(${accountStatements.status} in ('requested','generating') or (${accountStatements.status} = 'issued' and ${accountStatements.pdfDocumentId} is null))`,
    sql`(${accountStatements.leaseUntil} is null or ${accountStatements.leaseUntil} < now())`,
  )).returning();
  return claimed ?? null;
}

async function awaitStatement(statementId: string) {
  for (let attempt = 0; attempt < 25; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 200));
    const [row] = await db.select().from(accountStatements).where(eq(accountStatements.id, statementId)).limit(1);
    if (row?.status === "issued" && row.pdfDocumentId) return row;
    if (row?.status === "failed") throw new Error("Statement generation failed");
  }
  throw new Error("Statement generation is already in progress; retry shortly");
}

export async function issueStatementPdf(statementId: string, correlationId = crypto.randomUUID()) {
  const startedAt = Date.now();
  const [statement] = await db.select().from(accountStatements).where(eq(accountStatements.id, statementId)).limit(1);
  if (!statement) throw new Error("Statement not found");
  if (statement.pdfDocumentId && statement.status === "issued") {
    const [stored] = await db.select().from(financialDocuments).where(eq(financialDocuments.id, statement.pdfDocumentId)).limit(1);
    const pageCount = stored ? await pdfPageCount(Buffer.from(stored.pdfBase64, "base64")) : 0;
    return { statement, pageCount, sha256: statement.pdfSha256 ?? "", documentId: statement.pdfDocumentId };
  }
  const leaseOwner = crypto.randomUUID();
  const claimed = await claimStatement(statement.id, leaseOwner);
  if (!claimed) {
    const completed = await awaitStatement(statement.id);
    const pageCount = completed.pdfDocumentId ? await pdfPageCount(Buffer.from((await db.select().from(financialDocuments).where(eq(financialDocuments.id, completed.pdfDocumentId)).limit(1))[0].pdfBase64, "base64")) : 0;
    return { statement: completed, pageCount, sha256: completed.pdfSha256 ?? "", documentId: completed.pdfDocumentId ?? "" };
  }
  try {
    if (!verifyStatementSnapshot(statement)) throw new Error("Statement snapshot integrity verification failed");
    const holder = await statementAccountHolder(statement.userId);
    if (!holder) throw new Error("Statement account holder not found");
    const rendered = await renderStatementPdf(pdfData(statement, holder.fullName));
    const base64 = Buffer.from(rendered.bytes).toString("base64");
    const hash = sha256(Buffer.from(rendered.bytes));
    const [inserted] = await db.insert(financialDocuments).values({
      userId: statement.userId,
      documentType: "statement",
      reference: statement.reference,
      statementId: statement.id,
      contentType: "application/pdf",
      pdfBase64: base64,
      sha256: hash,
      byteSize: rendered.bytes.byteLength,
      generationVersion: "statement-pdf-v1",
      status: "issued",
      version: 1,
      snapshot: null,
    }).onConflictDoNothing().returning();
    const document = inserted ?? (await db.select().from(financialDocuments).where(and(eq(financialDocuments.statementId, statement.id), eq(financialDocuments.status, "issued"))).limit(1))[0];
    if (!document) throw new Error("Statement PDF conflict could not be resolved");
    const [issued] = await db.update(accountStatements).set({
      status: "issued",
      issuedAt: new Date(),
      generationVersion: "statement-pdf-v1",
      pdfDocumentId: document.id,
      pdfSha256: document.sha256,
      pdfByteSize: document.byteSize,
      generationOwner: null,
      leaseUntil: null,
    }).where(eq(accountStatements.id, statement.id)).returning();
    await db.insert(documentGenerationEvents).values({
      userId: statement.userId,
      documentType: "statement",
      reference: statement.reference,
      statementId: statement.id,
      currency: statement.currency,
      periodStart: statement.periodStart,
      periodEnd: statement.periodEnd,
      status: "succeeded",
      correlationId,
      durationMs: Math.max(0, Date.now() - startedAt),
    });
    return { statement: issued, pageCount: rendered.pageCount, sha256: hash, documentId: document.id };
  } catch (error) {
    await db.update(accountStatements).set({ status: "failed", idempotencyKey: null, generationOwner: null, leaseUntil: null }).where(eq(accountStatements.id, statement.id));
    await recordGenerationFailure({ userId: statement.userId, statementId: statement.id, currency: statement.currency, start: statement.periodStart, end: statement.periodEnd, correlationId, startedAt, error });
    throw error;
  }
}

export async function generateStatementWithPdf(input: { userId: string; currency: string; start: Date; endExclusive: Date }) {
  const correlationId = crypto.randomUUID();
  const startedAt = Date.now();
  let statement: StatementRowDb | null = null;
  try {
    statement = await createStatement(input);
    if (statement.status === "issued" && statement.pdfDocumentId) {
      const [stored] = await db.select().from(financialDocuments).where(eq(financialDocuments.id, statement.pdfDocumentId)).limit(1);
      return { statement, pageCount: stored ? await pdfPageCount(Buffer.from(stored.pdfBase64, "base64")) : 0, sha256: statement.pdfSha256 ?? "", documentId: statement.pdfDocumentId };
    }
    return await issueStatementPdf(statement.id, correlationId);
  } catch (error) {
    if (!statement) {
      await recordGenerationFailure({ userId: input.userId, currency: input.currency, start: input.start, end: input.endExclusive, correlationId, startedAt, error });
    }
    throw error;
  }
}

export async function ensureStatementPdf(statement: StatementRowDb) {
  if (statement.pdfDocumentId) return statement;
  return (await issueStatementPdf(statement.id)).statement;
}

export async function getStatementPdf(userId: string, statementId: string) {
  const startedAt = Date.now();
  const statement = await getStatement(userId, statementId);
  if (!statement) return null;
  if (!verifyStatementSnapshot(statement)) {
    await db.insert(documentGenerationEvents).values({
      userId, documentType: "statement", statementId: statement.id, reference: statement.reference,
      currency: statement.currency, periodStart: statement.periodStart, periodEnd: statement.periodEnd,
      status: "failed", failureCategory: "integrity", diagnostic: "Snapshot integrity verification failed during delivery",
      correlationId: crypto.randomUUID(), durationMs: Math.max(0, Date.now() - startedAt),
    });
    if (statement.pdfDocumentId) await recordDelivery(statement.pdfDocumentId, userId, "refused", "snapshot_hash_mismatch");
    throw new Error("Statement integrity verification failed");
  }
  const ready = await ensureStatementPdf(statement);
  if (!ready.pdfDocumentId) throw new Error("Statement PDF is unavailable");
  const [document] = await db.select().from(financialDocuments).where(and(eq(financialDocuments.id, ready.pdfDocumentId), eq(financialDocuments.userId, userId))).limit(1);
  if (!document) {
    await recordDelivery(ready.pdfDocumentId, userId, "refused", "document_not_found");
    throw new Error("Statement PDF is unavailable");
  }
  const bytes = Buffer.from(document.pdfBase64, "base64");
  if (sha256(bytes) !== document.sha256 || sha256(bytes) !== ready.pdfSha256) {
    await recordDelivery(document.id, userId, "refused", "pdf_hash_mismatch");
    throw new Error("Statement PDF integrity verification failed");
  }
  await recordDelivery(document.id, userId, "delivered", null);
  return { statement: ready, document, bytes, startedAt };
}

export function statementFilename(statement: StatementRowDb) {
  const start = statement.periodStart.toISOString().slice(0, 10);
  const end = new Date(statement.periodEnd.getTime() - 1).toISOString().slice(0, 10);
  const currency = statement.currency.replace(/[^A-Z0-9]/gi, "").slice(0, 8).toUpperCase();
  return `DamFi_Statement_${currency}_${start}_to_${end}.pdf`;
}

export async function supersedeStatement(actorEmail: string, statementId: string, reason: string) {
  if (reason.trim().length < 5) throw new Error("A replacement reason is required");
  const [previous] = await db.select().from(accountStatements).where(and(eq(accountStatements.id, statementId), eq(accountStatements.status, "issued"))).limit(1);
  if (!previous) throw new Error("Issued statement not found");
  if (previous.supersededBy) throw new Error("Statement is already superseded");
  const replacement = await createStatement({
    userId: previous.userId,
    currency: previous.currency,
    start: previous.periodStart,
    endExclusive: previous.periodEnd,
    idempotencyKey: `supersede:${previous.id}:${crypto.randomUUID()}`,
    supersedes: previous.id,
    supersessionReason: reason.trim().slice(0, 500),
  });
  const issued = await issueStatementPdf(replacement.id);
  const [old] = await db.update(accountStatements).set({
    status: "superseded",
    supersededBy: replacement.id,
    supersededByActor: actorEmail,
    supersededAt: new Date(),
    supersessionReason: reason.trim().slice(0, 500),
  }).where(and(eq(accountStatements.id, previous.id), eq(accountStatements.status, "issued"))).returning();
  if (!old) throw new Error("Statement was already superseded");
  return { previous: old, replacement: issued.statement, pageCount: issued.pageCount, sha256: issued.sha256 };
}

export async function recoverStaleStatementGenerations(olderThanMinutes = 10) {
  const cutoff = new Date(Date.now() - Math.max(1, olderThanMinutes) * 60_000);
  const stale = await db.select().from(accountStatements).where(and(
    sql`${accountStatements.status} in ('requested','generating')`,
    sql`${accountStatements.generatedAt} < ${cutoff}`,
    sql`(${accountStatements.leaseUntil} is null or ${accountStatements.leaseUntil} < now())`,
  )).limit(50);
  const recovered: string[] = [];
  for (const statement of stale) {
    const [updated] = await db.update(accountStatements).set({ status: "failed", idempotencyKey: null, generationOwner: null, leaseUntil: null }).where(and(
      eq(accountStatements.id, statement.id),
      sql`${accountStatements.status} in ('requested','generating')`,
      sql`(${accountStatements.leaseUntil} is null or ${accountStatements.leaseUntil} < now())`,
    )).returning();
    if (!updated) continue;
    await db.insert(documentGenerationEvents).values({
      userId: statement.userId, documentType: "statement", reference: statement.reference, statementId: statement.id,
      currency: statement.currency, periodStart: statement.periodStart, periodEnd: statement.periodEnd,
      status: "failed", failureCategory: "recovery", diagnostic: "Stale generation recovered by administrator; no document was issued.",
      correlationId: crypto.randomUUID(), durationMs: 0,
    });
    recovered.push(statement.id);
  }
  return { recovered: recovered.length, ids: recovered, olderThanMinutes };
}
