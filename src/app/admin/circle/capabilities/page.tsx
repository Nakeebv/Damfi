import { requireAdmin } from "@/lib/admin-access";
import { getCircleReadiness } from "@/lib/circle/readiness-server";

export const dynamic = "force-dynamic";

const STATUS_TONE: Record<string, string> = {
  IMPLEMENTED: "border-positive/30 text-positive",
  IMPLEMENTED_NOT_CONFIGURED: "border-warning/30 text-warning",
  REQUIRES_CIRCLE_APPROVAL: "border-warning/30 text-warning",
  DOCUMENTED_NOT_IMPLEMENTED: "border-[var(--line)] text-ink-muted",
  UNAVAILABLE: "border-negative/30 text-negative",
  NOT_APPLICABLE: "border-[var(--line)] text-ink-muted",
};

export default async function CircleCapabilitiesPage() {
  await requireAdmin();
  const readiness = await getCircleReadiness();

  return (
    <div className="max-w-[96rem]">
      <div className="eyebrow">Circle operations</div>
      <h1 className="mt-3 type-h1">Capability matrix</h1>
      <p className="mt-3 max-w-[58rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        One authoritative status per capability. Implemented code, configuration, credentials, account approval and external
        verification are separate columns. External verification is not attempted in this phase.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {Object.keys(STATUS_TONE).map((status) => (
          <span key={status} className={`tag ${STATUS_TONE[status]}`}>{status.replaceAll("_", " ")}</span>
        ))}
      </div>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[88rem] text-left text-[0.8125rem]">
            <thead className="border-b border-[var(--line)] text-ink-muted">
              <tr>
                {["Capability", "Status", "Implemented", "Configured", "Credentials", "Approval", "External", "Ready for activation", "Missing / blockers", "Documentation"].map((header) => (
                  <th key={header} className="p-3 font-medium">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {readiness.capabilities.map((entry) => (
                <tr key={entry.id} className="align-top">
                  <td className="p-3">
                    <div className="font-medium text-ink-2">{entry.name}</div>
                    <div className="font-mono text-[0.5625rem] text-ink-faint">{entry.id}</div>
                  </td>
                  <td className="p-3">
                    <span className={`tag whitespace-nowrap ${STATUS_TONE[entry.status] ?? ""}`}>
                      {entry.status.replaceAll("_", " ")}
                    </span>
                  </td>
                  <td className="p-3">{entry.implemented ? "Yes" : "No"}</td>
                  <td className="p-3">{entry.configured ? "Yes" : "No"}</td>
                  <td className="p-3">{entry.credentialsPresent ? "Yes" : "No"}</td>
                  <td className="p-3 font-mono text-[0.625rem]">{entry.accountApproval.replaceAll("_", " ")}</td>
                  <td className="p-3 font-mono text-[0.625rem]">{entry.externalVerification.replaceAll("_", " ")}</td>
                  <td className="p-3">{entry.readyForActivation ? "Yes" : "No"}</td>
                  <td className="max-w-[30rem] p-3 text-[0.75rem] leading-relaxed text-ink-muted">
                    {[...entry.missing, ...entry.blockers, ...entry.approvalDependencies].join(" · ") || "—"}
                  </td>
                  <td className="max-w-[18rem] p-3 font-mono text-[0.5625rem] leading-relaxed text-ink-muted">
                    {entry.documentation.join(" · ") || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-6 border border-[var(--line)] bg-[var(--surface)] p-4">
        <div className="text-[0.875rem] font-semibold">Definitions</div>
        <ul className="mt-2 space-y-1.5 text-[0.75rem] leading-relaxed text-ink-muted">
          <li><span className="font-mono">IMPLEMENTED</span> — code exists and local configuration is complete; external verification may still be pending.</li>
          <li><span className="font-mono">IMPLEMENTED_NOT_CONFIGURED</span> — code exists but a local requirement is missing.</li>
          <li><span className="font-mono">DOCUMENTED_NOT_IMPLEMENTED</span> — Circle documents it; DamFi has no code path.</li>
          <li><span className="font-mono">REQUIRES_CIRCLE_APPROVAL</span> — activation depends on Circle account approval or product enablement.</li>
          <li><span className="font-mono">UNAVAILABLE</span> — not offered to DamFi customers by product design.</li>
          <li><span className="font-mono">NOT_APPLICABLE</span> — not a code responsibility (for example, recovery-file custody).</li>
        </ul>
      </section>
    </div>
  );
}
