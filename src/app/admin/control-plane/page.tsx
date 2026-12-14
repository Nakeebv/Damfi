import Link from "next/link";
import { requireAdmin } from "@/lib/admin-access";
import { listFeatureStates } from "@/lib/features";
import { ROUTE_REGISTRY, ACTION_REGISTRY } from "@/lib/admin/route-registry";
import { AdminAction } from "../circle/action-button";
import { FeatureToggle } from "./feature-toggle";

export const dynamic = "force-dynamic";

export default async function ControlPlanePage() {
  await requireAdmin();
  const features = await listFeatureStates();
  const access = ["customer", "admin", "system", "public", "internal"] as const;
  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Administration</div>
      <h1 className="mt-3 type-h1">Control plane</h1>
      <p className="mt-3 max-w-[64rem] text-[0.9375rem] leading-relaxed text-ink-muted">Verified route, feature and action inventory. Feature overrides are enforced server-side; provider-dependent controls cannot be toggled here.</p>

      <div className="mt-6 grid grid-cols-2 gap-px border border-[var(--line)] bg-[var(--line)] sm:grid-cols-4">
        {[["Registered routes", ROUTE_REGISTRY.length], ["Customer routes", ROUTE_REGISTRY.filter((r) => r.access === "customer").length], ["Admin routes", ROUTE_REGISTRY.filter((r) => r.access === "admin").length], ["Actions", ACTION_REGISTRY.length]].map(([label, value]) => <div key={String(label)} className="bg-[var(--surface)] p-4"><div className="eyebrow">{label}</div><div className="mt-2 amount-lg">{value}</div></div>)}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Feature availability</div>
        <div className="divide-y divide-[var(--line)]">
          {features.map(({ definition, enabled, maintenance, available, reason }) => (
            <div key={definition.key} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div><div className="text-[0.8125rem] font-medium">{definition.label}</div><div className="mt-0.5 text-[0.6875rem] text-ink-muted">{definition.description} · <span className={available ? "text-positive" : "text-warning"}>{available ? "available" : maintenance ? "maintenance" : "disabled"}</span></div>{reason ? <div className="mt-0.5 text-[0.6875rem] text-ink-muted">Reason: {reason}</div> : null}</div>
              <FeatureToggle featureKey={definition.key} enabled={enabled} maintenance={maintenance} configurable={definition.configurable} available={available} reason={reason} />
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Registered routes</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[70rem] text-left text-[0.75rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Path", "Method", "Access", "Auth", "State", "Feature", "Tested"].map((h) => <th key={h} className="p-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">
              {ROUTE_REGISTRY.map((route) => <tr key={`${route.method}-${route.path}`}><td className="break-all p-2.5 font-mono text-[0.625rem]">{route.path}</td><td className="p-2.5 font-mono text-[0.625rem]">{route.method}</td><td className="p-2.5">{route.access}</td><td className="p-2.5 text-[0.6875rem] text-ink-muted">{route.auth}</td><td className="p-2.5">{route.state}</td><td className="p-2.5 text-[0.6875rem]">{route.feature ?? "—"}</td><td className="p-2.5">{route.tested === null ? "Unknown" : route.tested ? "Yes" : "No"}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="border-b border-[var(--line)] px-4 py-3 text-[0.875rem] font-semibold">Action registry</div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[58rem] text-left text-[0.75rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted"><tr>{["Action", "Risk", "Permission", "Confirmation", "Audited", "Route"].map((h) => <th key={h} className="p-2.5 font-medium">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-[var(--line)]">{ACTION_REGISTRY.map((action) => <tr key={action.id}><td className="p-2.5">{action.label}</td><td className="p-2.5">{action.risk}</td><td className="p-2.5">{action.permission}</td><td className="p-2.5">{action.confirmation ? "Required" : "No"}</td><td className="p-2.5">{action.audited ? "Yes" : "No"}</td><td className="break-all p-2.5 font-mono text-[0.625rem]">{action.path}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="text-[0.875rem] font-semibold">Recovery and diagnostics</div>
        <div className="mt-3 flex flex-wrap gap-3">
          <AdminAction label="Recover stale generations" path="/api/admin/documents/recover" confirmText="Mark stale generation records failed without issuing incomplete documents?" />
          <AdminAction label="Run provider checks" path="/api/admin/circle/providers/check" />
          <Link href="/admin/statements" className="inline-flex h-8 items-center border border-[var(--line-strong)] px-3 text-[0.75rem] font-semibold">Statement lifecycle</Link>
          <Link href="/admin/audit" className="inline-flex h-8 items-center border border-[var(--line-strong)] px-3 text-[0.75rem] font-semibold">Audit log</Link>
        </div>
      </section>
      <p className="mt-4 font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted">{access.map((a) => `${a}: ${ROUTE_REGISTRY.filter((r) => r.access === a).length}`).join(" · ")}</p>
    </div>
  );
}
