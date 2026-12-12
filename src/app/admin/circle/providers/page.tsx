import { requireAdmin } from "@/lib/admin-access";
import { listProviderHealth } from "@/lib/chains/health";
import { AdminAction } from "../action-button";

export const dynamic = "force-dynamic";

export default async function ProvidersPage() {
  await requireAdmin();
  const rows = await listProviderHealth();
  const chainstack = rows.filter((row) => row.provider === "chainstack");
  const fallback = rows.filter((row) => row.provider === "json-rpc");
  const configured = chainstack.filter((row) => row.configured).length;
  const healthy = chainstack.filter((row) => row.healthy).length;
  const fallbackBlock = new Map(fallback.filter((row) => row.healthy && row.lastBlock).map((row) => [row.network, row.lastBlock!]));

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <h1 className="type-h1">Blockchain providers</h1>
        <AdminAction label="Run health checks" path="/api/admin/circle/providers/check" body={{}} />
      </div>
      <p className="mt-3 max-w-[66rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Chainstack is the independent primary RPC provider when configured. The JSON-RPC endpoint remains an independent fallback.
        Health checks validate chain ID and latest block. RPC URLs are never rendered.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
        {[["Chainstack configured", configured], ["Chainstack healthy", healthy], ["Fallback healthy", fallback.filter((r) => r.healthy).length], ["Observed networks", rows.length]].map(([label, value]) => (
          <div key={String(label)} className="bg-[var(--surface)] p-4"><div className="eyebrow">{label}</div><div className="mt-2 amount-lg">{value}</div></div>
        ))}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Provider health</div>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[76rem] text-left text-[0.8125rem]">
              <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Network", "Provider", "Configured", "Health", "Latency", "Last block", "Block lag", "Failures", "Last success", "Last error"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {rows.map((row) => (
                  <tr key={`${row.provider}-${row.network}`}>
                    <td className="p-3">{row.network}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{row.provider === "chainstack" ? "Chainstack" : "JSON-RPC fallback"}</td>
                    <td className="p-3">{row.configured ? "Yes" : "No"}</td>
                    <td className="p-3"><span className={row.healthy ? "tag border-positive/30 text-positive" : "tag border-warning/30 text-warning"}>{row.healthy ? "Healthy" : "Unavailable"}</span></td>
                    <td className="p-3 font-mono text-[0.6875rem]">{row.latencyMs ?? "—"} ms</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{row.lastBlock ?? "—"}</td>
                    <td className="p-3 font-mono text-[0.6875rem]">{row.provider === "chainstack" && row.lastBlock && fallbackBlock.has(row.network) ? Math.max(0, fallbackBlock.get(row.network)! - row.lastBlock) : "—"}</td>
                    <td className="p-3">{row.consecutiveFailures}</td>
                    <td className="p-3 text-[0.6875rem] text-ink-muted">{row.lastSuccessAt?.toISOString().slice(0, 19).replace("T", " ") ?? "—"}</td>
                    <td className="max-w-[24rem] p-3 text-[0.6875rem] text-negative">{row.lastError ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-4 text-[0.8125rem] text-ink-muted">No health check has run. Chainstack URLs are not configured in this environment.</p>}
      </section>
    </div>
  );
}
