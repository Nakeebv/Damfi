"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronLeft, Info } from "lucide-react";
import { cn } from "@/lib/utils";
import { ASSETS, SPENDABLE, fmtAmount, fmtUsd, type AssetCode } from "@/lib/assets";
import { PageHeader } from "@/components/page-header";
import { AmountInput } from "@/components/amount-input";
import { AssetSelect } from "@/components/finance/asset-select";
import { Summary, SuccessCard } from "@/components/forms";
import { Note, UnavailableState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useWallet } from "@/components/wallet-context";
import { api } from "@/components/ui/client";
import { BRAND } from "@/lib/brand";

/**
 * Send is a direct DamFi-to-DamFi transfer. It is deliberately not a quote,
 * payout-preparation or conversion wizard. External payouts and on-chain
 * withdrawals live on separate routes.
 */
export function InternalSend() {
  return (
    <div>
      <PageHeader
        eyebrow="Send"
        title="Send to a DamFi account"
        description="Move the same asset directly from your DamFi balance to another DamFi customer. No provider quote or conversion is involved."
        actions={<Button asChild variant="outline"><Link href="/app/receive">Receive instead</Link></Button>}
      />
      <TagSend />
      <section className="mt-10 border-t border-[var(--line)] pt-5">
        <div className="eyebrow">Other money movements</div>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button asChild variant="outline" size="sm"><Link href="/app/send/onchain">USDC withdrawal</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="/app/send/bank">Bank payout</Link></Button>
          <Button asChild variant="outline" size="sm"><Link href="/app/swap">Conversions</Link></Button>
        </div>
        <p className="mt-3 max-w-[42rem] text-[0.75rem] leading-relaxed text-ink-muted">
          Internal DamFi transfers settle immediately in the ledger and never call a provider. USDC withdrawals use Circle and
          require review; bank payouts are unavailable while Circle Payments Network access is not enabled.
        </p>
      </section>
    </div>
  );
}

export function BankSendPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Bank payout"
        title="Send to a bank or mobile wallet"
        description="External fiat payouts require Circle Payments Network access. DamFi is not onboarded, so this route is unavailable."
        actions={<Button asChild variant="outline"><Link href="/app/send">Back to Send</Link></Button>}
      />
      <UnavailableState
        title="Bank and mobile-money payouts aren't available on this account"
        reason="Circle Payments Network requires an approved originating or beneficiary financial-institution relationship. DamFi has not been onboarded to CPN, and no other payout provider is integrated."
        requirement={
          <a href={`mailto:${BRAND.supportEmail}`} className="link-underline font-medium text-[var(--bank-cta-text)]">
            Contact support
          </a>
        }
      />
    </div>
  );
}

export function OnchainSendPage() {
  return (
    <div>
      <PageHeader
        eyebrow="On-chain"
        title="Withdraw USDC"
        description="Send USDC to an external wallet. DamFi reserves the balance, reviews the request, then submits a Circle transaction; settlement is confirmed by Circle."
        actions={<Button asChild variant="outline"><Link href="/app/send">Back to Send</Link></Button>}
      />
      <CryptoSend />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Internal transfer                                                   */
/* ------------------------------------------------------------------ */
function TagSend() {
  const { wallet, reload } = useWallet();
  const [step, setStep] = useState<"compose" | "review" | "done">("compose");
  const [to, setTo] = useState("");
  const [asset, setAsset] = useState<AssetCode>("USD");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recipient, setRecipient] = useState<{ name: string; tag: string } | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

  const n = Number(amount) || 0;
  const available = wallet?.balances[asset] ?? 0;
  const tooMuch = n > available;
  const canReview = to.trim().length >= 2 && n > 0 && !tooMuch;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const key = idempotencyKey ?? crypto.randomUUID();
      if (!idempotencyKey) setIdempotencyKey(key);
      const res = await api<{ recipient: { name: string; tag: string } }>("/api/transfers/internal", {
        body: { to, asset, amount: n, note },
        headers: { "Idempotency-Key": key },
      });
      setRecipient(res.recipient);
      await reload();
      setStep("done");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setStep("compose");
    setAmount("");
    setTo("");
    setNote("");
    setRecipient(null);
    setError(null);
    setIdempotencyKey(null);
  }

  if (!wallet) return <div className="skeleton h-80" />;

  if (step === "done" && recipient) {
    return (
      <SuccessCard
        title="Transfer complete"
        actions={
          <>
            <Button variant="outline" onClick={reset}>Send another</Button>
            <Button asChild><Link href="/app/activity">View activity</Link></Button>
          </>
        }
      >
        <span className="num text-ink">{fmtAmount(n, asset)}</span> is now in {recipient.name}&apos;s balance (@{recipient.tag}).
        Internal transfers settle immediately in the DamFi ledger.
      </SuccessCard>
    );
  }

  if (step === "review") {
    return (
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="panel p-6 sm:p-8">
          <button onClick={() => { setIdempotencyKey(null); setStep("compose"); }} className="mb-5 inline-flex items-center gap-1 text-[0.8125rem] text-ink-muted hover:text-ink">
            <ChevronLeft size={14} /> Edit transfer
          </button>
          <div className="eyebrow">You are sending</div>
          <div className="amount-xl mt-2">{fmtAmount(n, asset)}</div>
          <div className="mt-1 text-[0.875rem] text-ink-muted">to @{to.replace(/^@/, "")}</div>

          <Summary
            className="mt-6"
            rows={[
              { label: "From account", value: `${asset} balance` },
              { label: "Fee", value: "0.00", hint: "Internal transfers are free" },
              { label: "Arrives", value: "Immediately" },
              { label: "Note", value: note || "—" },
            ]}
          />

          {error ? <div className="mt-4"><Note tone="negative" title="Transfer not sent">{error}</Note></div> : null}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => { setIdempotencyKey(null); setStep("compose"); }} className="sm:flex-1">Back</Button>
            <Button onClick={confirm} loading={busy} className="sm:flex-[2]" disabled={busy}>
              {busy ? "Sending…" : `Send ${fmtAmount(n, asset)}`}
            </Button>
          </div>
          <p className="mt-3 text-[0.6875rem] leading-relaxed text-ink-faint">
            Internal transfers cannot be reversed once sent. Check the handle before confirming.
          </p>
        </div>

        <div className="panel h-fit p-6">
          <div className="eyebrow">Before you send</div>
          <ul className="mt-3 space-y-3">
            {[
              ["Handle, not email guess", "Confirm the @tag with the recipient. A transfer to the wrong handle cannot be recalled."],
              ["Asset stays the same", "This moves the same asset. Use Convert for cross-asset movement."],
              ["Settles instantly", "The transfer is recorded immediately and cannot be recalled."],
            ].map(([t, d]) => (
              <li key={t} className="flex gap-2.5">
                <Info size={14} className="mt-0.5 shrink-0 text-ink-faint" />
                <div>
                  <div className="text-[0.8125rem] font-medium text-ink-2">{t}</div>
                  <div className="text-[0.75rem] leading-relaxed text-ink-muted">{d}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canReview) {
            setIdempotencyKey(crypto.randomUUID());
            setStep("review");
          }
        }}
        className="panel p-6 sm:p-7"
      >
        <div className="space-y-5">
          <Field label="Recipient handle" htmlFor="recipient" required hint="Tag or email">
            <Input
              id="recipient"
              placeholder="@tag or email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </Field>

          <Field label="Asset" htmlFor="asset">
            <AssetSelect id="asset" value={asset} onChange={setAsset} assets={ASSET_CODES_ALL} balances={wallet.balances} />
          </Field>

          <AmountInput
            label="Amount"
            asset={asset}
            value={amount}
            onChange={setAmount}
            available={available}
            onMax={() => setAmount(String(available))}
            error={tooMuch ? `You only have ${fmtAmount(available, asset)} available.` : null}
            hint="Internal transfers are free."
            usdValue={wallet.market.rates && asset !== "USD" ? n * wallet.market.rates[asset] : null}
          />

          <Field label="Note" htmlFor="note" hint="Optional · max 120 characters">
            <Input id="note" placeholder="What is this for?" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} />
          </Field>
        </div>

        {error ? <div className="mt-5"><Note tone="negative" title="Transfer not sent">{error}</Note></div> : null}

        <Button type="submit" className="mt-6 w-full" disabled={!canReview}>
          Review transfer <ArrowRight size={16} />
        </Button>
      </form>

      <div className="flex flex-col gap-5">
        <div className="panel p-5">
          <div className="eyebrow">Available</div>
          <div className="mt-3 divide-y divide-[var(--line)]">
            {SPENDABLE.map((a) => (
              <div key={a} className="flex items-center justify-between py-2.5">
                <span className="text-[0.8125rem] text-ink-2">{ASSETS[a].name}</span>
                <span className="num text-[0.875rem] font-semibold text-ink">{fmtAmount(wallet.balances[a], a)}</span>
              </div>
            ))}
          </div>
        </div>
        <Note tone="neutral" title="Instant and free">
          Transfers between DamFi accounts are instant and free. The recipient can use the balance immediately.
        </Note>
      </div>
    </div>
  );
}

const ASSET_CODES_ALL: AssetCode[] = ["USD", "EUR", "USDC", "BTC", "ETH"];

/* ------------------------------------------------------------------ */
/* Circle USDC withdrawal                                              */
/* ------------------------------------------------------------------ */
type CircleData = {
  circle: { environment: string; wallets: boolean; deposits: boolean; withdrawals: boolean; mint: boolean; cpn: boolean };
  routes: { id: string; label: string; blockchain: string; addressKind: "evm" | "sol"; asset: string }[];
};

type Quote = { amount: string; fee: string; total: string; min: string; max: string; network: string; blockchain: string };

type Withdrawal = {
  id: string;
  status: string;
  amount: string;
  fee: string;
  total: string;
  network: string;
  address: string;
  requestedAt: string;
};

function CryptoSend() {
  const { wallet, reload } = useWallet();
  const [data, setData] = useState<CircleData | null>(null);
  const [network, setNetwork] = useState("Base");
  const [address, setAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [step, setStep] = useState<"compose" | "review" | "done">("compose");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [withdrawal, setWithdrawal] = useState<Withdrawal | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string | null>(null);

  useEffect(() => {
    api<CircleData>("/api/circle/wallet")
      .then((next) => {
        setData(next);
        if (next.routes.length && !next.routes.some((r) => r.id === network)) setNetwork(next.routes[0].id);
      })
      .catch((e) => setError((e as Error).message));
    // Network selection is initialised once from the server catalogue.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const route = data?.routes.find((r) => r.id === network);
  const nets = data?.routes ?? [];
  const amountNum = Number(amount) || 0;
  const available = wallet?.balances.USDC ?? 0;
  const tooMuch = amountNum > available;

  if (!wallet) return <div className="skeleton h-80" />;

  if (!wallet.capabilities.cryptoWithdrawals) {
    return (
      <UnavailableState
        title="USDC withdrawals aren't available on this account"
        reason="Crypto withdrawals are not enabled on this deployment. Your DamFi balances remain yours and internal transfers still work."
        requirement={
          <a href={`mailto:${BRAND.supportEmail}`} className="link-underline font-medium text-[var(--bank-cta-text)]">
            Contact support
          </a>
        }
      />
    );
  }

  if (step === "done" && withdrawal) {
    return (
      <SuccessCard
        title="Withdrawal requested"
        actions={<><Button asChild variant="outline"><Link href="/app/activity">Track status</Link></Button><Button asChild><Link href="/app/send">Done</Link></Button></>}
        note={
          <Note tone="warning" title="Pending review">
            Your USDC balance is reserved. The request is reviewed before it is submitted to Circle; it is not a completed
            withdrawal until Circle reports success.
          </Note>
        }
      >
        <span className="num text-ink">{fmtAmount(Number(withdrawal.amount), "USDC")}</span> to {withdrawal.address.slice(0, 6)}…{withdrawal.address.slice(-4)} on {withdrawal.network}.
        Status: <span className="font-mono text-[0.75rem] uppercase tracking-[0.08em]">{withdrawal.status.replaceAll("_", " ")}</span>.
      </SuccessCard>
    );
  }

  async function review(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await api<{ quote: Quote }>("/api/circle/withdrawals/quote", {
        body: { asset: "USDC", network, amount },
      });
      setQuote(res.quote);
      setIdempotencyKey(crypto.randomUUID());
      setStep("review");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!quote || !idempotencyKey) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ withdrawal: Withdrawal; duplicate: boolean }>("/api/circle/withdrawals", {
        body: { asset: "USDC", network, address, amount },
        headers: { "Idempotency-Key": idempotencyKey },
      });
      setWithdrawal(res.withdrawal);
      await reload();
      setStep("done");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (step === "review" && quote) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="panel p-6 sm:p-8">
          <button onClick={() => setStep("compose")} className="mb-5 inline-flex items-center gap-1 text-[0.8125rem] text-ink-muted hover:text-ink">
            <ChevronLeft size={14} /> Edit withdrawal
          </button>
          <div className="eyebrow">You are withdrawing</div>
          <div className="amount-xl mt-2">{fmtAmount(Number(quote.amount), "USDC")}</div>
          <div className="mt-1 text-[0.875rem] text-ink-muted">on {route?.label ?? network}</div>

          <div className="mt-5 border-y border-[var(--line)] py-3">
            <div className="eyebrow">Destination</div>
            <div className="num mt-1 break-all text-[0.75rem] text-ink-2">{address}</div>
          </div>

          <Summary
            className="mt-5"
            rows={[
              { label: "Withdrawal amount", value: `${quote.amount} USDC` },
              { label: "DamFi fee", value: `${quote.fee} USDC`, hint: "Calculated by the active pricing rule" },
              { label: "Reserved from balance", value: `${quote.total} USDC`, strong: true },
              { label: "Network fee", value: "Paid by Circle Gas Station, not deducted here" },
            ]}
          />

          {error ? <div className="mt-4"><Note tone="negative" title="Withdrawal not requested">{error}</Note></div> : null}

          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => setStep("compose")} className="sm:flex-1">Back</Button>
            <Button onClick={confirm} loading={busy} className="sm:flex-[2]" disabled={busy}>
              {busy ? "Reserving…" : `Request ${fmtAmount(Number(quote.amount), "USDC")} withdrawal`}
            </Button>
          </div>
          <p className="mt-3 text-[0.6875rem] leading-relaxed text-ink-faint">
            Do not resubmit this request. A retry with the same idempotency key returns the original request.
          </p>
        </div>

        <div className="flex flex-col gap-5">
          <Note tone="negative" title="Irreversible once sent">
            On-chain transfers cannot be recalled. Send only USDC on {route?.label}. A transfer on the wrong network can be lost.
          </Note>
          <div className="panel p-5">
            <div className="eyebrow">Address check</div>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">
              Confirm the first and last six characters with the recipient. Circle validates the address again before
              submission.
            </p>
            <div className="num mt-3 break-all text-[0.75rem] text-ink-2">{address}</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={review} className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
      <div className="panel space-y-5 p-6 sm:p-7">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Asset" htmlFor="casset">
            <select id="casset" disabled className="h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface-2)] px-3 text-[0.875rem] text-ink-2">
              <option>USDC · {fmtAmount(available, "USDC")} available</option>
            </select>
          </Field>
          <Field label="Network" htmlFor="cnet">
            <select
              id="cnet"
              className="h-11 w-full rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-3 text-[0.875rem] text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
            >
              {nets.map((n) => <option key={n.id} value={n.id}>{n.label}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Wallet address" htmlFor="caddr" hint={`A ${route?.label ?? ""} USDC address`}>
          <Input
            id="caddr"
            className={cn("font-mono text-[0.8125rem]")}
            placeholder={route?.addressKind === "sol" ? "Solana address" : "0x…"}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
            autoCapitalize="none"
            spellCheck={false}
          />
        </Field>

        <AmountInput
          label="Amount"
          asset="USDC"
          value={amount}
          onChange={setAmount}
          available={available}
          onMax={() => setAmount(String(available))}
          error={tooMuch ? `You only have ${fmtAmount(available, "USDC")} available.` : null}
          hint="The DamFi fee is shown before you confirm. The network fee is paid by the platform, not deducted from your amount."
        />

        {error ? <Note tone="negative" title="Withdrawal not requested">{error}</Note> : null}
        <Button type="submit" className="w-full" loading={busy} disabled={!address || !Number(amount) || tooMuch}>
          Review withdrawal <ArrowUpRight size={16} />
        </Button>
        <p className="text-[0.6875rem] leading-relaxed text-ink-faint">
          Withdrawals are reserved immediately, reviewed by DamFi, then submitted to Circle. The destination and amount cannot
          be changed after submission.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        <Note tone="negative" title="Irreversible">
          On-chain transfers cannot be recalled. Send only USDC on {route?.label ?? "the selected network"}. A transfer on the
          wrong network is lost.
        </Note>
        <div className="panel p-5">
          <div className="eyebrow">Address check</div>
          <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">
            The address format is validated for the selected network before submission. Visual checks alone are not enough —
            confirm the first and last six characters with the recipient.
          </p>
          {address ? <div className="num mt-3 break-all text-[0.75rem] text-ink-2">{address}</div> : null}
        </div>
        <div className="panel p-5">
          <div className="eyebrow">Available now</div>
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[0.8125rem] text-ink-2">USDC balance</span>
            <span className="num text-[0.875rem] font-semibold text-ink">{fmtAmount(available, "USDC")}</span>
          </div>
          <div className="mt-1 text-right text-[0.6875rem] text-ink-muted">≈ {fmtUsd(available)}</div>
        </div>
      </div>
    </form>
  );
}
