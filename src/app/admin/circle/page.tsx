import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { circleReconciliationIssues, circleTransactions, circleWallets, circleWebhookEvents, withdrawalRequests } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { publicCircleConfig } from "@/lib/circle/config";
import { getCircleReadiness } from "@/lib/circle/readiness-server";
import { listTreasuryRegistry } from "@/lib/circle/treasury";

export const dynamic = "force-dynamic";

const OVERALL_TONE: Record<string, string> = {
  VERIFIED: "border-positive/40 text-positive",
  AWAITING_EXTERNAL_ACTIVATION: "border-warning/40 text-warning",
  CONFIGURATION_INCOMPLETE: "border-warning/40 text-warning",
  BLOCKED: "border-negative/40 text-negative",
};

export default async function CircleOverviewPage() {
  await requireAdmin();
  const config = publicCircleConfig();
  const readiness = await getCircleReadiness();
  const [treasury, [wallets], [events], [issues], [pending]] = await Promise.all([
    listTreasuryRegistry(),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWallets).where(sql`${circleWallets.purpose} = 'customer'`),
    db.select({ n: sql<number>`count(*)::int` }).from(circleWebhookEvents),
    db.select({ n: sql<number>`count(*)::int` }).from(circleReconciliationIssues).where(sql`${circleReconciliationIssues.status} = 'open'`),
    db.select({ n: sql<number>`count(*)::int` }).from(withdrawalRequests).where(sql`${withdrawalRequests.status} in ('awaiting_approval','approved','submitted','submission_uncertain')`),
  ]);

  return (
    <div className="max-w-[86rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Integration overview</h1>
      <p className="mt-3 max-w-[54rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Circle is the provider for crypto wallets, deposits and on-chain execution. The DamFi ledger remains the source of
        truth for customer balances. Readiness below is evaluated locally and makes no Circle API call.
      </p>

      <section className={`mt-8 border p-5 ${OVERALL_TONE[readiness.overall] ?? "border-[var(--line)]"}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-muted">Pre-API readiness</div>
            <div className="mt-1 font-display text-[1.6rem] font-semibold tracking-[-0.02em] text-ink">
              {readiness.overall.replaceAll("_", " ")}
            </div>
            <p className="mt-2 max-w-[46rem] text-[0.8125rem] leading-relaxed text-ink-muted">
              Code implemented: {readiness.codeImplemented ? "yes" : "no"} · Configuration complete:{" "}
              {readiness.configurationComplete ? "yes" : "no"} · Credentials present:{" "}
              {readiness.credentialsPresent ? "yes" : "no"} · External verification: not attempted
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/circle/configuration" className="link-underline text-[0.75rem] font-medium text-ink-2">Configuration</Link>
            <Link href="/admin/circle/capabilities" className="link-underline text-[0.75rem] font-medium text-ink-2">Capabilities</Link>
            <Link href="/admin/circle/security" className="link-underline text-[0.75rem] font-medium text-ink-2">Security</Link>
            <Link href="/admin/circle/wallets" className="link-underline text-[0.75rem] font-medium text-ink-2">Wallets</Link>
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Environment", readiness.environmentLabel],
          ["Config version", `v${readiness.schemaVersion}`],
          ["Customer wallets", wallets.n],
          ["Treasury wallets", treasury.length],
          ["Webhook events", events.n],
          ["Open exceptions", issues.n],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{label}</div>
            <div className="mt-2 text-[1.05rem] font-semibold text-ink">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Readiness states</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Wallet capability", readiness.walletsReady ? "Ready locally" : "Not configured"],
              ["Deposit path", readiness.depositsReady ? "Ready locally" : "Not configured"],
              ["Withdrawal path", readiness.withdrawalsReady ? "Ready locally" : "Not configured"],
              ["Mint", readiness.mintReady ? "Ready locally" : "Not configured"],
              ["Webhook preparation", readiness.webhookReady ? "Ready locally" : "Not configured"],
              ["Reconciliation", readiness.reconciliationReady ? "Ready locally" : "Not configured"],
              ["External verification", "Not attempted (pre-API phase)"],
              ["Operational ready", "No"],
            ].map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Activation blockers</div>
          {readiness.blockers.length ? (
            <ul className="divide-y divide-[var(--line)]">
              {readiness.blockers.map((blocker) => (
                <li key={blocker} className="px-4 py-2.5 text-[0.75rem] leading-relaxed text-ink-muted">{blocker}</li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-3 text-[0.8125rem] text-ink-muted">
              No local blocker. External API and webhook verification is still required before activation.
            </p>
          )}
        </section>
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
          <div className="text-[0.875rem] font-semibold">Capability readiness</div>
          <Link href="/admin/circle/capabilities" className="link-underline text-[0.75rem] font-medium text-ink-2">Full matrix</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[64rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>{["Capability", "Status", "Configured", "Approval", "Blockers"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {readiness.capabilities.slice(0, 14).map((entry) => (
                <tr key={entry.id}>
                  <td className="p-3 font-medium text-ink-2">{entry.name}</td>
                  <td className="p-3 font-mono text-[0.625rem] uppercase tracking-[0.04em]">{entry.status.replaceAll("_", " ")}</td>
                  <td className="p-3">{entry.configured ? "Yes" : "No"}</td>
                  <td className="p-3 font-mono text-[0.625rem]">{entry.accountApproval.replaceAll("_", " ")}</td>
                  <td className="max-w-[26rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">
                    {entry.blockers[0] ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Circle environment</div>
          <dl className="divide-y divide-[var(--line)] px-4 text-[0.8125rem]">
            {[
              ["Environment", config.environmentLabel],
              ["Wallets API", config.wallets.baseUrl],
              ["Wallets enabled", config.wallets.enabled ? "Yes" : "No"],
              ["Wallets configured", config.wallets.configured ? "Yes" : "No"],
              ["Account approval recorded", config.wallets.accountApproved ? "Yes" : "No"],
              ["Gas Station acknowledged", config.wallets.gasStationEnabled ? "Yes" : "No"],
              ["Mint enabled", config.mint.enabled ? "Yes" : "No"],
              ["Emergency stop", config.emergencyDisabled ? "ON" : "Off"],
            ].map(([key, value]) => (
              <div key={key} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-ink-muted">{key}</dt>
                <dd className="break-all font-mono text-[0.6875rem] text-ink-2">{value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="border border-[var(--line)] bg-[var(--surface)]">
          <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Webhook and reconciliation</div>
          <ul className="divide-y divide-[var(--line)] text-[0.8125rem]">
            <li className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-ink-muted">Endpoint</span>
              <span className="break-all font-mono text-[0.625rem] text-ink-2">{readiness.webhook.endpoint ?? "Not configured"}</span>
            </li>
            <li className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-ink-muted">Signature verification</span>
              <span className="font-mono text-[0.625rem] text-ink-2">ECDSA-SHA256 (configured at receipt)</span>
            </li>
            <li className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-ink-muted">Subscription</span>
              <span className="font-mono text-[0.625rem] text-ink-2">Not registered</span>
            </li>
            <li className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-ink-muted">Delivery verified</span>
              <span className="font-mono text-[0.625rem] text-ink-2">No</span>
            </li>
          </ul>
          <div className="flex flex-wrap gap-3 border-t border-[var(--line)] px-4 py-3">
            <Link href="/admin/circle/webhooks" className="link-underline text-[0.75rem] font-medium text-ink-2">Webhook events</Link>
            <Link href="/admin/circle/reconciliation" className="link-underline text-[0.75rem] font-medium text-ink-2">Reconciliation</Link>
          </div>
        </section>
      </div>

      <p className="mt-6 border-t border-[var(--line)] pt-4 text-[0.75rem] leading-relaxed text-ink-muted">
        Pending withdrawals: {pending.n}. This overview does not probe Circle. Health checks against the provider are disabled
        until a separate controlled activation phase.
      </p>
    </div>
  );
}
