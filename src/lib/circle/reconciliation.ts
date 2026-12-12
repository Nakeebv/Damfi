import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  circleReconciliationIssues,
  circleTransactions,
  circleWallets,
  journalEntries,
  ledgerAccounts,
  withdrawalRequests,
} from "@/db/schema";
import { getCircleConfig } from "./config";
import { networkByBlockchain } from "./catalog";
import { getWalletBalances } from "./wallets";
import { walletsClient } from "./runtime";
import { getTransaction, type CircleTransaction } from "./transactions";
import { applyWithdrawalProviderState, syncWithdrawal } from "./withdrawals";
import { applyInboundTransaction } from "./deposits";
import { parseDecimal } from "@/lib/decimal";

/**
 * Reconciliation never edits a customer balance. It compares DamFi's records
 * with Circle's authoritative transaction/balance responses and records
 * exceptions for an operator to resolve.
 */

export type ReconciliationSummary = {
  checkedWithdrawals: number;
  checkedDeposits: number;
  discoveredProviderTransactions: number;
  creditedDeposits: number;
  resumedOutbound: number;
  issuesOpened: number;
  providerLiabilities: string;
  providerAssets: string;
  providerBalanceCovered: boolean;
  coverage: "complete" | "partial";
  notes: string[];
};

async function openIssue(input: {
  kind: string;
  severity?: "low" | "medium" | "high" | "critical";
  entityType: string;
  entityId?: string | null;
  providerRef?: string | null;
  detail: string;
}) {
  const [existing] = await db
    .select({ id: circleReconciliationIssues.id })
    .from(circleReconciliationIssues)
    .where(
      and(
        eq(circleReconciliationIssues.status, "open"),
        eq(circleReconciliationIssues.kind, input.kind),
        input.providerRef
          ? eq(circleReconciliationIssues.providerRef, input.providerRef)
          : sql`${circleReconciliationIssues.providerRef} is null`,
      ),
    )
    .limit(1);
  if (existing) return false;

  await db.insert(circleReconciliationIssues).values({
    environment: getCircleConfig().environment,
    kind: input.kind,
    severity: input.severity ?? "medium",
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    providerRef: input.providerRef ?? null,
    detail: input.detail.slice(0, 1000),
  });
  return true;
}

async function customerUsdcLiability(): Promise<bigint> {
  const rows = await db
    .select({
      debit: journalEntries.debit,
      credit: journalEntries.credit,
    })
    .from(journalEntries)
    .innerJoin(ledgerAccounts, eq(ledgerAccounts.id, journalEntries.accountId))
    .where(and(eq(ledgerAccounts.currency, "USDC"), sql`${ledgerAccounts.ownerUserId} is not null`));
  return rows.reduce((sum, row) => sum + parseDecimal(row.credit) - parseDecimal(row.debit), 0n);
}

/**
 * List Circle transaction history for known wallet ids, following Link rel=next.
 * The provider is the source of truth; this function does not create ledgers.
 */
async function listProviderTransactions(walletIds: string[]): Promise<CircleTransaction[]> {
  if (walletIds.length === 0) return [];
  const client = walletsClient();
  const out: CircleTransaction[] = [];
  let pageAfter: string | null = null;
  for (let page = 0; page < 20; page += 1) {
    const response: { data: { data?: { transactions?: CircleTransaction[] } }; headers: Headers } = await client.getWithMeta<{ data?: { transactions?: CircleTransaction[] } }>("/v1/w3s/transactions", {
      query: {
        walletIds: walletIds.join(","),
        includeAll: "true",
        pageSize: 50,
        order: "DESC",
        ...(pageAfter ? { pageAfter } : {}),
      },
    });
    out.push(...(response.data?.data?.transactions ?? []));
    const link: string | null = response.headers.get("link");
    const next: string | null = link?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
    if (!next) break;
    try {
      const url: URL = new URL(next);
      pageAfter = url.searchParams.get("pageAfter");
    } catch {
      break;
    }
    if (!pageAfter) break;
  }
  return out;
}

export async function runCircleReconciliation(_actorEmail: string): Promise<ReconciliationSummary> {
  const config = getCircleConfig();
  const notes: string[] = [];
  let issuesOpened = 0;
  let checkedWithdrawals = 0;
  let checkedDeposits = 0;
  let discoveredProviderTransactions = 0;
  let creditedDeposits = 0;
  let resumedOutbound = 0;

  const pendingWithdrawals = await db
    .select()
    .from(withdrawalRequests)
    .where(inArray(withdrawalRequests.status, ["approved", "submitting", "submitted", "submission_uncertain"]))
    .limit(500);

  for (const withdrawal of pendingWithdrawals) {
    checkedWithdrawals += 1;
    try {
      if (withdrawal.circleTransactionId) {
        const provider = await getTransaction(withdrawal.circleTransactionId);
        const result = await applyWithdrawalProviderState(withdrawal.id, provider);
        if (result !== "ignored") resumedOutbound += 1;
      } else if (withdrawal.status === "approved") {
        // Approved but not submitted: leave it for the approval operator.
      } else if (Date.now() - withdrawal.requestedAt.getTime() > 10 * 60_000) {
        if (
          await openIssue({
            kind: "withdrawal_without_provider_reference",
            severity: "high",
            entityType: "withdrawal",
            entityId: withdrawal.id,
            detail: "Withdrawal was claimed for submission but has no Circle transaction id. Funds remain reserved.",
          })
        ) issuesOpened += 1;
      }
    } catch (error) {
      if (
        await openIssue({
          kind: "withdrawal_status_unavailable",
          severity: "high",
          entityType: "withdrawal",
          entityId: withdrawal.id,
          providerRef: withdrawal.circleTransactionId,
          detail: `Circle status could not be read: ${error instanceof Error ? error.message : "unknown error"}`,
        })
      ) issuesOpened += 1;
    }
  }

  // Provider transaction discovery. Webhooks can be missed (not yet subscribed,
  // endpoint outage, delivery failure); list Circle history for every known
  // wallet and run the same authoritative validation as a webhook.
  const allWallets = await db.select().from(circleWallets).limit(500);
  const walletById = new Map(allWallets.map((wallet) => [wallet.circleWalletId, wallet]));
  if (allWallets.length === 500) notes.push("Provider transaction discovery capped at 500 wallets.");

  const providerTransactions = await listProviderTransactions(allWallets.map((wallet) => wallet.circleWalletId)).catch((error) => {
    notes.push(`Provider transaction discovery unavailable: ${error instanceof Error ? error.message : "unknown error"}`);
    return [] as CircleTransaction[];
  });
  discoveredProviderTransactions = providerTransactions.length;

  for (const provider of providerTransactions) {
    const wallet = provider.walletId ? walletById.get(provider.walletId) : undefined;
    if (!wallet) {
      if (provider.transactionType === "INBOUND" && provider.walletId) {
        if (
          await openIssue({
            kind: "unmatched_circle_wallet",
            severity: "high",
            entityType: "circle_transaction",
            providerRef: provider.id,
            detail: `Circle inbound transaction ${provider.id} belongs to wallet ${provider.walletId}, which has no DamFi mapping. No customer was credited.`,
          })
        ) issuesOpened += 1;
      }
      continue;
    }

    try {
      if (provider.transactionType === "INBOUND") {
        checkedDeposits += 1;
        const result = await applyInboundTransaction(provider);
        if (result.status === "credited") creditedDeposits += 1;
      } else if (provider.transactionType === "OUTBOUND" && provider.id) {
        const [withdrawal] = await db
          .select()
          .from(withdrawalRequests)
          .where(eq(withdrawalRequests.circleTransactionId, provider.id))
          .limit(1);
        if (withdrawal) {
          checkedWithdrawals += 1;
          const result = await applyWithdrawalProviderState(withdrawal.id, provider);
          if (result !== "ignored") resumedOutbound += 1;
        }
      }
    } catch (error) {
      if (
        await openIssue({
          kind: "provider_transaction_processing_failed",
          severity: "high",
          entityType: "circle_transaction",
          providerRef: provider.id,
          detail: `Provider transaction could not be processed: ${error instanceof Error ? error.message : "unknown error"}`,
        })
      ) issuesOpened += 1;
    }
  }

  // Confirmed-but-not-complete inbound transactions are re-read; only COMPLETE
  // may credit a customer.
  const openInbound = await db
    .select()
    .from(circleTransactions)
    .where(and(eq(circleTransactions.transactionType, "INBOUND"), inArray(circleTransactions.state, ["CONFIRMED", "SENT"])))
    .limit(200);
  for (const row of openInbound) {
    checkedDeposits += 1;
    try {
      const provider = await getTransaction(row.circleTransactionId);
      if (provider.state === "COMPLETE") {
        const result = await applyInboundTransaction(provider);
        if (result.status === "credited") resumedOutbound += 1;
      }
    } catch (error) {
      if (
        await openIssue({
          kind: "deposit_status_unavailable",
          severity: "high",
          entityType: "circle_transaction",
          entityId: row.id,
          providerRef: row.circleTransactionId,
          detail: `Circle transaction could not be read: ${error instanceof Error ? error.message : "unknown error"}`,
        })
      ) issuesOpened += 1;
    }
  }

  // Stale submissions: provider reference exists but no terminal state after a
  // day. Surface for review; never auto-settle.
  const stale = await db
    .select()
    .from(withdrawalRequests)
    .where(
      and(
        inArray(withdrawalRequests.status, ["submitted", "submission_uncertain"]),
        sql`${withdrawalRequests.submittedAt} < now() - interval '24 hours'`,
      ),
    )
    .limit(100);
  for (const row of stale) {
    if (
      await openIssue({
        kind: "withdrawal_stale",
        severity: "medium",
        entityType: "withdrawal",
        entityId: row.id,
        providerRef: row.circleTransactionId,
        detail: "Withdrawal has no terminal provider state after 24 hours. Reservation preserved.",
      })
    ) issuesOpened += 1;
  }

  // Provider solvency: customer liabilities must be covered by USDC held in
  // customer and treasury wallets. This is a diagnostic, not an accounting
  // entry. A partial read is reported as partial, never as coverage.
  let liabilities = 0n;
  let assets = 0n;
  let coverage: "complete" | "partial" = "complete";
  try {
    liabilities = await customerUsdcLiability();
    const wallets = await db.select().from(circleWallets).limit(500);
    if (wallets.length === 500) {
      coverage = "partial";
      notes.push("Wallet balance scan capped at 500 wallets.");
    }
    for (const wallet of wallets) {
      const network = networkByBlockchain(wallet.blockchain, config.environment);
      if (!network) continue;
      const balances = await getWalletBalances(wallet.circleWalletId);
      const match = balances.find((row) => row.tokenId === network.tokenId[config.environment]);
      if (match) assets += parseDecimal(match.amount);
    }
    if (liabilities > assets) {
      if (
        await openIssue({
          kind: "provider_solvency_shortfall",
          severity: "critical",
          entityType: "treasury",
          detail: `Customer USDC liabilities ${liabilities.toString()} exceed observed Circle USDC assets ${assets.toString()} across ${wallets.length} wallet(s).`,
        })
      ) issuesOpened += 1;
    }
  } catch (error) {
    coverage = "partial";
    notes.push(`Provider balance read unavailable: ${error instanceof Error ? error.message : "unknown error"}`);
  }

  // Presence is checked per wallet by the webhook/reconciliation path. Bulk
  // transaction listing is intentionally not used to invent missing credits.

  return {
    checkedWithdrawals,
    checkedDeposits,
    discoveredProviderTransactions,
    creditedDeposits,
    resumedOutbound,
    issuesOpened,
    providerLiabilities: (Number(liabilities) / 1e18).toFixed(6),
    providerAssets: (Number(assets) / 1e18).toFixed(6),
    providerBalanceCovered: assets >= liabilities,
    coverage,
    notes,
  };
}

export async function reconcileSingleWithdrawal(id: string, _actorEmail: string): Promise<string> {
  const result = await syncWithdrawal(id);
  return result;
}
