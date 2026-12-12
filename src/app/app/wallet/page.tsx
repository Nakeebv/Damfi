"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Check, ChevronRight, CircleDollarSign, Landmark, Plus, Wallet as WalletIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, ASSET_CODES, fmtUsd, type AssetCode } from "@/lib/assets";
import { CRYPTO_ASSETS, CRYPTO_NETWORK_COUNT } from "@/lib/crypto-catalogue";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { AssetMark } from "@/components/finance/asset-mark";
import { Money } from "@/components/finance/money";
import { EmptyState, ErrorState, Note, SkeletonRows, UnavailableState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/components/wallet-context";
import { api } from "@/components/ui/client";

type CircleWalletView = {
  network: string;
  label: string;
  blockchain: string;
  address: string;
  state: string;
  asset: "USDC";
  providerBalances: { asset: string; amount: string }[] | null;
  balanceError: string | null;
};

type WalletCreationView = {
  network: string;
  label: string;
  blockchain: string;
  status: "pending" | "succeeded" | "failed";
  errorCode: string | null;
  errorDetail: string | null;
  requestedAt: string;
  updatedAt: string;
};

type CircleData = {
  circle: {
    environment: string;
    wallets: boolean;
    deposits: boolean;
    withdrawals: boolean;
    mint: boolean;
    cpn: boolean;
    walletCreation: boolean;
    walletCreationReason: string | null;
    readonlyVerified: boolean;
  };
  walletCreation: { available: boolean; reason: string | null; readonlyVerified: boolean };
  assets: { code: string; name: string; decimals: number; enabled: boolean; ledgerCompatible: boolean; networks: string[] }[];
  routes: { id: string; label: string; blockchain: string; addressKind: "evm" | "sol"; asset: string }[];
  wallets: CircleWalletView[];
  creationRequests: WalletCreationView[];
  deposits: {
    circleTransactionId: string;
    state: string;
    network: string;
    amount: string;
    txHash: string | null;
    chainState: string | null;
    chainBlockNumber: number | null;
    chainConfirmations: number | null;
    chainRequiredConfirmations: number | null;
    chainFinalized: boolean;
    chainCommitment: string | null;
    chainSlot: number | null;
    createDate: string;
    txStatus: string | null;
  }[];
  withdrawals: {
    id: string;
    network: string;
    amount: string;
    status: string;
    requestedAt: string;
    providerState?: string | null;
    txHash?: string | null;
    networkFee?: string | null;
    chainState?: string | null;
    chainBlockNumber?: number | null;
    chainConfirmations?: number | null;
    chainRequiredConfirmations?: number | null;
    chainFinalized?: boolean;
    chainCommitment?: string | null;
    chainSlot?: number | null;
  }[];
};

function chainProgress(chain: {
  state?: string | null;
  confirmations?: number | null;
  requiredConfirmations?: number | null;
  blockNumber?: number | null;
  commitment?: string | null;
  slot?: number | null;
} | undefined | null) {
  if (!chain?.state) return "Blockchain status pending";
  if (chain.state === "finalized") return "Finalized";
  if (chain.state === "failed") return "Failed on-chain";
  if (chain.state === "reorged") return "Reorg detected";
  if (chain.state === "pending") return "Pending";
  if (chain.confirmations !== null && chain.confirmations !== undefined) {
    return `Confirming ${chain.confirmations}/${chain.requiredConfirmations ?? "—"} · Block ${chain.blockNumber ?? "—"}`;
  }
  if (chain.state === "included") return `Included · Slot ${chain.slot ?? "—"}`;
  return chain.state;
}

function customerWithdrawalStatus(status: string) {
  if (status === "awaiting_approval") return "Review required";
  if (status === "approved" || status === "submitting" || status === "submitted") return "Processing";
  if (status === "submission_uncertain") return "Processing";
  if (status === "completed") return "Completed";
  if (status === "failed" || status === "cancelled") return "Failed";
  return status.replaceAll("_", " ");
}

export default function WalletPage() {
  const { wallet, loading, error, reload } = useWallet();
  const [circle, setCircle] = useState<CircleData | null>(null);
  const [circleError, setCircleError] = useState<string | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const loadCircle = useCallback(async () => {
    try {
      setCircle(await api<CircleData>("/api/circle/wallet"));
      setCircleError(null);
    } catch (e) {
      setCircleError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // The Circle wallet view is loaded once on mount; balance refreshes are
    // explicit rather than polling the provider every few seconds.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCircle();
  }, [loadCircle]);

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

  const walletFor = (networkId: string) => circle?.wallets.find((row) => row.network === networkId);
  const creationFor = (networkId: string) => circle?.creationRequests.find((row) => row.network === networkId);
  const providerUsdc =
    circle?.wallets.some((row) => row.providerBalances !== null)
      ? circle.wallets
          .flatMap((row) => row.providerBalances ?? [])
          .filter((row) => row.asset === "USDC")
          .reduce((sum, row) => sum + Number(row.amount), 0)
          .toFixed(2)
      : null;

  async function createWallet(networkId: string) {
    setCreating(networkId);
    setCreateError(null);
    try {
      await api("/api/circle/wallet", { method: "POST", body: { network: networkId } });
      await loadCircle();
      await reload();
    } catch (e) {
      setCreateError((e as Error).message);
    } finally {
      setCreating(null);
    }
  }

  async function copyAddress(address: string) {
    try {
      await navigator.clipboard?.writeText(address);
      setCopied(address);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard permission denied */
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Wallet"
        title="Balances"
        description="Balances, addresses and recent activity."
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
                ? "Market data is unavailable. Balances are unaffected."
                : "Indicative reference prices."}
            </p>
          </section>

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Holdings"
                description="Settled balances."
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
                          <Button asChild variant="outline" size="sm"><Link href="/app/send/onchain">Withdraw</Link></Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="border-t border-[var(--line)] px-5 pb-5 pt-5 sm:px-6">
                <EmptyState
                  icon={WalletIcon}
                  title="This wallet is empty"
                  description="No settled balances yet."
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
                title="Crypto wallets"
                description="USDC wallets by network."
                action={
                  <span className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-faint">
                    Wallet USDC {providerUsdc ?? "—"} · {CRYPTO_ASSETS.length} asset · {CRYPTO_NETWORK_COUNT} networks
                  </span>
                }
              />
            </div>

            {circleError ? (
              <div className="border-t border-[var(--line)] p-5">
                <Note tone="warning" title="Wallet status unavailable">{circleError}</Note>
              </div>
            ) : !circle ? (
              <div className="border-t border-[var(--line)] p-5"><SkeletonRows rows={3} /></div>
            ) : (
              <>
                {!circle.walletCreation.available ? (
                  <div className="border-t border-[var(--line)] p-5">
                    <Note tone="neutral" title="Wallet creation is locked">
                      Wallet creation is not available on this account. Balances are unaffected.
                    </Note>
                  </div>
                ) : null}
                {createError ? (
                  <div className="border-t border-[var(--line)] p-5">
                    <Note tone="negative" title="Wallet not created">{createError}</Note>
                  </div>
                ) : null}

                <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                  {circle.routes.map((route) => {
                    const row = walletFor(route.id);
                    const creation = creationFor(route.id);
                    const busy = creating === route.id;
                    const canCreate = circle.walletCreation.available && !row && creation?.status !== "pending";
                    return (
                      <li key={route.id} className="px-5 py-4 sm:px-6">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center border border-[var(--line)] text-ink-2">
                              <CircleDollarSign size={15} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-baseline gap-2">
                                <span className="text-[0.8125rem] font-semibold text-ink">USDC · {route.label}</span>
                                <span className="font-mono text-[0.5rem] uppercase tracking-[0.08em] text-ink-faint">{route.blockchain}</span>
                                {row ? (
                                  <span className="tag border-positive/30 text-positive">{row.state === "LIVE" ? "Active" : row.state}</span>
                                ) : creation?.status === "pending" ? (
                                  <span className="tag border-warning/30 text-warning">Creating</span>
                                ) : creation?.status === "failed" ? (
                                  <span className="tag border-negative/30 text-negative">Failed</span>
                                ) : (
                                  <span className="tag">Not created</span>
                                )}
                              </div>

                              {row ? (
                                <>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                    <code className="break-all font-mono text-[0.6875rem] text-ink-2">{row.address}</code>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => copyAddress(row.address)}
                                      aria-label={`Copy ${route.label} USDC address`}
                                    >
                                      {copied === row.address ? <><Check size={13} /> Copied</> : "Copy"}
                                    </Button>
                                  </div>
                                  {row.providerBalances ? (
                                    <div className="mt-1.5 font-mono text-[0.6875rem] text-ink-muted">
                                      Wallet balance: {row.providerBalances.map((b) => `${b.amount} ${b.asset}`).join(" · ") || "0 USDC"}
                                    </div>
                                  ) : null}
                                  {row.balanceError ? <div className="mt-1 text-[0.6875rem] text-negative">{row.balanceError}</div> : null}
                                </>
                              ) : (
                                <div className="mt-1 text-[0.75rem] leading-relaxed text-ink-muted">
                                  {creation?.status === "pending"
                                    ? "Your wallet is being created. Refresh in a moment."
                                    : creation?.status === "failed"
                                      ? "Wallet creation failed. No wallet or address was created."
                                      : "No wallet exists on this network yet."}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {row ? (
                              <>
                                <Button asChild variant="ghost" size="sm"><Link href={`/app/receive?network=${encodeURIComponent(route.id)}`}>Receive</Link></Button>
                                <Button asChild variant="ghost" size="sm"><Link href="/app/send/onchain">Withdraw</Link></Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => createWallet(route.id)}
                                loading={busy}
                                disabled={!canCreate || busy}
                                title={canCreate ? undefined : "Wallet creation is not available"}
                              >
                                <Plus size={14} /> {creation?.status === "pending" ? "Creating…" : creation?.status === "failed" ? "Retry creation" : "Create wallet"}
                              </Button>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader
                title="Crypto activity"
                description="Recent deposits and withdrawals."
                action={<Link href="/app/activity" className="link-underline font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">All activity</Link>}
              />
            </div>
            {!circle || (!circle.deposits.length && !circle.withdrawals.length) ? (
              <div className="border-t border-[var(--line)] p-5">
                <EmptyState
                  compact
                  icon={ArrowDownLeft}
                  title="No crypto activity yet"
                  description="Crypto activity will appear here."
                />
              </div>
            ) : (
              <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {circle.deposits.map((deposit) => (
                  <li key={`deposit-${deposit.circleTransactionId}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <div className="text-[0.8125rem] font-semibold text-ink">Deposit · USDC · {deposit.network}</div>
                      <div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">
                        {new Date(deposit.createDate).toLocaleDateString()} · {deposit.txHash ? `${deposit.txHash.slice(0, 10)}…` : "awaiting hash"}
                      </div>
                      <div className="mt-0.5 text-[0.625rem] text-ink-muted">
                        {chainProgress({ state: deposit.chainState, confirmations: deposit.chainConfirmations, requiredConfirmations: deposit.chainRequiredConfirmations, blockNumber: deposit.chainBlockNumber, commitment: deposit.chainCommitment, slot: deposit.chainSlot })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="num text-[0.8125rem] font-semibold text-positive">+{deposit.amount} USDC</div>
                      <div className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted">
                        {deposit.state === "COMPLETE" ? "Credited" : deposit.state.toLowerCase()}
                      </div>
                    </div>
                  </li>
                ))}
                {circle.withdrawals.map((withdrawal) => (
                  <li key={`withdrawal-${withdrawal.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <div className="text-[0.8125rem] font-semibold text-ink">Withdrawal · USDC · {withdrawal.network}</div>
                      <div className="mt-0.5 font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">
                        {new Date(withdrawal.requestedAt).toLocaleDateString()} · {customerWithdrawalStatus(withdrawal.status)}
                      </div>
                      {withdrawal.txHash ? (
                        <div className="mt-0.5 break-all font-mono text-[0.5625rem] text-ink-muted">{withdrawal.txHash}</div>
                      ) : null}
                      {withdrawal.networkFee ? (
                        <div className="mt-0.5 font-mono text-[0.5625rem] text-ink-muted">Network fee {withdrawal.networkFee} USDC</div>
                      ) : null}
                      <div className="mt-0.5 text-[0.625rem] text-ink-muted">
                        {chainProgress({ state: withdrawal.chainState, confirmations: withdrawal.chainConfirmations, requiredConfirmations: withdrawal.chainRequiredConfirmations, blockNumber: withdrawal.chainBlockNumber, commitment: withdrawal.chainCommitment, slot: withdrawal.chainSlot })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="num text-[0.8125rem] font-semibold text-ink">−{withdrawal.amount} USDC</div>
                      <div className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-muted">{customerWithdrawalStatus(withdrawal.status)}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="min-w-0 space-y-6">
          <section className="panel overflow-hidden">
            <div className="p-5 pb-3 sm:p-6 sm:pb-3">
              <SectionHeader
                title="DamFi receiving"
                description="Fiat accounts and your tag."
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
                            {acct ? "Fiat account" : "Not created"}
                          </div>
                        </div>
                      </div>
                      <span className={cn("tag", acct ? "border-warning/30 text-warning" : "border-[var(--line)] text-ink-muted")}>
                        {acct ? "Active" : restricted ? "Restricted" : "Unavailable"}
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
                        <p className="text-[0.75rem] leading-relaxed text-ink-muted">
                          {policy?.reason ?? "Open Receive to request an account."}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="panel overflow-hidden">
            <div className="p-5 sm:p-6">
              <SectionHeader title="Move money" description="Internal transfers are instant and free." />
            </div>
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-2"><ArrowLeftRight size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-ink">Send to a DamFi account</div>
                  <div className="text-[0.75rem] text-ink-muted">No fee.</div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href="/app/send">Send</Link></Button>
              </div>
              <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-2"><ArrowUpRight size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-ink">Withdraw USDC</div>
                  <div className="text-[0.75rem] text-ink-muted">{capabilities.cryptoWithdrawals ? "Sent after review." : "Not available on this account."}</div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href="/app/send/onchain">{capabilities.cryptoWithdrawals ? "Open" : "Details"}</Link></Button>
              </div>
              <div className="flex items-center gap-3.5 px-5 py-4 sm:px-6">
                <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-2"><Landmark size={16} /></span>
                <div className="min-w-0 flex-1">
                  <div className="text-[0.8125rem] font-semibold text-ink">Fiat payouts</div>
                  <div className="text-[0.75rem] text-ink-muted">
                    {capabilities.payouts ? "Available where eligible." : "Not available on this account."}
                  </div>
                </div>
                <Button asChild size="sm" variant="outline"><Link href="/app/send/bank">{capabilities.payouts ? "Open" : "Details"}</Link></Button>
              </div>
            </div>
          </section>

          {circle && !circle.circle.withdrawals ? (
            <UnavailableState
              compact
              title="Withdrawals are unavailable"
              reason="Not available on this account."
            />
          ) : null}
        </aside>
      </div>
    </div>
  );
}
