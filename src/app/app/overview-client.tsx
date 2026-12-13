"use client";

import Link from "next/link";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  History,
  ReceiptText,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, ASSET_CODES, fmtAmount, fmtPct, fmtUsd, type AssetCode } from "@/lib/assets";
import { fmtDate } from "@/lib/format";
import { BRAND } from "@/lib/brand";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { AssetMark } from "@/components/finance/asset-mark";
import { Money } from "@/components/finance/money";
import { EmptyState, ErrorState } from "@/components/states";
import { TxList } from "@/components/tx/tx-list";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/components/wallet-context";

const VIZ = ["var(--bank-cta-bg)", "var(--bank-prestige-accent)", "rgba(199,203,184,0.55)", "rgba(199,203,184,0.32)"];

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function StatusRow({
  label,
  value,
  tone = "neutral",
  hint,
}: {
  label: string;
  value: string;
  tone?: "neutral" | "positive" | "warning" | "negative";
  hint?: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3.5">
      <div className="min-w-0">
        <div className="text-[0.8125rem] text-ink-2">{label}</div>
        {hint ? <div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">{hint}</div> : null}
      </div>
      <div
        className={cn(
          "shrink-0 text-right font-mono text-[0.5625rem] uppercase tracking-[0.08em]",
          tone === "positive" && "text-positive",
          tone === "warning" && "text-warning",
          tone === "negative" && "text-negative",
          tone === "neutral" && "text-ink-muted",
        )}
      >
        {value}
      </div>
    </div>
  );
}

export default function OverviewClient() {
  const { wallet, loading, error, reload } = useWallet();

  if (loading) {
    return (
      <div>
        <div className="skeleton h-10 w-64" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="skeleton h-[24rem]" />
          <div className="skeleton h-[24rem]" />
        </div>
        <div className="mt-6 skeleton h-64" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="We couldn't load your account"
        message={error}
        action={<Button onClick={reload} variant="outline">Try again</Button>}
      />
    );
  }

  if (!wallet) return null;

  const { balances, ledgerBalances, reservedBalances, availableTotalUsd, market, accounts, recent, capabilities, receivingPolicies, totalUsd } = wallet;
  const held = ASSET_CODES.filter((a) => ledgerBalances[a] > 0);
  const rates = market.rates;
  const firstName = wallet.user.fullName.split(" ")[0];
  const kyc = wallet.user.kycStatus;
  const usdAccount = accounts.find((a) => a.currency === "USD");
  const eurAccount = accounts.find((a) => a.currency === "EUR");

  const valueOf = (a: AssetCode): number | null => {
    if (!rates) return a === "USD" ? ledgerBalances[a] : null;
    return ledgerBalances[a] * rates[a];
  };

  const allocation = held
    .map((a, i) => ({ a, value: valueOf(a) ?? 0, color: VIZ[i % VIZ.length] }))
    .filter((x) => x.value > 0);



  const nextStep = (() => {
    if (kyc !== "verified" && !capabilities.kyc) {
      return {
        label: "Account",
        title: "Identity verification isn't available on this account.",
        body: "Contact support and we'll help you complete the next step.",
        href: `mailto:${BRAND.supportEmail}`,
        action: "Contact support",
      };
    }
    if (kyc !== "verified") {
      return {
        label: "Verification",
        title: "Verify your identity to unlock your account.",
        body: "Receiving accounts and withdrawals become available after verification.",
        href: "/app/settings",
        action: "Start verification",
      };
    }
    if (!usdAccount && capabilities.receiving) {
      return {
        label: "Receiving",
        title: "Create your receiving account.",
        body: "Once created, your account details will be available in Receive.",
        href: "/app/receive",
        action: "Open Receive",
      };
    }
    if (!usdAccount) {
      return {
        label: "Account",
        title: "Receiving accounts aren't available on this account.",
        body: "Contact support if you believe this is a mistake.",
        href: `mailto:${BRAND.supportEmail}`,
        action: "Contact support",
      };
    }
    return {
      label: "Ready",
      title: "You're ready to receive.",
      body: "Share your account details or your DamFi tag. Incoming payments appear in this ledger.",
      href: "/app/receive",
      action: "Open receiving details",
    };
  })();

  return (
    <div>
      <PageHeader
        eyebrow={<>{fmtDate(new Date(), { weekday: "long" })} · Personal account</>}
        title={`${greeting()}, ${firstName}`}
        description="Your balances, activity and account status in one place."
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/app/send"><ArrowUpRight size={15} /> Send</Link>
            </Button>
            <Button asChild>
              <Link href="/app/receive"><ArrowDownLeft size={15} /> Receive</Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          {/* Position */}
          <section className="overflow-hidden bg-[var(--bank-card-primary)] text-[var(--bank-text-main)]">
            <div className="p-6 sm:p-8">
              <div className="flex items-start justify-between gap-6">
                <div className="min-w-0">
                  <div className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">Total position</div>
                  <div className="mt-4 flex items-baseline gap-2.5">
                    <span className="amount-xl text-[var(--bank-text-main)]">{totalUsd === null ? "—" : fmtUsd(totalUsd)}</span>
                    <span className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-[rgba(199,203,184,0.72)]">USD</span>
                  </div>
                  <p className="mt-3 text-[0.8125rem] text-[rgba(199,203,184,0.72)]">
                    {totalUsd === null
                      ? "Some assets cannot be valued right now."
                      : `${held.length} asset${held.length === 1 ? "" : "s"} · ${
                          accounts.length === 0 ? "no receiving accounts" : `${accounts.length} receiving account${accounts.length === 1 ? "" : "s"}`
                        }`}
                  </p>
                </div>
                <div className="hidden shrink-0 text-right sm:block">
                  <div className="font-mono text-[0.5rem] uppercase tracking-[0.14em] text-[rgba(199,203,184,0.72)]">Personal ledger</div>
                  <div className="mt-2 font-display text-[1.4rem] font-semibold tracking-[-0.03em] text-[var(--bank-text-main)]">DamFi</div>
                  <div className="mt-1 font-mono text-[0.5rem] uppercase tracking-[0.12em] text-[rgba(199,203,184,0.72)]">Est. 2026</div>
                </div>
              </div>

              {allocation.length ? (
                <div className="mt-6 flex h-1 overflow-hidden bg-[rgba(199,203,184,0.16)]" aria-hidden>
                  {allocation.map((x) => (
                    <span
                      key={x.a}
                      style={{ width: `${(x.value / (totalUsd || allocation.reduce((s, y) => s + y.value, 0))) * 100}%`, background: x.color }}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-6 h-px w-full bg-[rgba(199,203,184,0.16)]" aria-hidden />
              )}

              <div className="mt-7 flex flex-wrap gap-2">
                <Button asChild>
                  <Link href="/app/receive"><ArrowDownLeft size={15} /> Receive</Link>
                </Button>
                <Button asChild variant="outline" className="border-[rgba(199,203,184,0.28)] text-[var(--bank-text-main)] hover:border-[var(--bank-text-main)] hover:bg-[rgba(199,203,184,0.08)]">
                  <Link href="/app/send"><ArrowUpRight size={15} /> Send</Link>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-4 border-t border-[rgba(199,203,184,0.18)]">
              {[
                { href: "/app/receive", label: "Receive", icon: ArrowDownLeft },
                { href: "/app/send", label: "Send", icon: ArrowUpRight },
                { href: "/app/swap", label: "Convert", icon: ArrowLeftRight },
                { href: "/app/bills", label: "Bills", icon: ReceiptText },
              ].map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className="group flex items-center justify-center gap-2 border-r border-[rgba(199,203,184,0.18)] py-3.5 text-[0.6875rem] font-semibold text-[rgba(199,203,184,0.72)] transition-colors last:border-r-0 hover:bg-[rgba(199,203,184,0.06)] hover:text-[var(--bank-text-main)]"
                >
                  <a.icon size={14} strokeWidth={1.8} />
                  {a.label}
                </Link>
              ))}
            </div>
          </section>

          {/* Holdings */}
          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Holdings"
                description="Every asset you hold, in one ledger."
                action={<Link href="/app/wallet" className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:text-ink">View all</Link>}
              />
            </div>

            {held.length ? (
              <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {held.map((a) => {
                  const value = valueOf(a);
                  const share = totalUsd && value ? (value / totalUsd) * 100 : null;
                  const change = market.change?.[a];
                  return (
                    <li key={a}>
                      <Link href="/app/wallet" className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-[var(--surface-2)] sm:px-6">
                        <AssetMark asset={a} size={34} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[0.875rem] font-semibold text-ink">{ASSETS[a].name}</span>
                            <span className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">{a}</span>
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[0.75rem] text-ink-muted">
                            <span className="hidden truncate sm:inline">{ASSETS[a].note}</span>
                            {typeof change === "number" && change !== 0 ? (
                              <span className={cn("inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap", change > 0 ? "text-positive" : "text-negative")}>
                                {change > 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {fmtPct(change)} <span className="text-[0.625rem] text-ink-faint">24h</span>
                              </span>
                            ) : null}
                          </div>
                        </div>
                        <div className="text-right">
                          <Money value={ledgerBalances[a]} asset={a} className="block text-[0.9375rem] font-semibold text-ink" />
                          <div className="mt-0.5 font-mono text-[0.625rem] text-ink-muted">
                            {value === null ? "—" : fmtUsd(value)}
                            {share !== null ? ` · ${share.toFixed(1)}%` : null}
                          </div>
                          {reservedBalances[a] > 0 ? <div className="mt-0.5 text-[0.6875rem] text-ink-muted">{fmtAmount(balances[a], a)} available · {fmtAmount(reservedBalances[a], a)} reserved</div> : null}
                        </div>
                        <ChevronRight size={15} className="hidden shrink-0 text-ink-faint transition group-hover:text-ink-muted sm:block" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="border-t border-[var(--line)] px-5 pb-5 pt-5 sm:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h3 className="font-display text-[1.35rem] font-semibold tracking-[-0.02em] text-ink">No balances yet</h3>
                    <p className="mt-1 max-w-[28rem] text-[0.8125rem] leading-relaxed text-ink-muted">
                      Balances appear when a payment settles.
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm"><Link href="/app/receive">Receive money</Link></Button>
                </div>
                <ul className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
                  {ASSET_CODES.map((a) => (
                    <li key={a} className="flex items-center gap-2.5 border border-[var(--line)] px-2.5 py-2">
                      <AssetMark asset={a} size={26} muted />
                      <div className="min-w-0">
                        <div className="truncate text-[0.6875rem] font-medium text-ink-2">{ASSETS[a].code}</div>
                        <div className="font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-faint">No balance</div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Activity */}
          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Recent activity"
                action={<Link href="/app/activity" className="flex items-center gap-1 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:text-ink">View all <ChevronRight size={12} /></Link>}
              />
            </div>
            <div className="border-t border-[var(--line)] px-5 pb-5 sm:px-6">
              {recent.length ? (
                <TxList items={recent} />
              ) : (
                <EmptyState
                  icon={History}
                  title="No activity yet"
                  description="Transactions will appear here."
                  compact
                />
              )}
            </div>
          </section>
        </div>

        {/* Rail */}
        <aside className="flex min-w-0 flex-col gap-6">
          <section className="panel overflow-hidden">
            <div className="border-b border-[var(--line)] px-5 py-4 sm:px-6">
              <div className="eyebrow">Account</div>
              <h2 className="mt-1.5 font-display text-[1.25rem] font-semibold tracking-[-0.02em] text-ink">Status</h2>
            </div>
            <div className="divide-y divide-[var(--line)] px-5 sm:px-6">
              <StatusRow
                label="Identity verification"
                value={kyc === "verified" ? "Verified" : kyc === "pending" ? "In review" : kyc === "declined" ? "Declined" : "Not started"}
                tone={kyc === "verified" ? "positive" : kyc === "pending" ? "warning" : "neutral"}
              />
              <StatusRow
                label="USD receiving account"
                value={usdAccount ? "Active" : "Not created"}
                tone={usdAccount ? "positive" : "neutral"}
                hint={usdAccount ? `ending ${usdAccount.accountNumber.slice(-4)}` : undefined}
              />
              <StatusRow
                label="EUR receiving account"
                value={eurAccount ? "Active" : receivingPolicies?.EUR?.available === false ? "Unavailable" : "Not created"}
                tone={eurAccount ? "positive" : "neutral"}
                hint={!eurAccount && receivingPolicies?.EUR?.available === false ? "Not available for your country" : undefined}
              />
            </div>
          </section>

          <section className="bg-[var(--bank-card-primary)] p-5 text-[var(--bank-text-main)] sm:p-6">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">{nextStep.label}</div>
            <h2 className="mt-3 font-display text-[1.45rem] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--bank-text-main)]">{nextStep.title}</h2>
            <p className="mt-2.5 text-[0.8125rem] leading-relaxed text-[rgba(199,203,184,0.72)]">{nextStep.body}</p>
            <Button asChild className="mt-5 w-full">
              <Link href={nextStep.href}>{nextStep.action}</Link>
            </Button>
          </section>

          <section className="panel p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="eyebrow">Available to send</div>
              <span className="font-mono text-[0.5rem] uppercase tracking-[0.12em] text-ink-faint">USD · USDC</span>
            </div>
            <div className="mt-3 space-y-2">
              {(["USD", "USDC"] as const).map((asset) => (
                <div key={asset} className="flex items-baseline justify-between gap-4">
                  <Money value={balances[asset]} asset={asset} className="amount-lg text-ink" />
                  <span className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">{asset}</span>
                </div>
              ))}
              <div className="flex justify-end pt-1">
                <Link href="/app/send" className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:text-ink">Send</Link>
              </div>
            </div>
          </section>

        </aside>
      </div>
    </div>
  );
}
