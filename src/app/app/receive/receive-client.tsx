"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { AtSign, Building2, CheckCircle2, Clock, Info, Landmark, Plus, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { CopyField } from "@/components/copy-field";
import { Note, UnavailableState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWallet, type VirtualAccount } from "@/components/wallet-context";
import { api } from "@/components/ui/client";
import { BRAND } from "@/lib/brand";

export function ReceiveClient({ tag, email, qr, publicUrl }: { tag: string; email: string; qr: ReactNode; publicUrl: string }) {
  const { wallet } = useWallet();
  const [tab, setTab] = useState("USD");

  return (
    <div>
      <PageHeader
        eyebrow="Receive"
        title="Get paid"
        description="Bank details for the currencies available to your account, or instant transfers to your DamFi tag."
        actions={<Button asChild variant="outline"><Link href="/app/send">Send money</Link></Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="line" className="mb-7 w-full justify-start overflow-x-auto">
          {[
            { id: "USD", label: "USD account" },
            { id: "EUR", label: "EUR account" },
            { id: "TAG", label: "DamFi tag" },
          ].map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="flex-none shrink-0 px-4">{t.label}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="USD"><AccountPanel currency="USD" /></TabsContent>
        <TabsContent value="EUR"><AccountPanel currency="EUR" /></TabsContent>
        <TabsContent value="TAG"><TagPanel tag={tag} email={email} qr={qr} publicUrl={publicUrl} /></TabsContent>
      </Tabs>

      <section className="mt-10 grid gap-6 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
        <div className="panel p-5 sm:p-6">
          <SectionHeader title="Receiving rules" description="A few details that keep incoming payments moving." />
          <dl className="mt-2 divide-y divide-[var(--line)]">
            {[
              ["Match the network", "Crypto deposits must use a network supported for that asset."],
              ["Send from an account in your name", "Third-party senders can trigger additional review."],
              ["Settlement is confirmed", "A balance changes only when a payment settles."],
              ["Reference the account holder", "Use the holder name shown in your details so the payment is not returned."],
            ].map(([t, d]) => (
              <div key={t} className="grid gap-1 py-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6">
                <dt className="text-[0.8125rem] font-semibold text-ink-2">{t}</dt>
                <dd className="text-[0.8125rem] leading-relaxed text-ink-muted">{d}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="panel p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-[var(--bank-prestige-accent)]" />
            <div className="eyebrow">Account</div>
          </div>
          <div className="mt-4 space-y-3 text-[0.8125rem]">
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-muted">Verification</span>
              <span className={cn("font-mono text-[0.5625rem] uppercase tracking-[0.08em]", wallet?.user.kycStatus === "verified" ? "text-positive" : "text-ink-2")}>
                {wallet?.user.kycStatus === "verified" ? "Verified" : "Not verified"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-muted">Accounts</span>
              <span className="font-mono text-[0.5625rem] uppercase tracking-[0.08em] text-ink-2">{wallet?.accounts.length ?? 0} active</span>
            </div>
          </div>
          <p className="mt-5 border-t border-[var(--line)] pt-4 text-[0.75rem] leading-relaxed text-ink-muted">
            Details are issued for your profile, but a platform-controlled settlement destination is not a personal receiving wallet.
          </p>
        </div>
      </section>
    </div>
  );
}

function AccountPanel({ currency }: { currency: "USD" | "EUR" }) {
  const { wallet, reload } = useWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const acct: VirtualAccount | undefined = wallet?.accounts.find((a) => a.currency === currency);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/receive/accounts", { body: { currency } });
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!wallet) return <div className="skeleton h-72" />;

  const policy = wallet.receivingPolicies?.[currency];
  if (!acct && policy && !policy.available) {
    return (
      <UnavailableState
        title={`${currency} receiving accounts aren't available for your country`}
        reason={policy.reason ?? "No provider banking rail is available for your country of residence."}
        requirement={
          <span>
            USD receiving remains available where a provider rail exists. Contact support if your country of residence has changed.
          </span>
        }
      />
    );
  }

  if (!acct && !wallet.capabilities.receiving) {
    return (
      <UnavailableState
        title={`${currency} receiving accounts aren't available on this account`}
        reason="Contact support if you believe this is a mistake. We'll help you with the next step."
        requirement={
          <a href={`mailto:${BRAND.supportEmail}`} className="link-underline font-medium text-[var(--bank-cta-text)]">
            Contact support
          </a>
        }
      />
    );
  }

  if (!acct) {
    return (
      <div className="panel overflow-hidden">
        <div className="grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center border border-[var(--line)] text-ink-2"><Landmark size={18} /></span>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-muted">
                {currency === "USD" ? "ACH · Fedwire · SWIFT" : "SEPA · SEPA Instant"}
              </div>
            </div>
            <h2 className="mt-6 font-display text-[clamp(1.6rem,1.2rem+1vw,2rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-ink">
              Create your {currency === "USD" ? "US dollar" : "euro"} account
            </h2>
            <p className="mt-3 max-w-[30rem] text-[0.875rem] leading-relaxed text-ink-muted">
              {currency === "USD"
                ? "Get US bank details for Noah's bank-deposit-to-crypto workflow. These details are not a USD ledger account and do not create a spendable DamFi USD balance."
                : "Get your own IBAN for Noah's euro bank-deposit workflow."}
            </p>

            {error ? <div className="mt-5"><Note tone="negative" title="Account not created">{error}</Note></div> : null}
            {wallet.user.kycStatus !== "verified" ? (
              <div className="mt-5">
                <Note tone="warning" title="Verification required">
                  Complete identity verification before a receiving account can be issued.{" "}
                  <Link href="/app/settings" className="link-underline font-medium">Go to verification</Link>.
                </Note>
              </div>
            ) : null}

            <Button onClick={create} loading={busy} className="mt-6 w-full sm:w-auto" disabled={wallet.user.kycStatus !== "verified"}>
              {busy ? "Creating account…" : <><Plus size={15} /> Create {currency} account</>}
            </Button>
          </div>

          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)] lg:border-t-0 lg:border-l lg:pl-8">
            {[
              ["Your own details", "Account number, routing and holder name for your account."],
              ["No pooled wallet", "You receive account references in your name."],
              ["Provider conversion", "The provider converts an eligible bank deposit into crypto at the configured destination; it is not a customer USD balance."],
              ["Compliance first", "Verification must be approved before an account can be opened."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3 py-3.5 first:pt-0">
                <span className="font-mono text-[0.5rem] uppercase tracking-[0.1em] text-ink-faint">0{i + 1}</span>
                <div>
                  <div className="text-[0.8125rem] font-semibold text-ink-2">{t}</div>
                  <div className="mt-0.5 text-[0.75rem] leading-relaxed text-ink-muted">{d}</div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  const rails = [acct.rail, ...(acct.related ?? []).map((r) => r.rail).filter(Boolean)]
    .filter(Boolean)
    .map((r) => String(r).replace("Bank", ""));
  const swift = (acct.related ?? []).find((r) => r.rail === "BankSwift" && r.bankCode);

  return (
    <div className="space-y-5">
      <div className="panel overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-muted"><Building2 size={17} /></span>
            <div>
              <div className="text-[0.9375rem] font-semibold text-ink">{currency === "USD" ? "US dollar account" : "Euro account"}</div>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">{rails.join(" · ")}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm"><Link href="/app/receive/document">Account document</Link></Button>
            <span className="tag border-positive/30 text-positive">Active</span>
          </div>
        </div>

        {currency === "USD" ? (
          <div className="border-b border-[var(--line)] bg-[var(--surface-2)] px-5 py-4 sm:px-6">
            <Note tone="warning" title="Platform settlement — not a personal crypto address">
              This USD bank detail is used by Noah&apos;s fiat-to-crypto workflow and currently settles to a platform-controlled
              destination, not a customer-owned wallet. Do not use it expecting a spendable DamFi USD balance or a personal
              crypto deposit address.
            </Note>
          </div>
        ) : null}
        <div className="divide-y divide-[var(--line)] px-5 sm:px-6">
          <CopyField label="Account holder" value={acct.holderName} mono={false} />
          <CopyField label={currency === "USD" ? "Account number" : "IBAN"} value={acct.accountNumber} />
          <CopyField label={currency === "USD" ? "Routing number (ACH / wire)" : "BIC / SWIFT"} value={acct.bankCode} />
          {swift ? <CopyField label="SWIFT / BIC" value={swift.bankCode} /> : null}
          <CopyField label="Bank" value={acct.bankName} mono={false} />
          <CopyField label="Bank address" value={acct.bankAddress} mono={false} />
        </div>

        <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-5 py-4 sm:px-6">
          <div className="flex items-start gap-2 text-[0.75rem] leading-relaxed text-ink-muted">
            <ShieldCheck size={14} className="mt-0.5 shrink-0 text-positive" />
            {currency === "USD"
              ? "ACH usually settles in 1–3 business days; domestic wires often same day."
              : "SEPA Instant usually lands the same day; standard SEPA takes 1–3 business days."}
          </div>
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="panel p-5">
          <div className="eyebrow">How to share</div>
          <ol className="mt-4 space-y-3">
            {[
              ["Send the exact details", "Share the account holder, account number and routing/SWIFT as shown."],
              ["Ask the sender to include your name", "Mismatched sender names can trigger review."],
              ["Wait for settlement", "The balance updates when the payment settles."],
            ].map(([t, d], i) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border border-[var(--line)] font-mono text-[0.5rem] text-ink-muted">
                  {i + 1}
                </span>
                <div>
                  <div className="text-[0.8125rem] font-semibold text-ink-2">{t}</div>
                  <div className="mt-0.5 text-[0.75rem] leading-relaxed text-ink-muted">{d}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="panel p-5">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-ink-muted" />
            <div className="eyebrow">Settlement</div>
          </div>
          <p className="mt-4 text-[0.8125rem] leading-relaxed text-ink-muted">
            Every deposit is matched to your account by its payment reference and credited once when it settles.
          </p>
        </div>
      </div>
    </div>
  );
}

function TagPanel({ tag, email, qr, publicUrl }: { tag: string; email: string; qr: ReactNode; publicUrl: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
      <div className="panel overflow-hidden">
        <div className="p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-[var(--bank-prestige-accent)]">
              <AtSign size={16} />
            </span>
            <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-muted">Instant · no fee</div>
          </div>
          <div className="mt-7 font-display text-[clamp(2.2rem,1.7rem+1.8vw,3.2rem)] font-semibold tracking-[-0.035em] text-ink">@{tag}</div>
          <p className="mt-3 max-w-[30rem] text-[0.875rem] leading-relaxed text-ink-muted">
            Anyone with a DamFi account can send to this tag or to {email}. Transfers between accounts are immediate and free.
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            <Button onClick={copy} variant="outline">
              {copied ? <><CheckCircle2 size={15} className="text-positive" /> Link copied</> : "Copy receive link"}
            </Button>
            <Button asChild variant="ghost">
              <Link href="/app/send">Send to someone</Link>
            </Button>
          </div>

          <div className="mt-7 border-t border-[var(--line)] pt-4">
            <div className="eyebrow">Receive link</div>
            <div className="mt-1.5 break-all font-mono text-[0.6875rem] text-ink-muted">{publicUrl}</div>
          </div>
        </div>
        <div className="border-t border-[var(--line)] bg-[var(--surface-2)] px-6 py-4">
          <div className="flex items-start gap-2 text-[0.75rem] leading-relaxed text-ink-muted">
            <Info size={14} className="mt-0.5 shrink-0" /> Your tag is a payment handle, not a secret. The receive page shows only your tag and how to send.
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center border border-[var(--line)] bg-[var(--bank-cta-bg)] p-6 text-[var(--bank-cta-text)] sm:p-8">
        <div className="bg-[var(--bank-cta-bg)] p-1">{qr}</div>
        <div className="mt-4 flex items-center gap-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-[rgba(15,31,23,0.72)]">
          <Info size={12} /> Scan to open the public receive page
        </div>
        <div className="mt-1 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-[rgba(15,31,23,0.72)]">@{tag}</div>
      </div>
    </div>
  );
}
