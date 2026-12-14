"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/components/ui/client";

export function FeatureToggle({ featureKey, enabled, maintenance, configurable, available, reason }: { featureKey: string; enabled: boolean; maintenance: boolean; configurable: boolean; available: boolean; reason: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextEnabled, setNextEnabled] = useState(enabled);
  const [nextMaintenance, setNextMaintenance] = useState(maintenance);
  async function save() {
    const reason = window.prompt("Reason for this availability change (minimum 5 characters)");
    if (!reason || reason.trim().length < 5) return;
    setBusy(true); setError(null);
    try {
      await api(`/api/admin/features/${featureKey}`, { method: "POST", body: { enabled: nextEnabled, maintenance: nextMaintenance, reason: reason.trim() } });
      router.refresh();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  if (!configurable) return <span className="text-[0.6875rem] text-ink-muted">Provider-managed · {available ? "Operational" : reason ?? "Unavailable"}</span>;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="inline-flex items-center gap-1.5 text-[0.6875rem]"><input type="checkbox" checked={nextEnabled} onChange={(e) => setNextEnabled(e.target.checked)} /> Enabled</label>
      <label className="inline-flex items-center gap-1.5 text-[0.6875rem]"><input type="checkbox" checked={nextMaintenance} onChange={(e) => setNextMaintenance(e.target.checked)} /> Maintenance</label>
      <Button type="button" size="sm" variant="outline" onClick={save} loading={busy} disabled={busy || (nextEnabled === enabled && nextMaintenance === maintenance)}>Save</Button>
      {error ? <span className="text-[0.6875rem] text-negative">{error}</span> : null}
    </div>
  );
}
