import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { journalEntries, journals, ledgerAccounts } from "@/db/schema";
import { ApiError } from "./http";
import type { Tx } from "./ledger";
import type { AssetCode } from "./assets";
import { parseDecimal, toDbFixed8, fromDb, formatDecimal } from "./decimal";

export type LedgerAccountType = "asset" | "liability" | "equity" | "revenue" | "expense";

export const SYSTEM_ACCOUNTS = {
  sandboxFunding: (asset: string) => `system:sandbox-funding:${asset}`,
  providerClearing: (asset: string) => `system:provider-clearing:${asset}`,
  providerSettlement: (asset: string) => `system:provider-settlement:${asset}`,
  feeRevenue: (asset: string) => `system:fee-revenue:${asset}`,
  providerExpense: (asset: string) => `system:provider-expense:${asset}`,
  networkFeeExpense: (asset: string) => `system:network-fee-expense:${asset}`,
  suspense: (asset: string) => `system:suspense:${asset}`,
  circleClearing: (asset: string) => `system:circle-clearing:${asset}`,
  circleMintCash: (currency: string) => `system:circle-mint-cash:${currency}`,
} as const;

export function customerAccountCode(userId: string, asset: string) {
  return `customer:${userId}:${asset}:available`;
}

export function customerReservedAccountCode(userId: string, asset: string) {
  return `customer:${userId}:${asset}:reserved`;
}

type AccountSpec = {
  code: string;
  name: string;
  type: LedgerAccountType;
  currency: string;
  ownerUserId?: string | null;
  isSystem?: boolean;
};

type EntrySpec = AccountSpec & {
  /** Decimal string or a legacy Number. Strings are exact; Number is parsed to its shortest decimal. */
  debit?: number | string;
  credit?: number | string;
};

export class DuplicateJournalError extends Error {
  journalId: string;
  constructor(journalId: string) {
    super("A journal with this idempotency key already exists");
    this.name = "DuplicateJournalError";
    this.journalId = journalId;
  }
}

async function ensureAccount(tx: Tx, spec: AccountSpec): Promise<string> {
  const [inserted] = await tx
    .insert(ledgerAccounts)
    .values({
      code: spec.code,
      name: spec.name,
      type: spec.type,
      currency: spec.currency,
      ownerUserId: spec.ownerUserId ?? null,
      isSystem: spec.isSystem ?? false,
    })
    .onConflictDoNothing({ target: ledgerAccounts.code })
    .returning({ id: ledgerAccounts.id });
  if (inserted) return inserted.id;
  const [existing] = await tx
    .select({ id: ledgerAccounts.id, type: ledgerAccounts.type, currency: ledgerAccounts.currency })
    .from(ledgerAccounts)
    .where(eq(ledgerAccounts.code, spec.code))
    .limit(1);
  if (!existing) throw new ApiError(500, "Ledger account could not be created");
  if (existing.type !== spec.type || existing.currency !== spec.currency) {
    throw new ApiError(500, "Ledger account classification conflict");
  }
  return existing.id;
}

export async function ensureCustomerAccount(tx: Tx, userId: string, asset: AssetCode | string) {
  return ensureAccount(tx, {
    code: customerAccountCode(userId, asset),
    name: `Customer ${asset} available balance`,
    type: "liability",
    currency: asset,
    ownerUserId: userId,
  });
}

/**
 * Post one balanced journal. The transaction is the caller's DB transaction;
 * journal and entries are written atomically with any balance projection.
 * A deferred database trigger re-checks balance at commit.
 */
export async function postJournal(
  tx: Tx,
  input: {
    reference: string;
    kind: string;
    description: string;
    idempotencyKey?: string | null;
    metadata?: Record<string, unknown>;
    entries: EntrySpec[];
  },
): Promise<{ journalId: string }> {
  if (!input.entries.length) throw new ApiError(500, "A journal requires at least one entry");

  if (input.idempotencyKey) {
    const [existing] = await tx
      .select({ id: journals.id })
      .from(journals)
      .where(eq(journals.idempotencyKey, input.idempotencyKey))
      .limit(1);
    if (existing) throw new DuplicateJournalError(existing.id);
  }

  const totals = new Map<string, { debit: bigint; credit: bigint }>();
  for (const entry of input.entries) {
    let debit: bigint;
    let credit: bigint;
    try {
      debit = parseDecimal(entry.debit ?? 0);
      credit = parseDecimal(entry.credit ?? 0);
    } catch {
      throw new ApiError(500, "Journal amount is not a valid decimal");
    }
    if (debit < 0n || credit < 0n) throw new ApiError(500, "Journal amounts cannot be negative");
    if (debit > 0n && credit > 0n) throw new ApiError(500, "A journal entry cannot be both debit and credit");
    if (debit === 0n && credit === 0n) throw new ApiError(500, "A journal entry requires a debit or credit");
    const cur = totals.get(entry.currency) ?? { debit: 0n, credit: 0n };
    cur.debit += debit;
    cur.credit += credit;
    totals.set(entry.currency, cur);
  }
  for (const [currency, t] of totals) {
    if (t.debit !== t.credit) {
      throw new ApiError(500, `Unbalanced journal for ${currency}`);
    }
  }

  const [journal] = await tx
    .insert(journals)
    .values({
      reference: input.reference,
      kind: input.kind,
      description: input.description,
      idempotencyKey: input.idempotencyKey ?? null,
      metadata: input.metadata ?? {},
    })
    .returning({ id: journals.id });

  for (const entry of input.entries) {
    const accountId = await ensureAccount(tx, entry);
    await tx.insert(journalEntries).values({
      journalId: journal.id,
      accountId,
      currency: entry.currency,
      debit: toDbFixed8(parseDecimal(entry.debit ?? 0)),
      credit: toDbFixed8(parseDecimal(entry.credit ?? 0)),
    });
  }

  return { journalId: journal.id };
}

/** Move available customer funds into a reserved liability before a provider write. */
export async function reserveCustomerFunds(
  tx: Tx,
  input: { userId: string; asset: string; amount: number | string; reference: string; idempotencyKey?: string | null; metadata?: Record<string, unknown> },
) {
  return postJournal(tx, {
    reference: input.reference,
    kind: "payout_reserve",
    description: `Reserve ${input.asset} for pending provider operation`,
    idempotencyKey: input.idempotencyKey ?? null,
    metadata: input.metadata,
    entries: [
      {
        code: customerAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} available balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        debit: input.amount,
      },
      {
        code: customerReservedAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} reserved balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        credit: input.amount,
      },
    ],
  });
}

/** Recognize provider settlement: reserved liability becomes a provider claim. */
export async function settleCustomerReserve(
  tx: Tx,
  input: { userId: string; asset: string; amount: number | string; reference: string; idempotencyKey?: string | null; metadata?: Record<string, unknown> },
) {
  return postJournal(tx, {
    reference: input.reference,
    kind: "payout_settlement",
    description: `Recognize ${input.asset} provider settlement`,
    idempotencyKey: input.idempotencyKey ?? null,
    metadata: input.metadata,
    entries: [
      {
        code: customerReservedAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} reserved balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        debit: input.amount,
      },
      {
        code: SYSTEM_ACCOUNTS.providerClearing(input.asset),
        name: `Provider clearing (${input.asset})`,
        type: "asset",
        currency: input.asset,
        isSystem: true,
        credit: input.amount,
      },
    ],
  });
}

/** Release a reservation back to available after a confirmed provider rejection. */
export async function releaseCustomerReserve(
  tx: Tx,
  input: { userId: string; asset: string; amount: number | string; reference: string; idempotencyKey?: string | null; metadata?: Record<string, unknown> },
) {
  return postJournal(tx, {
    reference: input.reference,
    kind: "payout_release",
    description: `Release reserved ${input.asset}`,
    idempotencyKey: input.idempotencyKey ?? null,
    metadata: input.metadata,
    entries: [
      {
        code: customerReservedAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} reserved balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        debit: input.amount,
      },
      {
        code: customerAccountCode(input.userId, input.asset),
        name: `Customer ${input.asset} available balance`,
        type: "liability",
        currency: input.asset,
        ownerUserId: input.userId,
        credit: input.amount,
      },
    ],
  });
}

/** Append a reversing journal; never update a posted entry in place. */
export async function reverseJournal(
  tx: Tx,
  originalJournalId: string,
  input: { reference: string; description: string; idempotencyKey?: string | null; metadata?: Record<string, unknown> },
) {
  const rows = await tx
    .select({
      accountId: journalEntries.accountId,
      currency: journalEntries.currency,
      debit: journalEntries.debit,
      credit: journalEntries.credit,
      code: ledgerAccounts.code,
      name: ledgerAccounts.name,
      type: ledgerAccounts.type,
      ownerUserId: ledgerAccounts.ownerUserId,
      isSystem: ledgerAccounts.isSystem,
    })
    .from(journalEntries)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalEntries.accountId))
    .where(eq(journalEntries.journalId, originalJournalId));
  if (!rows.length) throw new ApiError(500, "Original journal has no entries");

  const { journalId } = await postJournal(tx, {
    ...input,
    kind: "reversal",
    entries: rows.map((r) => ({
      code: r.code,
      name: r.name,
      type: r.type as LedgerAccountType,
      currency: r.currency,
      ownerUserId: r.ownerUserId,
      isSystem: r.isSystem,
      debit: r.credit,
      credit: r.debit,
    })),
  });
  await tx.update(journals).set({ status: "reversed" }).where(eq(journals.id, originalJournalId));
  await tx.update(journals).set({ reversalOf: originalJournalId }).where(eq(journals.id, journalId));
  return { journalId };
}

/** Read the customer liability balance directly from the journal. */
export async function customerJournalBalance(userId: string, asset: string): Promise<number> {
  const exact = await customerJournalBalanceExact(userId, asset);
  return Number(formatDecimal(exact));
}

/** Exact customer liability balance read from the journal, in 18-decimal units. */
export async function customerJournalBalanceExact(userId: string, asset: string): Promise<bigint> {
  const entries = await db
    .select({ debit: journalEntries.debit, credit: journalEntries.credit })
    .from(journalEntries)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalEntries.accountId))
    .where(and(eq(ledgerAccounts.ownerUserId, userId), eq(ledgerAccounts.currency, asset)));
  return entries.reduce((sum, e) => sum + fromDb(e.credit) - fromDb(e.debit), 0n);
}
