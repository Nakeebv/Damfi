"use client";

import { useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CircleDollarSign,
  ReceiptText,
  Copy,
  Printer,
  Mail,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, fmtAmount, type AssetCode } from "@/lib/assets";
import { fmtDateTime, dayLabel, relativeTime, titleCase } from "@/lib/format";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { StatusWord } from "@/components/finance/money";
import type { TxRow } from "@/components/wallet-context";
import { toast } from "sonner";

const ICONS: Record<string, typeof ArrowDownLeft> = {
  deposit: ArrowDownLeft,
  receive: ArrowDownLeft,
  send: ArrowUpRight,
  withdraw: ArrowUpRight,
  payout: ArrowUpRight,
  bill: ReceiptText,
  swap: ArrowLeftRight,
  fee: CircleDollarSign,
  funding: CircleDollarSign,
};

function metaLine(t: TxRow) {
  const bits: string[] = [];
  if (t.counterparty) bits.push(t.counterparty);
  if (typeof t.meta?.network === "string") bits.push(String(t.meta.network));
  if (typeof t.meta?.reference === "string") bits.push(`Ref ${String(t.meta.reference)}`);
  return bits.join(" · ");
}

export function TxRowItem({ t, onOpen }: { t: TxRow; onOpen: () => void }) {
  const Icon = ICONS[t.kind] ?? ArrowUpRight;
  const n = Number(t.amount);
  const incoming = n > 0;
  const category = ASSETS[t.asset as AssetCode]?.kind === "fiat" ? "Fiat" : "Crypto";
  return (
    <button
      onClick={onOpen}
      className="group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 py-3.5 text-left transition-colors hover:bg-[var(--surface-2)] focus-visible:bg-[var(--surface-2)] focus-visible:outline-none"
    >
      <span
        className={cn(
          "flex h-9 w-9 items-center justify-center border",
          incoming ? "border-positive/25 bg-[var(--positive-soft)] text-positive" : "border-[var(--line)] bg-[var(--surface-2)] text-ink-2",
        )}
        aria-hidden
      >
        <Icon size={15} strokeWidth={1.7} />
      </span>

      <span className="min-w-0">
        <span className="flex items-center gap-2">
          <span className="truncate text-[0.8125rem] font-semibold text-ink">{t.title}</span>
          <span className="shrink-0 border border-[var(--line)] px-1.5 py-0.5 font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-muted">
            {category}
          </span>
          {t.meta?.source === "INTERNAL_SANDBOX_TEST_FUNDING" ? (
            <span className="shrink-0 border border-[var(--line)] px-1.5 py-0.5 font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-muted">
              Sandbox test
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 flex items-center gap-1.5 truncate font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">
          <span className="truncate">{metaLine(t) || titleCase(t.kind)}</span>
          <span className="text-[var(--line-strong)]" aria-hidden>·</span>
          <span className="hidden shrink-0 tabular sm:inline">{fmtDateTime(t.createdAt)}</span>
          <span className="shrink-0 tabular sm:hidden">{relativeTime(t.createdAt)}</span>
        </span>
      </span>

      <span className="text-right">
        <span className={cn("num block text-[0.8125rem] font-semibold sm:text-[0.875rem]", incoming ? "text-positive" : "text-ink")}>
          {fmtAmount(n, t.asset as AssetCode, { sign: true })}
        </span>
        <span className="mt-0.5 block">
          <StatusWord status={t.status} className="justify-end text-[0.625rem] sm:text-[0.6875rem]" />
        </span>
      </span>
    </button>
  );
}

export function TxList({
  items,
  empty,
  groupByDay = false,
  onSelect,
}: {
  items: TxRow[];
  empty?: React.ReactNode;
  groupByDay?: boolean;
  onSelect?: (t: TxRow) => void;
}) {
  const [open, setOpen] = useState<TxRow | null>(null);
  const groups = useMemo(() => {
    if (!groupByDay) return [{ label: "", items }];
    const map = new Map<string, TxRow[]>();
    for (const t of items) {
      const k = dayLabel(t.createdAt);
      map.set(k, [...(map.get(k) ?? []), t]);
    }
    return Array.from(map.entries()).map(([label, rows]) => ({ label, items: rows }));
  }, [items, groupByDay]);

  if (!items.length) {
    return <div className="py-8">{empty ?? <span className="text-[0.8125rem] text-ink-muted">No activity yet.</span>}</div>;
  }

  function select(t: TxRow) {
    setOpen(t);
    onSelect?.(t);
  }

  return (
    <>
      <div>
        {groups.map((g, gi) => (
          <div key={g.label || gi}>
            {g.label ? (
              <div className="flex items-center gap-3 pb-1 pt-5 first:pt-1">
                <span className="eyebrow">{g.label}</span>
                <span className="h-px flex-1 bg-[var(--line)]" aria-hidden />
              </div>
            ) : null}
            <ul className="divide-y divide-[var(--line)]">
              {g.items.map((t) => (
                <li key={t.id}>
                  <TxRowItem t={t} onOpen={() => select(t)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Sheet open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <SheetContent side="right" className="w-full sm:max-w-md">
          {open ? <TxDetail t={open} /> : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

function TxDetail({ t }: { t: TxRow }) {
  const rows: [string, string][] = [
    ["Type", titleCase(t.kind)],
    ["Asset", t.asset],
    ["Date", fmtDateTime(t.createdAt)],
    ["Transaction ID", t.id],
  ];
  if (Number(t.fee) > 0) rows.push(["Fee", fmtAmount(Number(t.fee), t.asset as AssetCode)]);
  if (t.counterparty) rows.push(["Counterparty", t.counterparty]);
  const m = t.meta ?? {};
  const labels: Record<string, string> = {
    source: "Source",
    reason: "Reason",
    operator: "Operator",
    environment: "Environment",
    testOnly: "Sandbox only",
  };
  for (const key of ["network", "reference", "rate", "currency", "fiatAmount", "amountLocal", "note", "source", "reason", "operator", "environment", "testOnly"]) {
    if (m[key] !== undefined && m[key] !== null && m[key] !== "") {
      rows.push([labels[key] ?? titleCase(key), typeof m[key] === "boolean" ? (m[key] ? "Yes" : "No") : String(m[key])]);
    }
  }

  const n = Number(t.amount);
  const incoming = n > 0;
  const category = ASSETS[t.asset as AssetCode]?.kind === "fiat" ? "Fiat" : "Crypto";

  async function copyId() {
    try {
      await navigator.clipboard.writeText(t.id);
      toast.success("Transaction ID copied");
    } catch {
      toast.error("Clipboard access was blocked");
    }
  }

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="border-b border-[var(--line)] px-6 pb-5 pt-3">
        <div className="eyebrow">Transaction</div>
        <SheetTitle className="sr-only">Transaction details</SheetTitle>
        <div className={cn("amount-lg mt-3", incoming ? "text-positive" : "text-ink")}>
          {fmtAmount(n, t.asset as AssetCode, { sign: true })}
        </div>
        <div className="mt-1 flex items-center gap-2 text-[0.8125rem] text-ink-muted">
          <StatusWord status={t.status} />
          <span aria-hidden>·</span>
          <span>{t.title}</span>
        </div>
        <SheetDescription className="sr-only">Full detail for this transaction</SheetDescription>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <dl className="divide-y divide-[var(--line)]">
          {rows.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3.5">
              <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted">{k}</dt>
              <dd className={cn("break-words text-right text-[0.8125rem] font-medium text-ink-2", k === "Transaction ID" && "mono break-all text-[0.6875rem]")}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="border-t border-[var(--line)] px-6 py-4">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={copyId} className="flex-1">
            <Copy size={13} /> Copy ID
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()} className="flex-1">
            <Printer size={13} /> Receipt
          </Button>
          <Button variant="ghost" size="sm" asChild>
            <a href="mailto:support@damcospace.com" aria-label="Contact support">
              <Mail size={14} />
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
