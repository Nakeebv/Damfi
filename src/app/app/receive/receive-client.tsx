"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { AtSign, CheckCircle2, Info, Landmark, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader, SectionHeader } from "@/components/page-header";
import { CopyField } from "@/components/copy-field";
import { AddressQr } from "@/components/finance/address-qr";
import { Note, UnavailableState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWallet, type VirtualAccount } from "@/components/wallet-context";
import { api } from "@/components/ui/client";
import { BRAND } from "@/lib/brand";

type CircleWalletData = {
  circle: {
    environment: string;
    wallets: boolean;
    deposits: boolean;
    withdrawals: boolean;
    mint: boolean;
    cpn: boolean;
    walletCreation?: boolean;
    walletCreationReason?: string | null;
    readonlyVerified?: boolean;
  };
  routes: { id: string; label: string; blockchain: string; addressKind: "evm" | "sol"; asset: string }[];
  wallets: { network: string; label: string; address: string; blockchain: string; state: string }[];
};

export function ReceiveClient({ tag, email, qr, publicUrl }: { tag: string; email: string; qr: ReactNode; publicUrl: string }) {
  const [tab, setTab] = useState("USDC");

  return (
    <div>
      <PageHeader
        eyebrow="Receive"
        title="Get paid"
        description="Fiat accounts, crypto addresses, or your DamFi tag."
        actions={<Button asChild variant="outline"><Link href="/app/send">Send money</Link></Button>}
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList variant="line" className="mb-7 w-full justify-start overflow-x-auto">
          {[
            { id: "USDC", label: "USDC" },
            { id: "USD", label: "USD account" },
            { id: "EUR", label: "EUR account" },
            { id: "TAG", label: "DamFi tag" },
          ].map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="flex-none shrink-0 px-4">{t.label}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="USDC"><CircleDepositPanel /></TabsContent>
        <TabsContent value="USD"><FiatAccountPanel currency="USD" /></TabsContent>
        <TabsContent value="EUR"><FiatAccountPanel currency="EUR" /></TabsContent>
        <TabsContent value="TAG"><TagPanel tag={tag} email={email} qr={qr} publicUrl={publicUrl} /></TabsContent>
      </Tabs>

    </div>
  );
}

function CircleDepositPanel() {
  const [data, setData] = useState<CircleWalletData | null>(null);
  const [network, setNetwork] = useState("Base");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await api<CircleWalletData>("/api/circle/wallet");
      setData(next);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("network");
    // The query string is external state; set once after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (requested) setNetwork(requested);
  }, []);

  const activeNetwork = data?.routes.some((r) => r.id === network) ? network : (data?.routes[0]?.id ?? "Base");
  const route = data?.routes.find((r) => r.id === activeNetwork);
  const wallet = data?.wallets.find((row) => row.network === activeNetwork);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/circle/wallet", { body: { network: activeNetwork } });
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error && !data) {
    return <Note tone="negative" title="Receiving status unavailable">{error}</Note>;
  }
  if (!data) return <div className="skeleton h-72" />;

  if (!data.circle.deposits) {
    return (
      <UnavailableState
        title="Crypto receiving isn't available on this account"
        reason={
          "Crypto receiving is not available on this account."
        }
        requirement={<a href={`mailto:${BRAND.supportEmail}`} className="link-underline font-medium text-[var(--bank-cta-text)]">Contact support</a>}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-muted"><Wallet size={17} /></span>
            <div>
              <div className="text-[0.9375rem] font-semibold text-ink">USDC deposit</div>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">Crypto wallet</div>
            </div>
          </div>
          <label className="flex items-center gap-2 text-[0.75rem] text-ink-muted" htmlFor="circle-network">
            Network
            <select
              id="circle-network"
              value={activeNetwork}
              onChange={(e) => setNetwork(e.target.value)}
              className="h-9 rounded-[var(--r-sm)] border border-[var(--line-strong)] bg-[var(--surface)] px-2.5 text-[0.75rem] text-ink outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/20"
            >
              {data.routes.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </label>
        </div>

        {wallet ? (
          <>
            <div className="divide-y divide-[var(--line)] px-5 sm:px-6">
              <CopyField label="Network" value={route?.label ?? wallet.label} mono={false} />
              <CopyField label="USDC address" value={wallet.address} />
              <div className="flex items-center gap-4 py-4">
                <AddressQr value={wallet.address} label={`${route?.label ?? wallet.label} USDC address`} />
              </div>
              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <div className="eyebrow">Status</div>
                  <div className="mt-1 font-mono text-[0.6875rem] uppercase tracking-[0.08em] text-positive">{wallet.state === "LIVE" ? "Active" : wallet.state}</div>
                </div>
                <Button asChild variant="outline" size="sm"><Link href="/app/activity">Deposit activity</Link></Button>
              </div>
            </div>
          </>
        ) : (
          <div className="p-6 sm:p-8">
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center border border-[var(--line)] text-ink-2"><Landmark size={18} /></span>
                <div className="font-mono text-[0.5625rem] uppercase tracking-[0.14em] text-ink-muted">USDC · {route?.label}</div>
              </div>
              <h2 className="mt-6 font-display text-[clamp(1.6rem,1.2rem+1vw,2rem)] font-semibold leading-[1.05] tracking-[-0.025em] text-ink">
                Generate your {route?.label} address
              </h2>
              <p className="mt-3 text-[0.875rem] leading-relaxed text-ink-muted">
                Create your {route?.label} wallet to receive USDC.
              </p>
              {error ? <div className="mt-5"><Note tone="negative" title="Address not created">{error}</Note></div> : null}
              <Button onClick={create} loading={busy} className="mt-6 w-full sm:w-auto">
                {busy ? "Generating…" : `Generate ${route?.label} address`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const RAIL_LABELS: Record<string, string> = {
  BankAch: "Bank ACH",
  BankFedwire: "Bank Fedwire",
  BankSepa: "Bank SEPA",
  BankSwift: "Bank SWIFT",
};

function railLabel(rail: string) {
  return RAIL_LABELS[rail] ?? rail.replace(/^Bank/, "Bank ");
}

function FiatAccountPanel({ currency }: { currency: "USD" | "EUR" }) {
  const { wallet, reload } = useWallet();
  const [data, setData] = useState<{
    items: VirtualAccount[];
    deposits: { id: string; asset: string; amount: string; status: string; title: string; createdAt: string; providerRef?: string | null }[];
    available: boolean;
    policies: Record<"USD" | "EUR", { available: boolean; reason?: string; code?: string }>;
    country: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api("/api/receive/accounts"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const acct = data?.items.find((a) => a.currency === currency) ?? wallet?.accounts.find((a) => a.currency === currency);
  const policy = data?.policies?.[currency] ?? wallet?.receivingPolicies?.[currency];
  const verified = wallet?.user.kycStatus === "verified";

  async function requestAccount() {
    setBusy(true);
    setError(null);
    try {
      await api("/api/receive/accounts", { body: { currency } });
      await Promise.all([load(), reload()]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!data && !wallet) return <div className="skeleton h-72" />;

  if (!acct) {
    const unavailable = data ? !data.available : false;
    return (
      <div className="space-y-4">
        <UnavailableState
          title={unavailable ? `${currency} fiat accounts are not enabled` : `${currency} receiving account not created`}
          reason={
            policy?.available === false
              ? policy.reason ?? "Receiving is restricted for this account."
              : unavailable
                ? "Fiat accounts aren't available on this account."
                : `Request a ${currency} account.`
          }
          requirement={
            policy?.available === false ? undefined : (
              <div className="flex flex-col items-start gap-2">
                <Button onClick={requestAccount} loading={busy} disabled={unavailable || busy || !verified}>
                  {busy ? "Requesting…" : `Request ${currency} account`}
                </Button>
                {!verified ? <span className="text-[0.6875rem] text-ink-muted">Verify your identity first.</span> : null}
              </div>
            )
          }
        />
        {error ? <Note tone="negative" title="Account not created">{error}</Note> : null}
      </div>
    );
  }

  const deposits = (data?.deposits ?? []).filter((tx) => tx.asset === currency);

  return (
    <div className="space-y-5">
      <div className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center border border-[var(--line)] text-ink-muted"><Landmark size={17} /></span>
            <div>
              <div className="text-[0.9375rem] font-semibold text-ink">{currency} account</div>
              <div className="font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-ink-muted">{railLabel(acct.rail)}</div>
            </div>
          </div>
          <span className={cn("tag", acct.status === "active" ? "border-positive/30 text-positive" : "border-warning/30 text-warning")}>
            {acct.status === "active" ? "Active" : acct.status ?? "Active"}
          </span>
        </div>
        <div className="divide-y divide-[var(--line)] px-5 sm:px-6">
          <CopyField label="Account holder" value={acct.holderName ?? ""} mono={false} />
          <CopyField label={currency === "USD" ? "Account number" : "IBAN"} value={acct.accountNumber} />
          {acct.bankCode ? <CopyField label={currency === "USD" ? "Routing number" : "BIC / SWIFT"} value={acct.bankCode} /> : null}
          {acct.bankName ? <CopyField label="Bank" value={acct.bankName} mono={false} /> : null}
          {acct.bankAddress ? <CopyField label="Bank address" value={acct.bankAddress} mono={false} /> : null}
        </div>
      </div>

      <div className="panel overflow-hidden">
        <div className="p-5 sm:p-6">
          <SectionHeader title="Incoming transfers" />
        </div>
        {deposits.length ? (
          <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {deposits.map((tx) => (
              <li key={tx.id} className="flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
                <div>
                  <div className="text-[0.8125rem] font-semibold text-ink">{tx.title}</div>
                  <div className="font-mono text-[0.5625rem] uppercase tracking-[0.06em] text-ink-muted">
                    {new Date(tx.createdAt).toLocaleDateString()} · {tx.status}
                  </div>
                </div>
                <div className={cn("num text-[0.8125rem] font-semibold", tx.status === "completed" ? "text-positive" : "text-ink-muted")}>
                  +{tx.amount} {currency}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="border-t border-[var(--line)] px-5 py-4 text-[0.8125rem] text-ink-muted">No fiat deposits recorded yet.</p>
        )}
      </div>
      {error ? <Note tone="negative" title="Account action failed">{error}</Note> : null}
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
      </div>

      <div className="flex flex-col items-center justify-center border border-[var(--line)] bg-[var(--bank-cta-bg)] p-6 text-[var(--bank-cta-text)] sm:p-8">
        <div className="bg-[var(--bank-cta-bg)] p-1">{qr}</div>
        <div className="mt-4 flex items-center gap-1.5 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-[rgba(15,31,23,0.72)]">
          <Info size={12} /> Scan to receive
        </div>
        <div className="mt-1 font-mono text-[0.5625rem] uppercase tracking-[0.1em] text-[rgba(15,31,23,0.72)]">@{tag}</div>
      </div>
    </div>
  );
}
