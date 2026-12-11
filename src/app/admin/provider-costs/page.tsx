import { requireAdmin } from "@/lib/admin-access";
import { PROVIDER_COSTS } from "@/lib/provider-costs";

export const dynamic = "force-dynamic";

export default async function ProviderCostsPage() {
  await requireAdmin();
  return (
    <div className="max-w-[80rem]">
      <div className="eyebrow">Provider costs</div>
      <h1 className="mt-3 type-h1">Noah cost inputs</h1>
      <p className="mt-3 max-w-[46rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        Provider costs are kept separate from DamFi customer pricing. Channel fee configurations below were observed in
        live sandbox channel responses; they are not proof of the signed commercial agreement.
      </p>
      <div className="mt-8 overflow-x-auto border border-[var(--line)]">
        <table className="w-full min-w-[60rem] text-left text-[0.8125rem]">
          <thead className="border-b border-[var(--line)] text-ink-muted">
            <tr>{["Service", "Currency", "Percentage", "Flat", "Source", "Verification", "Observed", "Note"].map((h) => <th key={h} className="p-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-[var(--line)]">
            {PROVIDER_COSTS.map((c) => (
              <tr key={c.service + c.source}>
                <td className="p-3 font-medium text-ink-2">{c.service}</td>
                <td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{c.currency}</td>
                <td className="p-3">{c.pct === null ? "—" : c.pct + "%"}</td>
                <td className="p-3">{c.flat === null ? "—" : c.flat}</td>
                <td className="p-3 text-ink-muted">{c.source}</td>
                <td className="p-3 text-ink-muted">{c.verification}</td>
                <td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{c.observedAt ?? "—"}</td>
                <td className="max-w-[24rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">{c.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
