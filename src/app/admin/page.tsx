import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  circleMintDeposits,
  circleReconciliationIssues,
  circleTransactions,
  circleWallets,
  circleWebhookEvents,
  transactions,
  users,
  withdrawalRequests,
} from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { publicCircleConfig } from "@/lib/circle/config";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { circleEnvironmentLabel } from "@/lib/circle/health";

export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  await requireAdmin();
  const config = publicCircleConfig();
  const capabilities = getCircleCapabilities();
  const [
    [customers],
    [circleWalletsCount],
    [providerTransactions],
    [pendingWithdrawals],
    [events],
    [openIssues],
    [unmatchedReceipts],
    [ledgerTransactions],
  ] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(users),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(sql`${circleWallets.purpose} = 'customer'`),
    db.select({ n: sql<number>`count(*)::int` }).from(circleTransactions),
    db.select({ n: sql<number>`count(*)::int` }).from(withdrawalRequests).where(sql`${withdrawalRequests.status} in ('awaiting_approval','approved','submitted','submission_uncertain')`),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWebhookEvents),
    db.select({ n: sql<number>`count(*)::int` }).from(circleReconciliationIssues).where(sql`${circleReconciliationIssues.status} = 'open'`),
    db.select({ n: sql<number>`count(*)::int` }).from(circleMintDeposits).where(sql`${circleMintDeposits.allocationStatus} = 'unmatched'`),
    db.select({ n: sql<number>`count(*)::int` }).from(transactions),
  ]);

  return (
    <div className="max-w-[72rem]">
      <div className="eyebrow">Administration</div>
      <h1 className="mt-3 type-h1">Operational overview</h1>
      <p className="mt-3 max-w-[44rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Actual state from the DamFi ledger and the configured Circle environment. No demo figures. Provider capability,
        credentials and DamFi enablement are separate facts.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4 lg:grid-cols-8">
        {[
          ["Customers", customers.n],
          ["Circle wallets", circleWalletsCount.n],
          ["Ledger transactions", ledgerTransactions.n],
          ["Pending withdrawals", pendingWithdrawals.n],
          ["Circle transactions", providerTransactions.n],
          ["Webhook events", events.n],
          ["Open exceptions", openIssues.n],
          ["Unmatched receipts", unmatchedReceipts.n],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 amount-lg text-ink">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="eyebrow">Circle environment</div>
          <dl className="mt-3 divide-y divide-[var(--line)] text-[0.8125rem]">
            {[
              ["Environment", circleEnvironmentLabel()],
              ["Wallets", config.wallets.enabled ? (config.wallets.configured ? "Enabled" : "Enabled, not configured") : "Disabled"],
              ["Withdrawals", config.wallets.withdrawalsEnabled ? "Enabled" : "Disabled"],
              ["Wallet set", config.wallets.walletSetConfigured ? "Configured by deployment" : "Created on first wallet"],
              ["Circle Mint", config.mint.enabled ? (config.mint.configured ? "Enabled" : "Enabled, not configured") : "Disabled"],
              ["CPN payouts", capabilities.cpnPayouts.available ? "Available" : "Unavailable"],
            ].map(([key, value]) => (
              <div key={key} className="flex items-center justify-between gap-4 py-2.5">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
          <Link href="/admin/circle" className="link-underline mt-4 inline-block text-[0.75rem] font-medium text-ink-2">
            Open Circle operations
          </Link>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="eyebrow">Custody and settlement</div>
          <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-muted">
            Circle Wallets hold customer deposit addresses and DamFi treasury wallets. The DamFi double-entry ledger remains
            the source of truth for customer balances; Circle balances are provider evidence and are never copied into a
            customer account.
          </p>
          <Link href="/admin/ledger" className="link-underline mt-4 inline-block text-[0.75rem] font-medium text-ink-2">
            Review the ledger
          </Link>
        </section>
      </div>
    </div>
  );
}
