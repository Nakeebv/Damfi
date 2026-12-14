"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/components/ui/client";

export function RoleForm({ members, roles }: { members: { id: string; email: string }[]; roles: { id: string; key: string; name: string }[] }) {
  const router = useRouter();
  const [userId, setUserId] = useState(members[0]?.id ?? "");
  const [roleId, setRoleId] = useState(roles[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const reason = window.prompt("Reason for role assignment");
    if (!reason || reason.trim().length < 5) return;
    setBusy(true); setError(null);
    try {
      await api("/api/admin/roles", { method: "POST", body: { action: "assign", userId, roleId, reason: reason.trim() } });
      router.refresh();
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
    <label className="text-[0.6875rem] text-ink-muted">Administrator<select value={userId} onChange={(e) => setUserId(e.target.value)} className="mt-1 block h-9 border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem]">{members.map((m) => <option key={m.id} value={m.id}>{m.email}</option>)}</select></label>
    <label className="text-[0.6875rem] text-ink-muted">Role<select value={roleId} onChange={(e) => setRoleId(e.target.value)} className="mt-1 block h-9 border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem]">{roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <Button type="submit" size="sm" loading={busy} disabled={busy || !members.length}>Assign role</Button>
    {error ? <span className="text-[0.6875rem] text-negative">{error}</span> : null}
  </form>;
}
