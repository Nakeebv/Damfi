"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { api } from "@/components/ui/client";
import type { AssetCode } from "@/lib/assets";

type StatementSummary = { id: string; reference: string; currency: string; periodStart: string; periodEnd: string; generatedAt: string; transactionCount: number };

const iso = (date: Date) => date.toISOString().slice(0, 10);

export function StatementForm({ currencies, history, limits }: { currencies: AssetCode[]; history: StatementSummary[]; limits: { maxDays: number; maxRows: number } }) {
  const router = useRouter();
  const now = new Date();
  const [currency, setCurrency] = useState(currencies[0] ?? "USD");
  const [start, setStart] = useState(iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))));
  const [end, setEnd] = useState(iso(now));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presets = (() => {
    const y = now.getUTCFullYear(); const m = now.getUTCMonth();
    return [
      { label: "This month", start: iso(new Date(Date.UTC(y, m, 1))), end: iso(now) },
      { label: "Last month", start: iso(new Date(Date.UTC(y, m - 1, 1))), end: iso(new Date(Date.UTC(y, m, 0))) },
      { label: "Last 3 months", start: iso(new Date(Date.UTC(y, m - 2, 1))), end: iso(now) },
      { label: "Last 6 months", start: iso(new Date(Date.UTC(y, m - 5, 1))), end: iso(now) },
    ];
  })();

  async function generate(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      if (end < start) throw new Error("End date cannot be before the start date");
      const result = await api<{ statement: { id: string } }>("/api/statements", { method: "POST", body: { currency, start, end } });
      router.push(`/statements/${result.statement.id}`);
    } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={generate} className="panel p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-[0.75rem] text-ink-muted">Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value as AssetCode)} className="mt-1 h-11 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem]">
              {currencies.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="text-[0.75rem] text-ink-muted">Start date
            <input type="date" value={start} max={iso(now)} onChange={(e) => setStart(e.target.value)} className="mt-1 h-11 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem]" required />
          </label>
          <label className="text-[0.75rem] text-ink-muted">End date
            <input type="date" value={end} max={iso(now)} onChange={(e) => setEnd(e.target.value)} className="mt-1 h-11 w-full border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem]" required />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {presets.map((preset) => <Button key={preset.label} type="button" size="sm" variant="outline" onClick={() => { setStart(preset.start); setEnd(preset.end); }}>{preset.label}</Button>)}
        </div>
        <p className="mt-3 text-[0.6875rem] text-ink-muted">Periods use UTC calendar days. Transactions are selected by ledger posting time. Maximum period: {limits.maxDays} days; maximum {limits.maxRows} posted entries.</p>
        {error ? <p className="mt-3 text-[0.75rem] text-negative">{error}</p> : null}
        <Button type="submit" className="mt-4" loading={busy} disabled={busy || currencies.length === 0}>Generate statement</Button>
      </form>

      <section className="panel overflow-hidden">
        <div className="border-b border-[var(--line)] px-5 py-3 text-[0.875rem] font-semibold">Statement history</div>
        {history.length ? <ul className="divide-y divide-[var(--line)]">{history.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
            <div><div className="text-[0.8125rem] font-medium">{item.currency} statement</div><div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">{item.periodStart.slice(0, 10)} → {item.periodEnd.slice(0, 10)} · {item.transactionCount} entries</div><div className="mt-0.5 font-mono text-[0.5625rem] text-ink-muted">{item.reference}</div></div>
            <div className="flex items-center gap-2"><span className="text-[0.6875rem] text-ink-muted">{new Date(item.generatedAt).toLocaleString()}</span><div className="flex gap-2"><Button asChild size="sm" variant="outline"><a href={`/api/documents/statements/${item.id}`}>PDF</a></Button><Button asChild size="sm" variant="outline"><a href={`/statements/${item.id}`}>Open</a></Button></div></div>
          </li>
        ))}</ul> : <p className="p-5 text-[0.8125rem] text-ink-muted">No statements generated yet.</p>}
      </section>
    </div>
  );
}
