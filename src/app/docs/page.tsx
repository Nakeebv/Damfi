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
  ["legal", "Legal notes"],
] as const;

const ROUTES: [string, string, string, string][] = [
  ["POST", "/api/auth/signup · login · logout · logout-all", "—", "Session lifecycle. Rate-limited and same-origin enforced."],
  ["GET", "/api/wallet", "—", "Ledger balances, capability matrix, legacy account records, recent activity."],
  ["GET", "/api/circle/wallet", "—", "Owned Circle wallets, real deposit addresses, deposits and withdrawal requests."],
  ["POST", "/api/circle/deposit-address", "POST /v1/w3s/developer/wallets", "Creates or returns the customer's Circle address for one network."],
  ["POST", "/api/circle/withdrawals/quote", "—", "Exact DamFi fee, total and limits before review."],
  ["POST", "/api/circle/withdrawals", "—", "Reserves funds and queues a withdrawal request for review."],
  ["POST", "/api/circle/withdrawals/[id]/cancel", "—", "Customer cancellation before provider submission; releases the reservation."],
  ["GET", "/api/circle/transactions/[id]", "GET /v1/w3s/transactions/{id}", "Authoritative status for an owned withdrawal or deposit."],
  ["POST", "/api/admin/circle/withdrawals/[id]", "POST /v1/w3s/developer/transactions/transfer", "Approve, reject, submit or reconcile one request (admin only)."],
  ["POST", "/api/webhooks/circle", "transactions.inbound · transactions.outbound", "ECDSA-SHA256 signature, raw-body verification, event persistence, authoritative re-read."],
  ["GET/POST", "/api/admin/circle/*", "—", "Health, treasury, webhooks, reconciliation and Mint administration."],
  ["POST", "/api/cron/circle-reconcile", "—", "Scheduled reconciliation, Bearer CRON_SECRET."],
  ["POST", "/api/transfers/internal", "— (ledger)", "Instant internal transfer between DamFi customers. No provider call."],
  ["POST", "/api/swap · /api/bills", "—", "Returns 501/503: conversion and bills are not offered."],
  ["GET", "/api/health", "—", "Database liveness."],
];

const ENV: [string, string, string][] = [
  ["DATABASE_URL", "postgres://…", "PostgreSQL connection used by Drizzle."],
  ["CIRCLE_ENV", "sandbox | production", "Selects the Circle environment. Required when any Circle credential is set."],
  ["CIRCLE_API_KEY", "TEST_API_KEY:… / LIVE_API_KEY:…", "Circle Wallets key. The prefix must match CIRCLE_ENV."],
  ["CIRCLE_ENTITY_SECRET", "64 hex characters", "32-byte entity secret used to authorize developer-controlled wallet operations."],
  ["CIRCLE_WALLET_SET_ID", "uuid", "Optional wallet set. Created once and persisted if omitted."],
  ["CIRCLE_WALLETS_ENABLED", "true", "Explicit operator switch. Credentials alone do not enable money movement."],
  ["CIRCLE_WITHDRAWALS_ENABLED", "true / false", "Separate switch for withdrawals (defaults on when wallets are enabled)."],
  ["CIRCLE_MINT_API_KEY", "Circle Mint key", "Business Mint credential. No Wallets-style prefix is required."],
  ["CIRCLE_MINT_ENABLED", "true", "Enables read-only Mint balances and funding instructions."],
  ["CIRCLE_MINT_REDEMPTIONS_ENABLED", "true", "Enables business redemption (treasury), never customer withdrawals."],
  ["CRON_SECRET", "random string", "Bearer secret for the scheduled reconciliation route."],
  ["APP_URL", "https://…", "Absolute origin used for links and cookies."],
  ["COOKIE_SECURE", "true", "Must be true behind HTTPS."],
  ["DAMFI_INTERNAL_EMAILS", "dev@example.com", "Comma-separated allowlist for /docs and /design."],
  ["DAMFI_ADMIN_EMAILS", "ops@example.com", "Administration allowlist; falls back to the internal list."],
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
              <div className="eyebrow">Circle reference</div>
              <a href="https://developers.circle.com/wallets" target="_blank" rel="noreferrer" className="link-underline mt-2 block text-[0.8125rem] text-ink-2">
                Circle Wallets docs ↗
              </a>
              <a href="https://developers.circle.com/api-reference/verify-webhook-signatures" target="_blank" rel="noreferrer" className="link-underline mt-1 block text-[0.8125rem] text-ink-2">
                Webhook verification ↗
              </a>
            </div>
          </div>
        </aside>

        <main className="min-w-0 max-w-[54rem]">
          <div className="eyebrow">Engineering</div>
          <h1 className="mt-3 type-h1">Architecture, routes and Circle contracts</h1>
          <p className="mt-4 max-w-[44rem] text-[0.9375rem] leading-relaxed text-ink-muted">
            {BRAND.product} is a Next.js App Router application with a PostgreSQL double-entry ledger. Circle is the provider for
            crypto wallets and on-chain execution; DamFi owns the customer relationship, the ledger and the interface that reports
            state honestly.
          </p>
          <div className="mt-4 max-w-[44rem] border border-[var(--line)] bg-[var(--surface-2)] px-4 py-3 text-[0.75rem] leading-relaxed text-ink-muted">
            Internal engineering reference. Access is limited to allowlisted developer accounts
            (<span className="num text-[0.6875rem]">DAMFI_INTERNAL_EMAILS</span>) and the route is excluded from search indexes.
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <span className="tag">Next.js App Router</span>
            <span className="tag">React 19</span>
            <span className="tag">Tailwind v4</span>
            <span className="tag">Drizzle + PostgreSQL</span>
            <span className="tag">Circle Wallets</span>
          </div>

          <H id="arch">Architecture</H>
          <div className="mt-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-3">
            {[
              ["Client", "Server components for session-bound pages, client components for interaction. Talks only to /api/*."],
              ["API + ledger", "Route handlers enforce authentication, ownership, same-origin writes, validation, KYC and capability gates."],
              ["Circle", "Server-only REST client. Entity-secret ciphertext per request. Verified v2 webhooks re-read the provider transaction."],
            ].map(([t, d]) => (
              <div key={t} className="bg-surface p-5">
                <div className="text-[0.875rem] font-medium">{t}</div>
                <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-muted">{d}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-muted">
            Circle modules live in <span className="num text-[0.75rem]">src/lib/circle</span>. The design system lives in{" "}
            <span className="num text-[0.75rem]">src/app/globals.css</span> and <span className="num text-[0.75rem]">src/components</span>.
            Financial arithmetic uses <span className="num text-[0.75rem]">src/lib/decimal.ts</span> and never floating point.
          </p>

          <H id="capabilities">Capabilities</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            Every money feature renders from a server-computed matrix. When a capability is false the route refuses and the UI shows an
            honest unavailable state. No fallback creates or credits a balance.
          </p>
          <div className="mt-4 overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Capability table">
            <table className="w-full min-w-[38rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Capability</th><th className="p-3 font-medium">Enabled by</th><th className="p-3 font-medium">When absent</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ["USDC products", "CIRCLE_WALLETS_ENABLED + valid credentials", "503; no address, balance or transaction is fabricated"],
                  ["Withdrawals", "Wallets enabled + CIRCLE_WITHDRAWALS_ENABLED", "503; no reservation or provider call"],
                  ["Circle Mint", "CIRCLE_MINT_ENABLED + verified account", "Unavailable state; no business balance shown"],
                  ["CPN payouts", "Approved CPN participation", "Unavailable; no generic NGN payout route exists"],
                  ["Conversion", "Customer conversion product", "501/Unavailable; Circle Mint FX is business-only"],
                  ["Bill payments", "Bill provider", "501; no biller listed"],
                ].map(([a, b, c]) => (
                  <tr key={a}><td className="p-3 font-medium text-ink-2">{a}</td><td className="p-3 text-ink-muted">{b}</td><td className="p-3 text-ink-muted">{c}</td></tr>
                ))}
              </tbody>
            </table>
          </div>

          <H id="config">Configuration</H>
          <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Configuration table">
            <table className="w-full min-w-[46rem] text-left text-[0.8125rem]">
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
            Circle Wallets uses one host for testnet and mainnet; the API key prefix selects the environment. Circle Mint uses separate
            hosts. DamFi never falls back between environments, and a key whose prefix does not match{" "}
            <span className="num text-[0.75rem]">CIRCLE_ENV</span> stops startup.
          </p>
          <div className="mt-4 overflow-x-auto border border-line" tabIndex={0} role="region" aria-label="Environments table">
            <table className="w-full min-w-[40rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Environment</th><th className="p-3 font-medium">Selection</th><th className="p-3 font-medium">Wallets host</th><th className="p-3 font-medium">Mint host</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[
                  ["Local development", "No Circle credentials", "Disabled", "Disabled"],
                  ["Circle testnet", "CIRCLE_ENV=sandbox + TEST_API_KEY:…", "https://api.circle.com", "https://api-sandbox.circle.com"],
                  ["Production", "CIRCLE_ENV=production + LIVE_API_KEY:…", "https://api.circle.com", "https://api.circle.com"],
                ].map(([a, b, c, d]) => (
                  <tr key={a}><td className="p-3 font-medium text-ink-2">{a}</td><td className="p-3 text-ink-muted">{b}</td><td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{c}</td><td className="p-3 font-mono text-[0.6875rem] text-ink-muted">{d}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <Code>{`npm run verify:env          # offline environment isolation checks
npm run verify:circle       # mocked Circle transport + ledger/webhook tests
npm run verify:ledger       # double-entry invariants and balance reconciliation`}</Code>

          <H id="routes">Route map</H>
          <div className="overflow-x-auto rounded-lg border border-line" tabIndex={0} role="region" aria-label="Route table">
            <table className="w-full min-w-[56rem] text-left text-[0.8125rem]">
              <thead className="border-b border-line text-ink-muted">
                <tr><th className="p-3 font-medium">Method</th><th className="p-3 font-medium">Route</th><th className="p-3 font-medium">Circle operation</th><th className="p-3 font-medium">Notes</th></tr>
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
          <h3 className="text-[1rem] font-semibold">Deposit — on-chain USDC into the ledger</h3>
          <Code>{`1. POST /api/circle/deposit-address { network }
   → ensure wallet set → POST /v1/w3s/developer/wallets
   ← Circle wallet id + address (persisted with DamFi ownership)
2. External sender transfers USDC on the same network
3. Circle v2 webhook transactions.inbound (CONFIRMED, then COMPLETE)
   → verify X-Circle-Signature over the raw body
   → store notificationId
   → GET /v1/w3s/transactions/{id}  (authoritative)
   → match wallet, token, destination, amount, terminal state
   → post balanced journal exactly once; credit available balance`}</Code>

          <h3 className="mt-8 text-[1rem] font-semibold">Withdrawal — reservation, review, execution</h3>
          <Code>{`POST /api/circle/withdrawals/quote     → exact DamFi fee, total, limits
POST /api/circle/withdrawals          → reserve available→reserved; status awaiting_approval
Admin approve                         → status approved
Admin execute                         → POST /v1/w3s/developer/transactions/transfer
                                      → store Circle transaction id; still reserved
Webhook transactions.outbound/COMPLETE → settle reserved → Circle clearing; fee → revenue
FAILED/DENIED/CANCELLED                → release reserved → available
Submission timeout                     → reservation kept; reconciliation reads provider`}</Code>

          <H id="webhooks">Webhooks</H>
          <p className="text-[0.875rem] leading-relaxed text-ink-muted">
            Register <span className="num text-[0.75rem]">https://YOUR_DOMAIN/api/webhooks/circle</span> with{" "}
            <span className="num text-[0.75rem]">transactions.inbound</span> and{" "}
            <span className="num text-[0.75rem]">transactions.outbound</span>. The handler verifies{" "}
            <span className="num text-[0.75rem]">X-Circle-Signature</span> (ECDSA-SHA256, base64) against the key identified by{" "}
            <span className="num text-[0.75rem]">X-Circle-Key-Id</span>, fetched from Circle and cached. Only then does it parse JSON,
            store <span className="num text-[0.75rem]">notificationId</span>, and process.
          </p>
          <Code>{`# Verify the signature over the raw bytes, before parsing
const verifier = crypto.createVerify("SHA256");
verifier.update(rawBody);
verifier.verify(publicKey, signature, "base64");`}</Code>
          <p className="mt-4 text-[0.875rem] leading-relaxed text-ink-muted">
            Delivery is at-least-once and unordered. Duplicate notification ids are no-ops; a later COMPLETE is applied even if a
            CONFIRMED notification never arrived. A processing failure returns non-2xx and leaves a stored failed event for an
            operator retry.
          </p>

          <H id="ledger">Ledger rules</H>
          <ul className="space-y-2.5 text-[0.875rem] leading-relaxed text-ink-muted">
            {[
              "A customer balance exists only in the DamFi ledger; Circle balances are provider evidence and are never copied into it.",
              "Debits are conditional UPDATEs with a balance floor, so concurrent requests cannot overdraw.",
              "Every journal is balanced per currency and checked by the database at commit.",
              "Provider references and journal idempotency keys are unique, so a retried webhook cannot credit twice.",
              "Withdrawals reserve the principal plus the DamFi fee before submission; failure releases the full reservation.",
              "An outcome without an authoritative terminal state stays pending. It is never optimistically completed.",
              "Amounts use exact decimal strings and integer-scaled arithmetic; no float is used for money.",
            ].map((t) => (
              <li key={t} className="flex gap-3"><span className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-ink-faint" />{t}</li>
            ))}
          </ul>

          <H id="prod">Go-live checklist</H>
          <ol className="space-y-2.5 text-[0.875rem] leading-relaxed text-ink-muted">
            {[
              "Obtain a Circle Wallets account, API key and registered entity secret; store the recovery file offline.",
              "Enable Gas Station policies (or fund native gas) before expecting USDC withdrawals to broadcast on EVM.",
              "Set CIRCLE_ENV, CIRCLE_API_KEY, CIRCLE_ENTITY_SECRET, CIRCLE_WALLETS_ENABLED and COOKIE_SECURE.",
              "Register the production webhook endpoint and verify a real signed delivery end to end.",
              "Create and fund treasury wallets for each withdrawal network, then reconcile provider coverage.",
              "Complete operational KYC; no hosted customer KYC provider is integrated.",
              "Configure Circle Mint only after account approval; keep customer fiat virtual accounts disabled.",
              "CPN fiat payouts remain unavailable until participation is approved and documented routes are enabled.",
            ].map((t, i) => (
              <li key={t} className="flex gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-line font-mono text-[0.625rem] text-ink-muted">{i + 1}</span>
                {t}
              </li>
            ))}
          </ol>

          <H id="legal">Legal notes</H>
          <div className="space-y-3 text-[0.875rem] leading-relaxed text-ink-muted">
            <p>{BRAND.disclaimer}</p>
            <p>
              Nothing in this application constitutes an offer of banking services, a guarantee of availability, or a promise of a
              particular exchange rate. Circle coverage, limits and fees can change.
            </p>
            <p>
              The interface must not imply that a transaction has settled before an authoritative provider confirmation. That rule is
              enforced in code, not only in copy.
            </p>
            <p className="text-ink-2">Questions: <a href={`mailto:${BRAND.legalEmail}`} className="link-underline">{BRAND.legalEmail}</a></p>
          </div>
        </main>
      </div>
    </div>
  );
}
