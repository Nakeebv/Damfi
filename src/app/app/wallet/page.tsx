"use client";

import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ChevronRight, Landmark, Plus, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, ASSET_CODES, fmtUsd, type AssetCode } from "@/lib/assets";
import { CRYPTO_ASSETS, CRYPTO_NETWORK_COUNT } from "@/lib/crypto-catalogue";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { AssetMark } from "@/components/finance/asset-mark";
import { Money } from "@/components/finance/money";
import { EmptyState, ErrorState, SkeletonRows } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/components/wallet-context";

export default function WalletPage() {
  const { wallet, loading, error, reload } = useWallet();

  if (loading) {
    return (
      <div>
        <div className="skeleton h-10 w-48" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          <div className="skeleton h-96" />
          <div className="skeleton h-96" />
        </div>
      </div>
    );
  }
  if (error) {
    return <ErrorState title="Balances unavailable" message={error} action={<Button variant="outline" onClick={reload}>Try again</Button>} />;
  }
  if (!wallet) return null;

  const { balances, cryptoBalances, market, accounts, capabilities, receivingPolicies, totalUsd } = wallet;
  const held = ASSET_CODES.filter((a) => balances[a] > 0);
  const rates = market.rates;
  const valueOf = (a: AssetCode) => (rates ? balances[a] * rates[a] : a === "USD" ? balances[a] : null);

  return (
    <div>
      <PageHeader
        eyebrow="Wallet"
        title="Balances"
        description="Every asset you hold, in one ledger. Receiving details live in Receive; movement lives in Send and Convert."
        actions={
          <Button asChild variant="outline">
            <Link href="/app/receive"><ArrowDownLeft size={15} /> Receive</Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <div className="min-w-0 space-y-6">
          <section className="bg-[var(--bank-card-primary)] p-6 text-[var(--bank-text-main)] sm:p-8">
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.16em] text-[rgba(199,203,184,0.72)]">Portfolio value</div>
            <div className="mt-4 flex items-baseline gap-2.5">
              <span className="amount-xl text-[var(--bank-text-main)]">{totalUsd === null ? "—" : fmtUsd(totalUsd)}</span>
              <span className="font-mono text-[0.625rem] uppercase tracking-[0.1em] text-[rgba(199,203,184,0.72)]">USD</span>
            </div>
            <div className="mt-6 h-px w-full bg-[rgba(199,203,184,0.18)]" />
            <p className="mt-4 max-w-[30rem] text-[0.75rem] leading-relaxed text-[rgba(199,203,184,0.72)]">
              {totalUsd === null
                ? "Market data is unavailable, so non-dollar assets cannot be valued. Balances are unaffected."
                : "Valued at indicative reference prices. Rates are confirmed before any exchange."}
            </p>
          </section>

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Holdings"
                description="Settled balances only."
                action={<span className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{held.length} held</span>}
              />
            </div>

            {held.length ? (
              <div className="border-t border-[var(--line)]">
                <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] gap-4 border-b border-[var(--line)] px-5 py-2.5 sm:grid sm:px-6">
                  <span className="eyebrow">Asset</span>
                  <span className="eyebrow text-right">Balance</span>
                  <span className="eyebrow text-right">Value</span>
                  <span className="w-20" />
                </div>
                <ul className="divide-y divide-[var(--line)]">
                  {held.map((a) => (
                    <li key={a} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-5 py-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:px-6">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <AssetMark asset={a} size={34} />
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2">
                            <span className="truncate text-[0.875rem] font-semibold text-ink">{ASSETS[a].name}</span>
                            <span className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">{a}</span>
                          </div>
                          <div className="mt-0.5 text-[0.75rem] text-ink-muted">{ASSETS[a].note}</div>
                        </div>
                      </div>

                      <div className="text-right">
                        <Money value={balances[a]} asset={a} className="block text-[0.9375rem] font-semibold text-ink" />
                        <div className="mt-0.5 font-mono text-[0.625rem] text-ink-muted sm:hidden">
                          {valueOf(a) === null ? "—" : fmtUsd(valueOf(a)!)}
                        </div>
                      </div>

                      <div className="hidden text-right font-mono text-[0.75rem] text-ink-2 sm:block">
                        {valueOf(a) === null ? "—" : fmtUsd(valueOf(a)!)}
                      </div>

                      <div className="col-span-2 flex justify-end pt-1 sm:col-span-1 sm:pt-0">
                        {ASSETS[a].kind === "fiat" ? (
                          <Button asChild variant="outline" size="sm"><Link href="/app/receive">Receive</Link></Button>
                        ) : (
                          <Button asChild variant="outline" size="sm"><Link href="/app/swap">Convert</Link></Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="border-t border-[var(--line)] px-5 pb-5 pt-5 sm:px-6">
                <EmptyState
                  icon={Wallet}
                  title="This wallet is empty"
                  description="Balances are created by a settled deposit or a transfer you receive. Open Receive to see the details available to you."
                  action={<Button asChild variant="outline" size="sm"><Link href="/app/receive">Open Receive</Link></Button>}
                />
                <ul className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--line)] pt-5 sm:grid-cols-3">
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

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Crypto portfolio"
                description="All documented sandbox assets. Customer balances come from the DamFi ledger, not Noah treasury balances."
                action={<span className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">{CRYPTO_ASSETS.length} assets · {CRYPTO_NETWORK_COUNT} network routes</span>}
              />
            </div>
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {CRYPTO_ASSETS.map((asset) => {
                const amount = cryptoBalances[asset.code] ?? 0;
                return (
                  <li key={asset.code} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-5 py-3.5 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,0.8fr)_auto] sm:px-6">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--line)] font-mono text-[0.625rem] font-semibold text-ink-2">{asset.code.slice(0, 3)}</span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="text-[0.8125rem] font-semibold text-ink">{asset.name}</span>
                          <span className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-faint">{asset.code}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {asset.networks.map((network) => (
                            <span key={network} className="border border-[var(--line)] px-1.5 py-0.5 font-mono text-[0.5rem] uppercase tracking-[0.06em] text-ink-muted">{network}</span>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono text-[0.75rem] font-medium text-ink">
                        {amount === 0 ? "0" : amount.toLocaleString("en-US", { maximumFractionDigits: Math.min(asset.decimals, 8) })}
                      </div>
                      <div className="font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-faint">available</div>
                    </div>
                    <div className="col-span-2 flex flex-wrap justify-end gap-2 pt-1 sm:col-span-1 sm:pt-0">
                      <Button asChild variant="ghost" size="sm"><Link href="/app/receive#crypto">Receive</Link></Button>
                      <Button asChild variant="ghost" size="sm"><Link href="/app/send/onchain">Withdraw</Link></Button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="border-t border-[var(--line)] px-5 py-3 text-[0.6875rem] leading-relaxed text-ink-muted sm:px-6">
              Zero balances are real ledger results. Crypto receive requires a provider-generated deposit address; no address is shown until the automated-payout workflow returns one.
            </p>
          </section>

        </div>

        <aside className="min-w-0 space-y-6">
          <section className="panel overflow-hidden">
            <div className="p-5 pb-3 sm:p-6 sm:pb-3">
              <SectionHeader
                title="Receiving accounts"
                description="Dedicated accounts in your name."
                action={<Link href="/app/receive" className="flex items-center gap-1 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted transition-colors hover:text-ink">Manage <ChevronRight size={12} /></Link>}
              />
            </div>
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {(["USD", "EUR"] as const).map((currency) => {
                const acct = accounts.find((a) => a.currency === currency);
                const policy = receivingPolicies?.[currency];
                const restricted = !acct && policy && !policy.available;
                return (
                  <div key={currency} className="px-5 py-4 sm:px-6">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <AssetMark asset={currency} size={30} />
                        <div>
                          <div className="text-[0.875rem] font-semibold text-ink">{currency} account</div>
                          <div className="font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-faint">
                            {currency === "USD" ? "ACH · Fedwire · SWIFT" : "SEPA · SEPA Instant"}
                          </div>
                        </div>
                      </div>
                      <span className={cn("tag", acct ? "border-positive/30 text-positive" : "border-[var(--line)] text-ink-muted")}>
                        {acct ? "Active" : restricted ? "Unavailable" : capabilities.receiving ? "Not created" : "Unavailable"}
                      </span>
                    </div>
                    <div className="mt-3 border-t border-[var(--line)] pt-3">
                      {acct ? (
                        <div className="flex items-end justify-between gap-3">
                          <div>
                            <div className="eyebrow">Account ending</div>
                            <div className="mono mt-1 text-[0.875rem] font-medium text-ink">{acct.accountNumber.slice(-4)}</div>
                          </div>
                          <Link href="/app/receive" className="link-underline text-[0.75rem] font-medium text-ink-2">Details</Link>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-[0.75rem] leading-relaxed text-ink-muted">
                            {restricted
                              ? policy.reason ?? "Not available for your country of residence."
                              : capabilities.receiving
                                ? "Create this account to start receiving."
                                : "Receiving isn't available on this account."}
                          </p>
                          {capabilities.receiving && !restricted ? (
                            <Button asChild size="sm" variant="outline"><Link href="/app/receive"><Plus size={13} /> Create</Link></Button>
                          ) : null}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader title="Move between balances" description="Internal transfers are instant and free." />
            </div>
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-2"><ArrowLeftRight size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-ink">Convert</div>
                  <div className="text-[0.75rem] text-ink-muted">Review bank, stablecoin and payout conversion workflows.</div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href="/app/swap">Details</Link></Button>
              </div>
              <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-2"><Landmark size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-ink">Payouts</div>
                  <div className="text-[0.75rem] text-ink-muted">{capabilities.payouts ? "Send to a bank or mobile wallet." : "Not available on this account."}</div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href="/app/send/bank">{capabilities.payouts ? "Open" : "Details"}</Link></Button>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
