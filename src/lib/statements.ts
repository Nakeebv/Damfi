import crypto from "node:crypto";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { accountStatements, journalEntries, journals, ledgerAccounts, transactions, users } from "@/db/schema";
import { parseDecimal, formatUnits } from "@/lib/decimal";
import { ASSET_CODES, type AssetCode } from "@/lib/assets";

export type StatementRow = { date: string; description: string; reference: string; debit: string; credit: string; balance: string };

export const STATEMENT_MAX_PERIOD_DAYS = (() => {
  const parsed = Number(process.env.STATEMENT_MAX_PERIOD_DAYS ?? 366);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 3660 ? Math.floor(parsed) : 366;
})();
export function statementIdempotencyKey(input: { userId: string; currency: string; start: Date; endExclusive: Date; policy?: string }) {
  return crypto.createHash("sha256").update(JSON.stringify({
    userId: input.userId,
    currency: input.currency,
    start: input.start.toISOString(),
    end: input.endExclusive.toISOString(),
    policy: input.policy ?? "available_ledger_v1",
    generation: "statement-pdf-v1",
  })).digest("hex");
}

export const STATEMENT_MAX_ROWS = (() => {
  const parsed = Number(process.env.STATEMENT_MAX_ROWS ?? 1000);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 5000 ? Math.floor(parsed) : 1000;
})();

function amount(scaled: bigint): string {
  return formatUnits(scaled, 8);
}

export async function getStatementCurrencies(userId: string): Promise<AssetCode[]> {
  const rows = await db
    .select({ currency: ledgerAccounts.currency })
    .from(ledgerAccounts)
    .where(and(eq(ledgerAccounts.ownerUserId, userId), sql`${ledgerAccounts.code} like ${`customer:${userId}:%:available`}`))
    .groupBy(ledgerAccounts.currency);
  const present = new Set(rows.map((row) => row.currency));
  return ASSET_CODES.filter((asset) => present.has(asset));
}

export async function createStatement(input: {
  userId: string;
  currency: string;
  start: Date;
  endExclusive: Date;
  idempotencyKey?: string;
  supersedes?: string | null;
  supersessionReason?: string | null;
}) {
  if (!ASSET_CODES.includes(input.currency as AssetCode)) throw new Error("Unsupported currency");
  if (input.endExclusive <= input.start) throw new Error("End date must be after start date");
  const now = new Date();
  if (input.start > now || input.endExclusive > new Date(now.getTime() + 24 * 60 * 60 * 1000)) throw new Error("Statement period cannot be in the future");
  const days = Math.ceil((input.endExclusive.getTime() - input.start.getTime()) / 86_400_000);
  if (days > STATEMENT_MAX_PERIOD_DAYS) throw new Error(`Statement period exceeds the ${STATEMENT_MAX_PERIOD_DAYS}-day limit. Split the period into smaller ranges.`);

  const idempotencyKey = input.idempotencyKey ?? statementIdempotencyKey(input);
  if (!input.supersedes) {
    const [existing] = await db.select().from(accountStatements).where(and(
      eq(accountStatements.idempotencyKey, idempotencyKey),
      sql`${accountStatements.status} in ('requested','generating','issued')`,
    )).limit(1);
    if (existing) return existing;
  }

  const accountCode = `customer:${input.userId}:${input.currency}:available`;
  const [account] = await db.select().from(ledgerAccounts).where(eq(ledgerAccounts.code, accountCode)).limit(1);
  if (!account) throw new Error("No ledger account exists for this currency");

  const before = await db
    .select({ amount: sql<string>`coalesce(sum(${journalEntries.credit} - ${journalEntries.debit}), 0)::text` })
    .from(journalEntries)
    .innerJoin(journals, eq(journals.id, journalEntries.journalId))
    .where(and(eq(journalEntries.accountId, account.id), lt(journals.postedAt, input.start)));
  let running = parseDecimal(before[0]?.amount ?? "0");
  const opening = running;

  const entries = await db
    .select({
      date: journals.postedAt,
      description: journals.description,
      reference: journals.reference,
      debit: journalEntries.debit,
      credit: journalEntries.credit,
    })
    .from(journalEntries)
    .innerJoin(journals, eq(journals.id, journalEntries.journalId))
    .where(and(eq(journalEntries.accountId, account.id), gte(journals.postedAt, input.start), lt(journals.postedAt, input.endExclusive)))
    .orderBy(asc(journals.postedAt), asc(journalEntries.id))
    .limit(STATEMENT_MAX_ROWS + 1);
  if (entries.length > STATEMENT_MAX_ROWS) throw new Error(`Statement contains more than ${STATEMENT_MAX_ROWS} posted entries. Split the period into smaller ranges.`);

  let credits = 0n;
  let debits = 0n;
  const rows: StatementRow[] = entries.map((entry) => {
    const credit = parseDecimal(entry.credit);
    const debit = parseDecimal(entry.debit);
    credits += credit;
    debits += debit;
    running += credit - debit;
    return {
      date: entry.date.toISOString(),
      description: entry.description,
      reference: entry.reference,
      debit: debit > 0n ? amount(debit) : "0",
      credit: credit > 0n ? amount(credit) : "0",
      balance: amount(running),
    };
  });

  const [feeRow] = await db
    .select({ fee: sql<string>`coalesce(sum(${transactions.fee}), 0)::text` })
    .from(transactions)
    .where(and(eq(transactions.userId, input.userId), eq(transactions.asset, input.currency), eq(transactions.status, "completed"), gte(transactions.createdAt, input.start), lt(transactions.createdAt, input.endExclusive)));
  const fees = parseDecimal(feeRow?.fee ?? "0");
  const closing = running;
  const reference = `DF-STM-${input.start.toISOString().slice(0, 10).replaceAll("-", "")}-${input.currency}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const integrityHash = crypto.createHash("sha256").update(JSON.stringify({
    userId: input.userId,
    currency: input.currency,
    start: input.start.toISOString(),
    end: input.endExclusive.toISOString(),
    opening: amount(opening),
    credits: amount(credits),
    debits: amount(debits),
    closing: amount(closing),
    rows: rows.map((row) => [row.date, row.description, row.reference, row.debit, row.credit, row.balance]),
  })).digest("hex");

  const [statement] = await db.insert(accountStatements).values({
    reference,
    userId: input.userId,
    currency: input.currency,
    periodStart: input.start,
    periodEnd: input.endExclusive,
    openingBalance: amount(opening),
    closingBalance: amount(closing),
    totalCredits: amount(credits),
    totalDebits: amount(debits),
    totalFees: amount(fees),
    transactionCount: rows.length,
    integrityHash,
    rows,
    status: "requested",
    accountingPolicy: "available_ledger_v1",
    generationVersion: "statement-pdf-v1",
    idempotencyKey,
    supersedes: input.supersedes ?? null,
    supersessionReason: input.supersessionReason ?? null,
  }).onConflictDoNothing().returning();

  if (!statement) {
    const [existing] = await db.select().from(accountStatements).where(eq(accountStatements.idempotencyKey, idempotencyKey)).limit(1);
    if (existing) return existing;
    throw new Error("Statement generation conflict could not be resolved");
  }
  return statement;
}

export async function listStatements(userId: string) {
  return db.select().from(accountStatements).where(and(eq(accountStatements.userId, userId), eq(accountStatements.status, "issued"))).orderBy(sql`${accountStatements.generatedAt} desc`).limit(100);
}

export async function getStatement(userId: string, id: string) {
  const [statement] = await db.select().from(accountStatements).where(and(eq(accountStatements.id, id), eq(accountStatements.userId, userId), eq(accountStatements.status, "issued"))).limit(1);
  return statement ?? null;
}

export async function statementAccountHolder(userId: string) {
  const [user] = await db.select({ fullName: users.fullName, email: users.email, country: users.country }).from(users).where(eq(users.id, userId)).limit(1);
  return user ?? null;
}

export function paginateStatementRows(rows: StatementRow[], firstPage = 18, followingPages = 26): StatementRow[][] {
  if (!rows.length) return [[]];
  const pages: StatementRow[][] = [rows.slice(0, firstPage)];
  for (let index = firstPage; index < rows.length; index += followingPages) pages.push(rows.slice(index, index + followingPages));
  return pages;
}
