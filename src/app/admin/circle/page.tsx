import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { circleReconciliationIssues, circleTransactions, circleWallets, circleWebhookEvents, withdrawalRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { publicCircleConfig } from "@/lib/circle/config";
import { getCircleCapabilities } from "@/lib/circle/capabilities";
import { checkCircleHealth, circleEnvironmentLabel } from "@/lib/circle/health";
import { listTreasuryWallets } from "@/lib/circle/wallets";

export const dynamic = "force-dynamic";

export default async function CircleOverviewPage() {
  await requireAdmin();
  const config = publicCircleConfig();
  const capabilities = getCircleCapabilities();
  const [health, treasury, [wallets], [events], [issues], [pending]] = await Promise.all([
    checkCircleHealth(),
    listTreasuryWallets(),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(sql`${circleWallets.purpose} = 'customer'`),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWebhookEvents),
    db.select({ n: sql<number>`count(*)::int` }).from(circleReconciliationIssues).where(sql`${circleReconciliationIssues.status} = 'open'`),
    db.select({ n: sql<number>`count(*)::int` }).from(withdrawalRequests).where(sql`${withdrawalRequests.status} in ('awaiting_approval','approved','submitted','submission_uncertain')`),
  ]);

  return (
    <div className="max-w-[82rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Integration overview</h1>
      <p className="mt-3 max-w-[50rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Circle is the provider for crypto wallets, deposits and on-chain execution. The DamFi ledger remains the source of
        truth for customer balances. This page shows configuration and real operational state; it never contains credentials.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-5">
        {[
          ["Customer wallets", wallets.n],
          ["Treasury wallets", treasury.length],
          ["Webhook events", events.n],
          ["Open exceptions", issues.n],
          ["Pending withdrawals", pending.n],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 amount-lg text-ink">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Configuration</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Environment", circleEnvironmentLabel()],
              ["Wallets API", config.wallets.baseUrl],
              ["Wallets enabled", config.wallets.enabled ? "Yes" : "No"],
              ["Wallets configured", config.wallets.configured ? "Yes" : "No"],
              ["Withdrawals", config.wallets.withdrawalsEnabled ? "Enabled" : "Disabled"],
              ["Wallet set id", config.wallets.walletSetConfigured ? "Provided by deployment" : "Created on first wallet"],
              ["Mint API", config.mint.baseUrl],
              ["Mint enabled", config.mint.enabled ? "Yes" : "No"],
              ["Mint configured", config.mint.configured ? "Yes" : "No"],
              ["Redemptions", config.mint.redemptionsEnabled ? "Enabled" : "Disabled"],
            ].map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="break-all font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Read-only health checks</div>
          <ul className="divide-y divide-[var(--line)]">
            {health.map((check) => (
              <li key={check.product} className="px-4 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-2">{check.product}</span>
                  <span className={check.ok === true ? "tag border-positive/30 text-positive" : check.ok === false ? "tag border-negative/30 text-negative" : "tag"}>
                    {check.ok === true ? "Authenticated" : check.ok === false ? "Failed" : check.configured ? "Not checked" : "Not configured"}
                  </span>
                </div>
                <div className="mt-1 text-[0.75rem] leading-relaxed text-ink-muted">
                  {check.detail ?? "No detail returned."}
                  {check.latencyMs !== null ? ` · ${check.latencyMs}ms` : ""}
                </div>
              </li>
            ))}
          </ul>
          <p className="border-t border-[var(--line)] px-4 py-3 text-[0.6875rem] leading-relaxed text-ink-muted">
            A successful read proves credentials can reach the API. It does not prove that every product is enabled for the
            account or that funds can move.
          </p>
        </section>
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Product capability</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>{["Product", "Available", "Configured", "Reason"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {[
                ["Circle Wallets", capabilities.wallets],
                ["Crypto deposits", capabilities.deposits],
                ["Crypto withdrawals", capabilities.withdrawals],
                ["Mint balances", capabilities.mintBalances],
                ["Mint funding", capabilities.mintFundingInstructions],
                ["Mint redemptions", capabilities.mintRedemptions],
                ["CPN payouts", capabilities.cpnPayouts],
                ["CCTP", capabilities.cctp],
                ["Conversion", capabilities.conversion],
              ].map(([label, status]) => {
                const s = status as { available: boolean; configured: boolean; reason: string | null };
                return (
                  <tr key={String(label)}>
                    <td className="p-3 font-medium text-ink-2">{label as string}</td>
                    <td className="p-3">{s.available ? "Yes" : "No"}</td>
                    <td className="p-3">{s.configured ? "Yes" : "No"}</td>
                    <td className="max-w-[32rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">{s.reason ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-[0.875rem] font-semibold">Treasury wallets</div>
          {treasury.length ? (
            <ul className="mt-3 divide-y divide-[var(--line)]">
              {treasury.map((wallet) => (
                <li key={wallet.id} className="py-2.5">
                  <div className="font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-muted">{wallet.blockchain}</div>
                  <div className="mt-1 break-all font-mono text-[0.6875rem] text-ink-2">{wallet.address}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-[0.75rem] leading-relaxed text-ink-muted">
              No treasury wallet is registered. Withdrawals use the customer&apos;s own Circle wallet until an operator creates one.
            </p>
          )}
          <Link href="/admin/circle/withdrawals" className="link-underline mt-3 inline-block text-[0.75rem] font-medium text-ink-2">
            Withdrawal queue
          </Link>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="text-[0.875rem] font-semibold">Webhook and reconciliation</div>
          <p className="mt-2 text-[0.75rem] leading-relaxed text-ink-muted">
            Circle signs every v2 notification with ECDSA-SHA256. DamFi verifies the raw body, stores the event, then fetches
            the authoritative transaction before posting anything.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/admin/circle/webhooks" className="link-underline text-[0.75rem] font-medium text-ink-2">Webhook events</Link>
            <Link href="/admin/circle/reconciliation" className="link-underline text-[0.75rem] font-medium text-ink-2">Reconciliation</Link>
          </div>
        </section>
      </div>
    </div>
  );
}
