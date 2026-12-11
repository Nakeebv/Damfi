import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { BRAND } from "@/lib/brand";
import { Button } from "@/components/ui/button";
import { canAccessInternalSurfaces } from "@/lib/internal-access";

export const metadata = {
  title: "Engineering reference",
  robots: { index: false, follow: false },
};

const TOC = [
  ["arch", "Architecture"],
  ["capabilities", "Capabilities"],
  ["config", "Configuration"],
  ["env", "Environments"],
  ["routes", "Route map"],
  ["flows", "Money flows"],
  ["webhooks", "Webhooks"],
  ["ledger", "Ledger rules"],
  ["prod", "Go-live checklist"],
  ["mobile", "Apps"],
  ["legal", "Legal notes"],
] as const;

const ROUTES: [string, string, string, string][] = [
  ["POST", "/api/auth/signup", "—", "Account creation. Rate-limited, same-origin enforced, zero starting balance."],
  ["POST", "/api/auth/login · logout · logout-all", "—", "Session issue, revocation, and revoke-all."],
  ["GET", "/api/wallet", "—", "Balances, market snapshot, capability matrix, accounts, recent activity."],
  ["GET", "/api/transactions", "—", "Activity feed, newest first, customer-scoped."],
  ["GET", "/api/rates", "—", "Indicative reference prices. Display only; never settles a balance."],
  ["GET/POST", "/api/kyc", "GET /customers/{id} · POST /onboarding/{id}", "Status sync and hosted verification. 503 when no partner is configured."],
  ["POST", "/api/receive/accounts", "POST /workflows/bank-deposit-to-onchain-address", "Issues a dedicated USD/EUR account. 503 when no partner is configured."],
  ["GET", "/api/payouts/countries", "GET /channels/sell/countries", "Partner destinations."],
  ["GET", "/api/payouts/channels", "GET /channels/sell", "Live channels with rate, fees and limits. Never hardcoded."],
  ["GET", "/api/payouts/form", "GET /channels/{ChannelID}/form", "JSON-Schema recipient form."],
  ["POST", "/api/payouts/prepare", "POST /transactions/sell/prepare", "Authoritative quote + FormSessionID."],
  ["POST", "/api/payouts", "POST /transactions/sell", "Executes a payout; pending until webhook."],
  ["POST", "/api/transfers/crypto", "POST /transactions/withdraw", "On-chain withdrawal with Travel Rule data."],
  ["POST", "/api/transfers/internal", "— (ledger)", "Instant internal transfer between customers."],
  ["POST", "/api/swap", "—", "Returns 501: conversion is not offered."],
  ["POST", "/api/bills", "—", "Returns 501: bill payments are not offered."],
  ["POST", "/api/webhooks/noah", "Customer · FiatDeposit · Transaction", "Signature-verified, deduplicated, ledger-applying."],
  ["GET", "/api/health", "—", "Database liveness."],
];

const ENV: [string, string, string][] = [
  ["DATABASE_URL", "postgres://…", "PostgreSQL connection used by Drizzle."],
  ["NOAH_API_KEY", "—", "Payments partner key. When empty, provider-backed operations stay unavailable."],
  ["NOAH_ENV", "sandbox | production", "Selects the partner host. Test asset and network names are mapped automatically."],
  ["NOAH_BASE_URL", "https://…", "Optional override of the partner API host."],
  ["NOAH_SIGNING_PRIVATE_KEY", "ES384 PEM", "Signs every partner request with an Api-Signature JWT. Mandatory in production."],
  ["NOAH_SETTLEMENT_ADDRESS", "address", "Destination for converted deposits."],
  ["NOAH_DEPOSIT_NETWORK", "Base", "Settlement network for deposit conversion."],
  ["DAMFI_DEPOSIT_FEE_PCT", "0.5", "Optional business fee applied to deposit rails."],
  ["NOAH_WEBHOOK_PUBLIC_KEY", "PEM", "Optional override of the partner webhook public key."],
  ["APP_URL", "https://…", "Absolute origin used for return URLs and share links."],
  ["COOKIE_SECURE", "true", "Must be true behind HTTPS."],
  ["DAMFI_INTERNAL_EMAILS", "dev@example.com", "Comma-separated developer allowlist for /docs and /design. Without it, those routes are development-only."],
];

function H({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mb-5 mt-16 scroll-mt-24 border-b border-line pb-3 text-[1.375rem] font-semibold tracking-[-0.02em]">
      {children}
    </h2>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="code mt-4" tabIndex={0} role="region" aria-label="Code sample">
      {children}
    </pre>
  );
}

export default async function DocsPage() {
  if (!(await canAccessInternalSurfaces())) notFound();

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--canvas)]/95">
        <div className="container-page flex h-[4.5rem] items-center justify-between gap-4">
          <Link href="/" aria-label={BRAND.product}><Logo size={26} /></Link>
          <div className="flex items-center gap-2">
            <span className="tag hidden sm:inline-flex">Internal · Engineering</span>
            <Button asChild size="sm"><Link href="/app">Open app</Link></Button>
          </div>
        </div>
      </header>

      <div className="container-page grid gap-12 py-12 lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-16">
        {/* toc */}
        <aside className="hidden lg:block">
          <div className="sticky top-24">
            <div className="eyebrow">On this page</div>
            <nav className="mt-3 space-y-0.5" aria-label="Documentation">
              {TOC.map(([id, label]) => (
                <a key={id} href={`#${id}`} className="block rounded-sm px-2 py-1.5 text-[0.8125rem] text-ink-muted transition hover:bg-surface-2 hover:text-ink">
                  {label}
                </a>
              ))}
            </nav>
            <div className="mt-8 border-t border-line pt-4">
              <div className="eyebrow">Partner reference</div>
              <a href="https://docs.noah.com" target="_blank" rel="noreferrer" className="link-underline mt-2 block text-[0.8125rem] text-ink-2">
                docs.noah.com ↗
              </a>
            </div>
          </div>
        </aside>

        <main className="min-w-0 max-w-[52rem]">
          <div className="eyebrow">Engineering</div>
          <h1 className="mt-3 type-h1">Architecture, routes and provider contracts</h1>
          <p className="mt-4 max-w-[42rem] text-[0.9375rem] leading-relaxed text-ink-muted">
            {BRAND.product} is a Next.js App Router application with a PostgreSQL ledger. The payments partner owns funds movement,
            verification and settlement; DamFi owns the customer relationship, the ledger view and the interface that reports state
            honestly. Provider documentation is the source of truth for every contract below.
          </p>
          <div className="mt-4 max-w-[42rem] border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-[0.75rem] leading-relaxed text-ink-muted">
            Internal engineering reference. Access is limited to allowlisted developer accounts
            (<span className="num text-[0.6875rem]">DAMFI_INTERNAL_EMAILS</span>) and the route is excluded from search indexes.
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <span className="tag">Next.js App Router</span>
            <span className="tag">React 19</span>
            <span className="tag">Tailwind v4</span>
            <span className="tag">Drizzle + PostgreSQL</span>
            <span className="tag">Radix primitives</span>
          </div>

          <H id="arch">Architecture</H>
          <div className="mt-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
            {[
              ["Client", "Server components for pages that need the session, client components for interaction. Talks only to /api/*."],
              ["API + ledger", "Route handlers enforce auth, same-origin writes, validation and capability gates. Balance changes use conditional debits."],
              ["Partner", "Signed requests out; signed, deduplicated webhooks in. No provider secret ever reaches the browser."],
            ].map(([t, d]) => (
              <div key={t} className="bg-surface p-5">
                <div className="text-[0.875rem] font-medium">{t}</div>
                <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-muted">
            The design system lives in <span className="num text-[0.75rem]">src/app/globals.css</span> (tokens) and{" "}
            <span className="num text-[0.75rem]">src/components</span> (primitives). Brand strings and colours are centralised in{" "}
            <span className="num text-[0.75rem]">src/lib/brand.ts</span>.
          </p>

          <H id="capabilities">Capabilities</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            Every money feature renders from a server-computed capability matrix (<span className="num text-[0.75rem]">src/lib/capabilities.ts</span>).
            When a capability is false the route refuses and the UI shows a plain unavailable state. No fallback creates or credits a balance.
          </p>
          <div className="mt-4 overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Scrollable table 1">
            <table className="w-full min-w-[34rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Capability</th><th className="p-3 font-medium">Enabled by</th><th className="p-3 font-medium">When absent</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ["Receiving accounts", "NOAH_API_KEY + verified customer", "503 provider_unavailable; no account is fabricated"],
                  ["Payouts", "NOAH_API_KEY + verified customer", "503 provider_unavailable; nothing debited"],
                  ["On-chain withdrawals", "NOAH_API_KEY + verified customer", "503 provider_unavailable; no fake hash"],
                  ["Verification", "NOAH_API_KEY", "503; the account stays unverified"],
                  ["Conversion", "Dealing provider", "501 conversion_unavailable; no execution path"],
                  ["Bill payments", "Bill provider", "501 bills_unavailable; no biller listed"],
                ].map(([a, b, c]) => (
                  <tr key={a}><td className="p-3 font-medium text-ink-2">{a}</td><td className="p-3 text-ink-muted">{b}</td><td className="p-3 text-ink-muted">{c}</td></tr>
                ))}
              </tbody>
            </table>
          </div>

          <H id="config">Configuration</H>
          <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Scrollable table 1">
            <table className="w-full min-w-[44rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Variable</th><th className="p-3 font-medium">Example</th><th className="p-3 font-medium">Purpose</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ENV.map(([k, v, d]) => (
                  <tr key={k}>
                    <td className="p-3 font-mono text-[0.75rem] text-brand">{k}</td>
                    <td className="p-3 font-mono text-[0.75rem] text-ink-2">{v}</td>
                    <td className="p-3 text-ink-muted">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <H id="env">Environments</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            The provider environment is resolved once, server-side, and validated when the Node server starts. It is never
            accepted from a request, a header or a client component, and there is no silent fallback in either direction.
            A key whose prefix does not match <span className="num text-[0.75rem]">NOAH_ENV</span> stops startup; an
            explicit base URL must be the documented host for that environment.
          </p>
          <div className="mt-4 overflow-x-auto border border-line" tabIndex={0} role="region" aria-label="Scrollable table 3">
            <table className="w-full min-w-[40rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Environment</th><th className="p-3 font-medium">Selection</th><th className="p-3 font-medium">Base URL</th><th className="p-3 font-medium">Webhook key</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ["Local development", "NOAH_ENV unset · no partner key", "Provider disabled", "—"],
                  ["Provider sandbox", "NOAH_ENV=sandbox + apikey_sandbox_…", "https://api.sandbox.noah.com/v1", "Noah sandbox key"],
                  ["Production", "NOAH_ENV=production + apikey_prod_… + signing key", "https://api.noah.com/v1", "Noah production key"],
                ].map(([a, b, c, d]) => (
                  <tr key={a}><td className="p-3 font-medium text-ink-2">{a}</td><td className="p-3 text-ink-muted">{b}</td><td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{c}</td><td className="p-3 text-ink-muted">{d}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <Code>{`npm run verify:env        # offline isolation checks, no credentials required
npm run verify:sandbox    # read-only sandbox calls; refuses production
npm run verify:webhooks   # local ES384 signature, dedup and ledger test`}</Code>
          <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-muted">
            Sandbox keys are created in <span className="num text-[0.75rem]">business.sandbox.noah.com</span>. Request
            signing is optional there if the key has no signing public key and mandatory in production. Webhook
            verification always uses the public key for the configured environment. See the repository document
            <span className="num text-[0.75rem]"> docs/provider-environment.md</span> for the full contract and the
            current verification status.
          </p>

          <H id="routes">Route map</H>
          <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Scrollable table 2">
            <table className="w-full min-w-[52rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Method</th><th className="p-3 font-medium">Route</th><th className="p-3 font-medium">Partner endpoint</th><th className="p-3 font-medium">Notes</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {ROUTES.map(([m, r, n, d]) => (
                  <tr key={r + m}>
                    <td className="whitespace-nowrap p-3 font-mono text-[0.6875rem] text-ink-muted">{m}</td>
                    <td className="p-3 font-mono text-[0.75rem] text-ink-2">{r}</td>
                    <td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{n}</td>
                    <td className="p-3 text-ink-muted">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <H id="flows">Money flows</H>
          <h3 className="text-[1rem] font-semibold">Receive — fiat into the ledger</h3>
          <Code>{`1. POST /api/kyc                     → partner hosted onboarding
   webhook Customer.Approved       → users.kyc_status = verified
2. POST /api/receive/accounts        → dedicated virtual account
   ← AccountNumber, BankCode, PaymentMethodID, VirtualAccountID
3. Sender pays the account
   webhook FiatDeposit.Pending     → transaction pending
   webhook FiatDeposit.Settled     → credit, idempotent on Data.ID`}</Code>

          <h3 className="mt-8 text-[1rem] font-semibold">Spend — ledger to local rails</h3>
          <Code>{`GET  /channels/sell/countries      → destinations
GET  /channels/sell?Country&FiatCurrency → channels, fee config, limits
GET  /channels/{ChannelID}/form     → JSON-Schema recipient form
POST /transactions/sell/prepare     → FormSessionID, fees, CryptoAuthorizedAmount
POST /transactions/sell             → Nonce = ExternalID = our transaction id
webhook Transaction.Settled|Failed → complete, or refund the debit`}</Code>

          <H id="webhooks">Webhooks</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            Register <span className="num text-[0.75rem]">https://YOUR_DOMAIN/api/webhooks/noah</span> for{" "}
            <span className="num text-[0.75rem]">Customer</span>, <span className="num text-[0.75rem]">FiatDeposit</span> and{" "}
            <span className="num text-[0.75rem]">Transaction</span>. The handler verifies the{" "}
            <span className="num text-[0.75rem]">Webhook-Signature</span> header (ECDSA/SHA-384, base64) against the environment public
            key, deduplicates by a deterministic event identity in <span className="num text-[0.75rem]">webhook_events</span>, then applies
            the change inside a database transaction.
          </p>
          <Code>{`# Verify the signature before trusting any field
const verifier = crypto.createVerify("SHA384");
verifier.update(rawBody);
verifier.verify(publicKeyPem, Buffer.from(signature, "base64"));`}</Code>

          <H id="ledger">Ledger rules</H>
          <ul className="space-y-2.5 text-[0.875rem] leading-relaxed text-ink-muted">
            {[
              "A balance exists only as a row in balances; no starting balance is seeded.",
              "Debits are conditional UPDATEs with a balance floor, so concurrent requests cannot overdraw.",
              "Every credit or debit is paired with an immutable transaction row, written in the same database transaction.",
              "A provider reference is unique per transaction, so a retried webhook cannot credit twice.",
              "Payout debits use the provider's authorisation amount and are settled or refunded by webhook.",
              "An outcome without authoritative confirmation stays pending. It is never optimistically completed.",
            ].map((t) => (
              <li key={t} className="flex gap-3"><span className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-ink-faint" />{t}</li>
            ))}
          </ul>

          <H id="prod">Go-live checklist</H>
          <ol className="space-y-2.5 text-[0.875rem] leading-relaxed text-ink-muted">
            {[
              "Create a production API key and attach an ES384 public key; set NOAH_SIGNING_PRIVATE_KEY.",
              "Set NOAH_ENV=production, NOAH_API_KEY, NOAH_SETTLEMENT_ADDRESS, APP_URL and COOKIE_SECURE=true.",
              "Register the production webhook URL and subscribe to all three event types.",
              "Agree the compliance model with the partner (hosted onboarding is wired).",
              "Connect a bill-payment provider before exposing any biller.",
              "Connect a dealing provider before enabling conversion.",
              "Replace the in-process rate limiter with a shared store for multi-instance deployments.",
            ].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-line font-mono text-[0.625rem] text-ink-muted">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>

          <H id="mobile">Apps</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            The product is an installable PWA with a manifest, maskable icons, an offline shell and a standalone display. That gives an
            app-like install on Android and iOS without a second codebase. Store packaging is a wrapper concern, not a rewrite.
          </p>
          <Code>{`# Android: Bubblewrap / PWABuilder against the deployed manifest
npx @bubblewrap/cli init --manifest https://YOUR_DOMAIN/manifest.webmanifest

# iOS / Android via Capacitor (points at the hosted app)
npm i @capacitor/core @capacitor/cli
npx cap init DamFi com.damcospace.damfi --web-dir=public`}</Code>

          <H id="legal">Legal notes</H>
          <div className="space-y-3 text-[0.875rem] leading-relaxed text-ink-muted">
            <p>{BRAND.disclaimer}</p>
            <p>
              Nothing in this application constitutes an offer of banking services, a guarantee of availability, or a promise of a
              particular exchange rate. Provider coverage, limits and fees are set by the partner and can change.
            </p>
            <p>
              The interface must not be used to imply that a transaction has settled before an authoritative provider confirmation. That
              rule is enforced in code, not only in copy.
            </p>
            <p className="text-ink-2">Questions: <a href={`mailto:${BRAND.legalEmail}`} className="link-underline">{BRAND.legalEmail}</a></p>
          </div>
        </main>
      </div>
    </div>
  );
}