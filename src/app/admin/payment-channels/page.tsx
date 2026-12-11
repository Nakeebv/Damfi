import { requireAdmin } from "@/lib/admin-access";
import { isNoahLive, noahApi, noahCrypto } from "@/lib/noah";
import { RAIL_CAPABILITIES } from "@/lib/rail-capabilities";

export const dynamic = "force-dynamic";

const QUERIES = [
  { label: "United States · USD", country: "US", currency: "USD" },
  { label: "Nigeria · NGN", country: "NG", currency: "NGN" },
];

export default async function PaymentChannelsPage() {
  await requireAdmin();
  const results: { label: string; state: "ok" | "error" | "off"; items?: Record<string, unknown>[]; error?: string }[] = [];

  for (const q of QUERIES) {
    if (!isNoahLive()) {
      results.push({ label: q.label, state: "off", error: "Provider is not configured." });
      continue;
    }
    try {
      const r = await noahApi.sellChannels({
        Country: q.country,
        FiatCurrency: q.currency,
        CryptoCurrency: noahCrypto("USDC"),
        FiatAmount: "100",
      });
      results.push({ label: q.label, state: "ok", items: r.Items ?? [] });
    } catch (error) {
      results.push({ label: q.label, state: "error", error: error instanceof Error ? error.message : "Provider request failed" });
    }
  }

  return (
    <div className="max-w-[88rem]">
      <div className="eyebrow">Payment channels</div>
      <h1 className="mt-3 type-h1">Live provider channels</h1>
      <p className="mt-3 max-w-[48rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        These are business-scoped Noah channel responses, not proof of an individual customer&apos;s eligibility. A
        customer-specific quote must be requested before a transfer can proceed. Channel IDs are never hardcoded.
      </p>

      <section className="mt-8 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Observed rail registry · 2026-12-05</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[62rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Rail", "Currency", "Observed status", "Detail", "Evidence"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {RAIL_CAPABILITIES.map((rail) => (
                <tr key={rail.rail + rail.currency}>
                  <td className="p-3 font-medium text-ink-2">{rail.rail}</td>
                  <td className="p-3 font-mono text-[0.6875rem]">{rail.currency}</td>
                  <td className="p-3 font-mono text-[0.625rem] uppercase text-ink-muted">{rail.status}</td>
                  <td className="max-w-[24rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">{rail.detail}</td>
                  <td className="max-w-[20rem] p-3 font-mono text-[0.5625rem] text-ink-faint">{rail.evidence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-8 space-y-6">
        {results.map((r) => (
          <section key={r.label} className="border border-[var(--line)] bg-[var(--surface)]">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] px-4 py-3">
              <div className="text-[0.875rem] font-semibold text-ink">{r.label}</div>
              <span className="tag">{r.state === "ok" ? (r.items?.length ?? 0) + " channels" : r.state.toUpperCase()}</span>
            </div>
            {r.state === "ok" ? (
              r.items?.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[62rem] text-left text-[0.8125rem]">
                    <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Method", "Channel ID", "Country", "Currency", "Fee pct", "Fee fixed", "Min", "Max"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
                    <tbody className="divide-y divide-[var(--line)]">
                      {r.items.map((it) => {
                        const feeConfig = (it.FeeConfig ?? {}) as Record<string, unknown>;
                        const limits = (it.Limits ?? {}) as Record<string, unknown>;
                        return (
                          <tr key={String(it.ID)}>
                            <td className="p-3 font-medium text-ink-2">{String(it.PaymentMethodType ?? "—")}</td>
                            <td className="p-3 font-mono text-[0.625rem] text-ink-muted">{String(it.ID ?? "—")}</td>
                            <td className="p-3">{String(it.Country ?? "—")}</td>
                            <td className="p-3 font-mono text-[0.6875rem]">{String(it.FiatCurrency ?? "—")}</td>
                            <td className="p-3">{String(feeConfig.Percentage ?? "—")}</td>
                            <td className="p-3">{String(feeConfig.Fixed ?? "—")}</td>
                            <td className="p-3">{String(limits.MinLimit ?? "—")}</td>
                            <td className="p-3">{String(limits.MaxLimit ?? "—")}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No channels returned for this query.</p>
            ) : <p className="p-4 text-[0.8125rem] text-negative">{r.error}</p>}
          </section>
        ))}
      </div>
    </div>
  );
}
