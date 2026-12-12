"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/components/ui/client";

/**
 * Small admin action control. Every action calls the authenticated admin API;
 * authorization and transition rules are enforced server-side.
 */
export function AdminAction({
  label,
  path,
  body,
  variant = "outline",
  confirmText,
  disabled,
  reasonPrompt,
}: {
  label: ReactNode;
  path: string;
  body?: Record<string, unknown>;
  variant?: "default" | "outline" | "ghost" | "destructive";
  confirmText?: string;
  disabled?: boolean;
  reasonPrompt?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (confirmText && !window.confirm(confirmText)) return;
    let payload = body ?? {};
    if (reasonPrompt) {
      const reason = window.prompt(reasonPrompt);
      if (!reason || reason.trim().length < 3) return;
      payload = { ...payload, reason: reason.trim() };
    }
    setBusy(true);
    setError(null);
    try {
      await api(path, { method: "POST", body: payload });
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant={variant} onClick={run} loading={busy} disabled={disabled || busy}>
        {label}
      </Button>
      {error ? <span className="max-w-[18rem] text-[0.6875rem] leading-snug text-negative">{error}</span> : null}
    </span>
  );
}

export function RunReconciliation() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api<{ summary: { checkedWithdrawals: number; checkedDeposits: number; discoveredProviderTransactions: number; creditedDeposits: number; issuesOpened: number; providerBalanceCovered: boolean } }>(
        "/api/admin/circle/reconciliation",
        { method: "POST", body: {} },
      );
      setMessage(
        `Discovered ${result.summary.discoveredProviderTransactions} provider transaction(s), credited ${result.summary.creditedDeposits} deposit(s), checked ${result.summary.checkedWithdrawals} withdrawal(s); ${result.summary.issuesOpened} new exception(s).`,
      );
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" onClick={run} loading={busy} disabled={busy}>Run reconciliation</Button>
      {message ? <p className="text-[0.75rem] text-positive">{message}</p> : null}
      {error ? <p className="text-[0.75rem] text-negative">{error}</p> : null}
    </div>
  );
}

export function AllocateReceipt({ depositId }: { depositId: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/admin/circle/mint/allocate", {
        method: "POST",
        body: { depositId, userEmail: email, reason },
      });
      setEmail("");
      setReason("");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row sm:items-end">
      <label className="text-[0.6875rem] text-ink-muted">
        Customer email
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 block h-8 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem] text-ink outline-none focus-visible:border-brand sm:w-52"
          required
        />
      </label>
      <label className="text-[0.6875rem] text-ink-muted">
        Reason
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-1 block h-8 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-2 text-[0.75rem] text-ink outline-none focus-visible:border-brand sm:w-52"
          required
          minLength={5}
        />
      </label>
      <Button type="submit" size="sm" variant="outline" loading={busy} disabled={busy}>Allocate</Button>
      {error ? <span className="text-[0.6875rem] text-negative">{error}</span> : null}
    </form>
  );
}
