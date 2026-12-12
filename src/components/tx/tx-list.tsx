"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CircleDollarSign,
  ReceiptText,
  Printer,
  Mail,
  Copy,
  ExternalLink,
  CheckCircle2,
  Clock3,
  AlertTriangle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, fmtAmount, type AssetCode } from "@/lib/assets";
import { fmtDateTime, dayLabel, relativeTime, titleCase } from "@/lib/format";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { StatusWord } from "@/components/finance/money";
import type { TxRow } from "@/components/wallet-context";
import { api } from "@/components/ui/client";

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

type ChainDetail = {
  state: string | null;
  blockNumber: number | null;
  blockHash: string | null;
  confirmations: number | null;
  requiredConfirmations: number | null;
  finalized: boolean;
  commitment: string | null;
  slot: number | null;
  gasUsed: string | null;
  fee: string | null;
  failureReason: string | null;
  lastCheckedAt: string | null;
  observedAt: string | null;
};

type CryptoDetail = {
  kind: "withdrawal" | "deposit";
  withdrawal?: {
    id: string;
    status: string;
    network: string;
    address: string;
    amount: string;
    fee: string;
    total: string;
    requestedAt: string;
    reviewedAt: string | null;
    submittedAt: string | null;
    completedAt: string | null;
    failureDetail: string | null;
    reviewReason?: string[];
  };
  deposit?: {
    id: string;
    network: string;
    amount: string;
    asset: string;
    state: string;
    providerState: string | null;
    sourceAddress: string | null;
    destinationAddress: string | null;
    txHash: string | null;
    firstSeenAt: string;
    completedAt: string | null;
  };
  txHash: string | null;
  explorerUrl: string | null;
  sourceAddress: string | null;
  destinationAddress: string | null;
  fee: string | null;
  providerState: string | null;
  chain: ChainDetail | null;
};

const PROVIDER_STATUS: Record<string, string> = {
  INITIATED: "Submitted",
  CLEARED: "Processing",
  QUEUED: "Queued",
  SENT: "Sent",
  STUCK: "Delayed",
  CONFIRMED: "Confirming",
  COMPLETE: "Completed",
  FAILED: "Failed",
  DENIED: "Denied",
  CANCELLED: "Cancelled",
};

function providerLabel(status: string | null | undefined) {
  if (!status) return "Not available";
  return PROVIDER_STATUS[status] ?? status.replaceAll("_", " ").toLowerCase();
}

function chainLabel(chain: ChainDetail | null) {
  if (!chain?.state) return "Not yet verified";
  if (chain.state === "finalized") return "Finalized";
  if (chain.state === "failed") return "Failed on-chain";
  if (chain.state === "reorged") return "Reorganization detected";
  if (chain.state === "confirming") return `Confirming ${chain.confirmations ?? "—"}/${chain.requiredConfirmations ?? "—"}`;
  if (chain.state === "included") return chain.commitment ? `Included · ${chain.commitment}` : "Included in block";
  if (chain.state === "pending") return "Pending";
  return chain.state;
}

function formatGasFee(fee: string | null, network: string | undefined) {
  if (!fee) return null;
  try {
    const wei = BigInt(fee);
    const whole = wei / 10n ** 18n;
    const fraction = (wei % 10n ** 18n).toString().padStart(18, "0").slice(0, 8).replace(/0+$/, "");
    const symbol = network === "Polygon" ? "POL" : "ETH";
    return `${whole.toString()}${fraction ? `.${fraction}` : ""} ${symbol}`;
  } catch {
    return null;
  }
}

function CopyValue({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* clipboard unavailable */ }
  }
  return (
    <button type="button" onClick={copy} className="inline-flex items-start gap-1 text-right transition-colors hover:text-ink" aria-label={`Copy ${label}`}>
      <span className="break-all font-mono text-[0.6875rem]">{value}</span>
      {copied ? <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-positive" /> : <Copy size={12} className="mt-0.5 shrink-0 text-ink-faint" />}
    </button>
  );
}

function Timeline({ detail }: { detail: CryptoDetail }) {
  const events: { label: string; at: string | null; state?: "done" | "active" | "failed" }[] = [];
  if (detail.withdrawal) {
    const w = detail.withdrawal;
    events.push({ label: "Withdrawal requested", at: w.requestedAt, state: "done" });
    events.push({ label: "Balance reserved", at: w.requestedAt, state: "done" });
    if (w.reviewedAt) events.push({ label: "Approved", at: w.reviewedAt, state: "done" });
    if (w.submittedAt) events.push({ label: "Submitted to Circle", at: w.submittedAt, state: "done" });
    if (detail.chain?.observedAt && detail.chain.state !== "pending") events.push({ label: "Blockchain observed", at: detail.chain.observedAt, state: "done" });
    if (detail.chain?.finalized) events.push({ label: "Blockchain finalized", at: detail.chain.observedAt, state: "done" });
    if (w.completedAt) events.push({ label: "Withdrawal completed", at: w.completedAt, state: "done" });
    if (w.status === "failed" || (detail.chain?.state === "failed")) events.push({ label: "Withdrawal failed", at: w.completedAt, state: "failed" });
  } else if (detail.deposit) {
    const d = detail.deposit;
    events.push({ label: "Incoming transaction detected", at: d.firstSeenAt, state: "done" });
    events.push({ label: "Circle transaction identified", at: d.firstSeenAt, state: "done" });
    if (detail.chain?.observedAt && detail.chain.state !== "pending") events.push({ label: "Blockchain inclusion verified", at: detail.chain.observedAt, state: "done" });
    if (detail.chain?.finalized) events.push({ label: "Blockchain finalized", at: detail.chain.observedAt, state: "done" });
    if (d.completedAt) events.push({ label: "DamFi ledger credited", at: d.completedAt, state: "done" });
    if (detail.chain?.state === "failed") events.push({ label: "Blockchain transfer failed", at: detail.chain.observedAt, state: "failed" });
  }
  if (!events.length) return null;
  return (
    <section className="mt-6">
      <div className="eyebrow">Lifecycle</div>
      <ol className="mt-3 space-y-0">
        {events.map((event, index) => (
          <li key={`${event.label}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
            {index < events.length - 1 ? <span className="absolute left-[5px] top-3 h-full w-px bg-[var(--line)]" aria-hidden /> : null}
            <span className={cn("relative mt-1 h-[11px] w-[11px] shrink-0 rounded-full border-2", event.state === "failed" ? "border-negative bg-[var(--surface)]" : "border-positive bg-positive")} aria-hidden />
            <div className="min-w-0 flex-1">
              <div className="text-[0.8125rem] font-medium text-ink-2">{event.label}</div>
              {event.at ? <div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">{fmtDateTime(event.at)}</div> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function TxDetail({ t }: { t: TxRow }) {
  const crypto = !["USD", "EUR"].includes(t.asset) && (t.kind === "deposit" || t.kind === "withdraw");
  const [detail, setDetail] = useState<CryptoDetail | null>(null);
  const [detailError, setDetailError] = useState(false);

  useEffect(() => {
    if (!crypto) return;
    let cancelled = false;
    api<CryptoDetail>(`/api/circle/transactions/${t.id}`)
      .then((value) => { if (!cancelled) { setDetail(value); setDetailError(false); } })
      .catch(() => { if (!cancelled) setDetailError(true); });
    return () => { cancelled = true; };
  }, [crypto, t.id]);

  const n = Number(t.amount);
  const incoming = n > 0;
  const withdrawal = detail?.withdrawal;
  const deposit = detail?.deposit;
  const chain = detail?.chain ?? null;
  const network = withdrawal?.network ?? deposit?.network ?? (typeof t.meta?.network === "string" ? t.meta.network : null);
  const hash = detail?.txHash ?? (typeof t.meta?.txHash === "string" ? t.meta.txHash : null);
  const source = detail?.sourceAddress ?? null;
  const destination = detail?.destinationAddress ?? (withdrawal?.address ?? null);
  const gasFee = formatGasFee(chain?.fee ?? null, network ?? undefined);
  const rows: [string, string][] = [
    ["Type", titleCase(t.kind)],
    ["Asset", t.asset],
    ["Date", fmtDateTime(t.createdAt)],
  ];
  if (network) rows.push(["Network", network]);
  if (Number(t.fee) > 0) rows.push(["DamFi fee", fmtAmount(Number(t.fee), t.asset as AssetCode)]);
  if (withdrawal) rows.push(["Total debit", `${withdrawal.total} USDC`]);
  if (detail?.fee) rows.push(["Provider fee", `${detail.fee} USDC`]);
  if (chain?.gasUsed) rows.push(["Gas used", BigInt(chain.gasUsed).toString()]);
  if (gasFee) rows.push(["Network gas fee", gasFee]);

  return (
    <div className="flex h-full flex-col">
      <SheetHeader className="border-b border-[var(--line)] px-6 pb-5 pt-3">
        <div className="eyebrow">Crypto transaction</div>
        <SheetTitle className="sr-only">Crypto transaction receipt</SheetTitle>
        <div className={cn("amount-lg mt-3", incoming ? "text-positive" : "text-ink")}>
          {fmtAmount(n, t.asset as AssetCode, { sign: true })}
        </div>
        <div className="mt-1 flex items-center gap-2 text-[0.8125rem] text-ink-muted">
          <StatusWord status={t.status} />
          <span aria-hidden>·</span>
          <span>{t.title}</span>
        </div>
        <SheetDescription className="sr-only">Blockchain transaction receipt</SheetDescription>
      </SheetHeader>

      <div className="flex-1 overflow-y-auto px-6 py-5">
        <section>
          <div className="eyebrow">Summary</div>
          <dl className="mt-2 divide-y divide-[var(--line)]">
            {rows.map(([k, v]) => (
              <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3">
                <dt className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted">{k}</dt>
                <dd className="break-words text-right text-[0.8125rem] font-medium text-ink-2">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-6">
          <div className="flex items-center justify-between gap-3">
            <div className="eyebrow">Blockchain verification</div>
            {chain?.state ? <span className={cn("tag", chain.finalized ? "border-positive/30 text-positive" : chain.state === "failed" ? "border-negative/30 text-negative" : "border-warning/30 text-warning")}>{chainLabel(chain)}</span> : null}
          </div>
          {detailError ? (
            <p className="mt-3 border border-[var(--line)] p-3 text-[0.75rem] leading-relaxed text-ink-muted">Blockchain details are temporarily unavailable. The transaction record is unchanged.</p>
          ) : !detail ? (
            <p className="mt-3 flex items-center gap-2 text-[0.75rem] text-ink-muted"><Clock3 size={13} /> Loading verified chain data…</p>
          ) : (
            <dl className="mt-2 divide-y divide-[var(--line)]">
              {hash ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Transaction hash</dt><dd className="text-right"><CopyValue value={hash} label="transaction hash" /></dd></div> : null}
              {chain?.blockNumber ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Block</dt><dd className="text-right font-mono text-[0.6875rem]">{chain.blockNumber}</dd></div> : null}
              {chain?.slot ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Slot</dt><dd className="text-right font-mono text-[0.6875rem]">{chain.slot}</dd></div> : null}
              {chain?.confirmations !== null && chain?.confirmations !== undefined ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Confirmations</dt><dd className="text-right font-mono text-[0.6875rem]">{chain.confirmations}{chain.requiredConfirmations ? ` / ${chain.requiredConfirmations}` : ""}</dd></div> : null}
              {chain?.commitment ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Commitment</dt><dd className="text-right font-mono text-[0.6875rem] uppercase">{chain.commitment}</dd></div> : null}
              {detail.providerState ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Provider</dt><dd className="text-right text-[0.75rem]">{providerLabel(detail.providerState)}</dd></div> : null}
              {chain?.lastCheckedAt ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Last verified</dt><dd className="text-right text-[0.75rem] text-ink-muted">{fmtDateTime(chain.lastCheckedAt)}</dd></div> : null}
              {chain?.failureReason ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">Chain note</dt><dd className="text-right text-[0.75rem] text-negative">{chain.failureReason}</dd></div> : null}
            </dl>
          )}
          {detail?.explorerUrl ? (
            <Button asChild variant="outline" size="sm" className="mt-3 w-full">
              <a href={detail.explorerUrl} target="_blank" rel="noreferrer"><ExternalLink size={13} /> View on block explorer</a>
            </Button>
          ) : null}
        </section>

        {(source || destination) ? (
          <section className="mt-6">
            <div className="eyebrow">Addresses</div>
            <dl className="mt-2 divide-y divide-[var(--line)]">
              {source ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">From</dt><dd className="text-right"><CopyValue value={source} label="source address" /></dd></div> : null}
              {destination ? <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-3"><dt className="eyebrow">To</dt><dd className="text-right"><CopyValue value={destination} label="destination address" /></dd></div> : null}
            </dl>
          </section>
        ) : null}

        {detail ? <Timeline detail={detail} /> : null}

        {withdrawal?.reviewReason?.length ? (
          <div className="mt-6 flex gap-2 border border-warning/30 p-3 text-[0.75rem] leading-relaxed text-ink-muted">
            <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warning" />
            <div><div className="font-semibold text-ink-2">Review required</div><div>{withdrawal.reviewReason.join(" ")}</div></div>
          </div>
        ) : null}
        {withdrawal?.failureDetail ? <div className="mt-4 text-[0.75rem] text-negative">{withdrawal.failureDetail}</div> : null}
        {t.status === "failed" && !withdrawal?.failureDetail ? <div className="mt-4 text-[0.75rem] text-negative">This transaction did not complete.</div> : null}
      </div>

      <div className="border-t border-[var(--line)] px-6 py-4">
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()} className="flex-1"><Printer size={13} /> Receipt</Button>
          <Button variant="ghost" size="sm" asChild><a href="mailto:support@damcospace.com" aria-label="Contact support"><Mail size={14} /></a></Button>
        </div>
      </div>
    </div>
  );
}
