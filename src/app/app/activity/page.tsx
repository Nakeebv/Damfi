"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { History, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { TxList } from "@/components/tx/tx-list";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/components/ui/client";
import type { TxRow } from "@/components/wallet-context";

type Bucket = "all" | "in" | "out" | "other";

const BUCKETS: { id: Bucket; label: string; kinds: string[] }[] = [
  { id: "all", label: "All", kinds: [] },
  { id: "in", label: "Received", kinds: ["deposit", "receive"] },
  { id: "out", label: "Sent", kinds: ["send", "withdraw", "payout"] },
  { id: "other", label: "Other", kinds: ["swap", "bill", "fee"] },
];

const STATUSES = [
  { id: "all", label: "Any status" },
  { id: "completed", label: "Completed" },
  { id: "pending", label: "Pending" },
  { id: "failed", label: "Failed" },
];

export default function ActivityPage() {
  const [items, setItems] = useState<TxRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bucket, setBucket] = useState<Bucket>("all");
  const [status, setStatus] = useState("all");
  const [query, setQuery] = useState("");

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const r = await api<{ items: TxRow[] }>("/api/transactions?limit=200");
      setItems(r.items);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  // Subscribe to the API once. setState only happens after the request settles.
  useEffect(() => {
    let cancelled = false;
    api<{ items: TxRow[] }>("/api/transactions?limit=200")
      .then((r) => {
        if (!cancelled) setItems(r.items);
      })
      .catch((e) => {
        if (!cancelled) setError((e as Error).message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const kinds = BUCKETS.find((b) => b.id === bucket)!.kinds;
    const q = query.trim().toLowerCase();
    return (items ?? []).filter((t) => {
      if (kinds.length && !kinds.includes(t.kind)) return false;
      if (status !== "all" && t.status !== status) return false;
      if (!q) return true;
      return [t.title, t.counterparty, t.asset, t.id, String(t.meta?.reference ?? "")]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [items, bucket, status, query]);

  const totalIn = filtered.filter((t) => Number(t.amount) > 0).length;
  const totalOut = filtered.filter((t) => Number(t.amount) < 0).length;

  return (
    <div>
      <PageHeader
        eyebrow="Activity"
        title="Every movement"
        description="The authoritative record of what entered and left your account, with a reference wherever one is available."
        actions={<Button asChild variant="outline"><Link href="/app/send">Send money</Link></Button>}
      />

      <div className="panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[var(--line)] p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search activity…"
              className="h-9 pl-9 pr-8 text-[0.8125rem]"
              aria-label="Search transactions"
            />
            {query ? (
              <button
                onClick={() => setQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-faint hover:text-ink"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="h-9 rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-[0.75rem] text-ink-2 outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
              aria-label="Filter by status"
            >
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 border-b border-[var(--line)] px-3 py-2 pe-4 sm:px-5" role="tablist" aria-label="Transaction type">
          {BUCKETS.map((b) => (
            <button
              key={b.id}
              role="tab"
              aria-selected={bucket === b.id}
              onClick={() => setBucket(b.id)}
              className={cn(
                "relative shrink-0 px-2.5 py-2 text-[0.75rem] font-semibold transition-colors",
                bucket === b.id ? "text-ink after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-[var(--bank-card-primary)]" : "text-ink-muted hover:text-ink",
              )}
            >
              {b.label}
            </button>
          ))}
          <span className="ml-auto hidden shrink-0 pr-2 font-mono text-[0.625rem] uppercase tracking-[0.08em] text-ink-faint sm:block">
            {filtered.length} record{filtered.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="px-4 pb-4 sm:px-5 sm:pb-5">
          {loading ? (
            <SkeletonRows rows={6} className="py-4" />
          ) : error ? (
            <ErrorState title="Activity unavailable" message={error} action={<Button variant="outline" onClick={load}>Try again</Button>} />
          ) : filtered.length ? (
            <>
              <div className="flex items-center gap-4 border-b border-[var(--line)] py-2.5 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">
                <span>{totalIn} in</span>
                <span>{totalOut} out</span>
                {query ? <span className="truncate">matching “{query}”</span> : null}
              </div>
              <TxList items={filtered} groupByDay />
            </>
          ) : (
            <EmptyState
              icon={History}
              title={items?.length ? "No transactions match those filters" : "No activity yet"}
              description={
                items?.length
                  ? "Try a different type, status or search term."
                  : "When money enters or leaves your account, it is recorded here with its authoritative status."
              }
              action={
                items?.length ? (
                  <Button variant="outline" size="sm" onClick={() => { setBucket("all"); setStatus("all"); setQuery(""); }}>
                    Reset filters
                  </Button>
                ) : (
                  <Button asChild variant="outline" size="sm"><Link href="/app/receive">How to receive</Link></Button>
                )
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}