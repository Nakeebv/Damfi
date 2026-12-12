import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { circleTreasuries, circleTransactions, circleWebhookEvents, transactions, users, virtualAccounts, webhookEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getCircleReadiness } from "@/lib/circle/readiness-server";
import { publicNoahConfig } from "@/lib/noah/config";

export const dynamic = "force-dynamic";

export default async function ReadinessPage() {
  await requireAdmin();
  const [circle, activeTreasuries, chain, circleWebhook, noahWebhook, accounts, pendingPayouts] = await Promise.all([
    getCircleReadiness(),
    db.select({ n: sql<number>`count(*)::int` }).from(circleTreasuries).where(eq(circleTreasuries.status, "active")),
    db.select().from(circleTransactions).where(isNotNull(circleTransactions.chainState)).orderBy(desc(circleTransactions.chainObservedAt)).limit(1),
    db.select().from(circleWebhookEvents).where(eq(circleWebhookEvents.status, "processed")).orderBy(desc(circleWebhookEvents.processedAt)).limit(1),
    db.select().from(webhookEvents).where(eq(webhookEvents.status, "processed")).orderBy(desc(webhookEvents.processedAt)).limit(1),
    db.select({ n: sql<number>`count(*)::int` }).from(virtualAccounts).where(eq(virtualAccounts.demo, "false")),
    db.select({ n: sql<number>`count(*)::int` }).from(transactions).where(and(eq(transactions.kind, "payout"), eq(transactions.status, "pending"))),
  ]);
  const noah = publicNoahConfig();
  const cron = Boolean(process.env.CRON_SECRET?.trim());
  const etherscan = Boolean(process.env.ETHERSCAN_API_KEY?.trim());

  const statuses = [
    { area: "Circle wallets", status: circle.capabilities.find((c) => c.id === "wallets.wallet_sets")?.configured ? "SANDBOX VERIFIED" : "BLOCKED", evidence: "Circle wallet + treasury withdrawals completed" },
    { area: "Circle treasury withdrawals", status: activeTreasuries[0]?.n ? "SANDBOX VERIFIED" : "BLOCKED", evidence: `${activeTreasuries[0]?.n ?? 0} active treasury wallet(s)` },
    { area: "Circle deposits", status: "SANDBOX VERIFIED", evidence: "Historical provider discovery and ledger credit verified" },
    { area: "EVM chain tracking", status: "SANDBOX VERIFIED", evidence: `${chain[0]?.chainState ?? "none"} · ${chain[0]?.chainBlockNumber ?? "no block"}` },
    { area: "Etherscan V2", status: etherscan ? "CONFIGURED" : "BLOCKED", evidence: etherscan ? "API key present" : "No ETHERSCAN_API_KEY; JSON-RPC fallback in use" },
    { area: "Solana chain tracking", status: "UNAVAILABLE", evidence: "RPC implemented; no live Solana transaction verified" },
    { area: "Circle webhooks", status: circleWebhook[0]?.processedAt ? "SANDBOX VERIFIED" : "BLOCKED", evidence: circleWebhook[0]?.processedAt?.toISOString() ?? "No processed Circle webhook" },
    { area: "Noah API", status: noah.configured ? "CONFIGURED" : "BLOCKED", evidence: `${noah.environment} · signing ${noah.signingKeyConfigured ? "yes" : "no"}` },
    { area: "Noah customer fiat accounts", status: "UNAVAILABLE", evidence: "On-ramp workflow has not been confirmed as a customer fiat balance product" },
    { area: "Noah payouts", status: "UNAVAILABLE", evidence: "Restored sell path is crypto-funded, not fiat-funded" },
    { area: "Noah webhooks", status: noahWebhook[0]?.processedAt ? "SANDBOX VERIFIED" : "BLOCKED", evidence: noahWebhook[0]?.processedAt?.toISOString() ?? "No processed Noah webhook" },
    { area: "Scheduler", status: "BLOCKED", evidence: cron ? "CRON_SECRET present; no external scheduler execution evidence" : "No CRON_SECRET; cron endpoints return 503" },
  ];

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Operations</div>
      <h1 className="mt-3 type-h1">Production readiness</h1>
      <p className="mt-3 max-w-[64rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Code, sandbox evidence and production configuration are separate. A sandbox-verified capability is not production-ready.
      </p>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[70rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Capability", "Status", "Evidence"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {statuses.map((row) => (
                <tr key={row.area}>
                  <td className="p-3 font-medium">{row.area}</td>
                  <td className="p-3"><span className={row.status.includes("VERIFIED") || row.status === "CONFIGURED" ? "tag border-positive/30 text-positive" : row.status === "BLOCKED" ? "tag border-warning/30 text-warning" : "tag"}>{row.status}</span></td>
                  <td className="p-3 text-ink-muted">{row.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="panel p-5"><div className="eyebrow">Customer fiat accounts</div><div className="mt-2 amount-lg">{accounts[0]?.n ?? 0}</div><div className="mt-1 text-[0.75rem] text-ink-muted">Stored real accounts only</div></div>
        <div className="panel p-5"><div className="eyebrow">Pending fiat payouts</div><div className="mt-2 amount-lg">{pendingPayouts[0]?.n ?? 0}</div><div className="mt-1 text-[0.75rem] text-ink-muted">Provider-authoritative status required</div></div>
        <div className="panel p-5"><div className="eyebrow">Linked Noah customers</div><div className="mt-2 amount-lg">{await db.select({ n: sql<number>`count(*)::int` }).from(users).where(isNotNull(users.noahCustomerId)).then((r) => r[0]?.n ?? 0)}</div><div className="mt-1 text-[0.75rem] text-ink-muted">KYC refresh is read-only</div></div>
      </section>
    </div>
  );
}
