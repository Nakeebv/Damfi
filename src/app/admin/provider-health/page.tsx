import { sql } from "drizzle-orm";
import { db } from "@/db";
import { webhookEvents } from "@/db/schema";
import { requireAdmin } from "@/lib/admin-access";
import { getProviderConfig } from "@/lib/env";
import { checkProviderHealth } from "@/lib/provider-health";
import { CONVERSION_STATUS } from "@/lib/conversion";
import { isNoahLive, noahApi, noahCircuitState } from "@/lib/noah";

export const dynamic = "force-dynamic";

export default async function ProviderHealthPage() {
  await requireAdmin();
  const provider = getProviderConfig();
  const webhook = await db
    .select({ n: sql<number>`count(*)::int`, last: sql<Date | null>`max(${webhookEvents.createdAt})` })
    .from(webhookEvents);
  const { authState, channelsState, elapsed } = await checkProviderHealth();
  const circuit = noahCircuitState();
  let treasury: { CryptoCurrency: string; Available: string; Total: string }[] = [];
  let treasuryError: string | null = null;
  if (isNoahLive()) {
    try {
      const balances = await noahApi.balances();
      treasury = balances.Items ?? [];
    } catch (error) {
      treasuryError = error instanceof Error ? error.message : "Provider balance read failed";
    }
  }

  return (
    <div className="max-w-[72rem]">
      <div className="eyebrow">Provider health</div>
      <h1 className="mt-3 type-h1">Noah connectivity and services</h1>
      <p className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Read-only checks. Secrets are never rendered. A healthy authentication does not establish that any rail or
        conversion product is enabled.
      </p>
      <dl className="mt-8 divide-y divide-[var(--line)] border border-[var(--line)] bg-[var(--surface)] px-4 text-[0.8125rem]">
        {[
          ["Environment", provider.environment],
          ["Configured", provider.configured ? "Yes" : "No"],
          ["Base URL", provider.baseUrl],
          ["Request signing", provider.signingKey ? "Configured" : "Not configured"],
          ["Webhook override key", provider.webhookPublicKey ? "Configured" : "Published key"],
          ["Authentication", authState],
          ["Channel/country read", channelsState],
          ["Latency", elapsed + "ms"],
          ["Circuit breaker", circuit.state + " (failures " + circuit.failures + ")"],
          ["Webhook events received", String(webhook[0]?.n ?? 0)],
          ["Last webhook", webhook[0]?.last ? new Date(webhook[0].last).toISOString() : "None"],
          ["Currency conversion", "PROVIDER_UNAVAILABLE"],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-ink-muted">{k}</dt>
            <dd className="break-all font-mono text-[0.6875rem] text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3">
          <div className="text-[0.875rem] font-semibold text-ink">Noah business treasury balances</div>
          <div className="mt-1 text-[0.75rem] text-ink-muted">Provider-owned business balances. Never customer liabilities and never added to customer balances.</div>
        </div>
        {treasuryError ? (
          <p className="p-4 text-[0.8125rem] text-negative">{treasuryError}</p>
        ) : treasury.length ? (
          <table className="w-full text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr><th className="p-3 font-medium">Asset</th><th className="p-3 font-medium text-right">Available</th><th className="p-3 font-medium text-right">Total</th></tr></thead>
            <tbody className="divide-y divide-[var(--line)]">{treasury.map((b) => <tr key={b.CryptoCurrency}><td className="p-3 font-mono text-[0.6875rem]">{b.CryptoCurrency}</td><td className="p-3 text-right font-mono text-[0.6875rem]">{b.Available}</td><td className="p-3 text-right font-mono text-[0.6875rem]">{b.Total}</td></tr>)}</tbody>
          </table>
        ) : (
          <p className="p-4 text-[0.8125rem] text-ink-muted">No business treasury balances returned. This is why USDC_TEST preparation cannot obtain a current account balance.</p>
        )}
      </section>
      <div className="mt-4 border border-[var(--line)] bg-[var(--surface)] p-4 text-[0.8125rem] leading-relaxed text-ink-muted">
        <span className="font-semibold text-ink">Conversion:</span> {CONVERSION_STATUS.adminReason}
      </div>
    </div>
  );
}
