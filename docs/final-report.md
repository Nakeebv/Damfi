# DamFi — Demo Removal and Production Cleanup Report

> **Historical.** This report covers the earlier demo-removal milestone. The subsequent Forest Ledger redesign,
> provider-sandbox configuration and current verification results are in
> [redesign-and-sandbox-report.md](redesign-and-sandbox-report.md).

**Date:** 2026-12-04
**Scope:** whole repository — public marketing, authentication, customer app, navigation, metadata, assets, developer surfaces and repository documentation.
**Environment:** local production build (`next build` / `next start`), PostgreSQL 18, no payments-provider credentials.

---

## A. Delivered summary

The customer product no longer presents demo, sandbox, prototype or implementation-status content. The public homepage
is a concise product page; the signed-in application starts from the real ledger and real account state; provider-backed
operations remain unavailable and are never simulated.

- Demo presentation: **removed**.
- Demo financial data: **removed** from the local customer database and never seeded by code.
- Former demo image assets: **deleted**.
- Internal engineering surfaces: **retained and authorized** at `/docs` and `/design`.
- Real ledger, authentication, authorization, provider gates and signed webhooks: **preserved and verified**.
- Automated checks: typecheck, lint, production build and 75 Playwright tests **pass**.
- Runtime integrity checks: **19 pass**, including gated operations, unsigned webhook rejection, overdraft refusal and a real
  internal ledger transfer.
- Figma asset import: **BLOCKED** without authenticated export and a usage licence.

---

## B. Customer-facing content removed

| Surface | Removed | Replacement |
| --- | --- | --- |
| Homepage hero | Two demo device captures with fabricated balances, “DEMO” badge and environment banner | Original DamFi product composition with the real empty-balance state and no account data |
| Homepage capabilities | “Provider-gated”, “Available”, “Not connected” status tags; capability matrix; technical footnote | Four genuine product capabilities with no status labels |
| Homepage trust strip | “Provider-confirmed settlement”, “No simulated balances” | Removed; the page no longer explains integrations |
| Homepage footer | Developers, Design system, duplicated navigation | Create account, Sign in, Support, Legal, disclaimer |
| `/app` overview | “Nothing is preloaded”; ledger-internal footer | Plain empty state and a customer-facing balance statement |
| `/app/wallet` | “Execution provider not connected”, “Payments partner not connected”, “Requires a connected payments provider”, deployment wording | Product descriptions; “Not available on this account”; “Details” instead of a misleading “Open” |
| `/app/receive` | “Never generated locally”, retried-notification explanation | Account details issued in your name; deposits credited once when settled |
| `/app/send` | “Through the connected partner”, “partner confirms settlement”, webhook explanation, duplicated quote sentence | Destination and delivery copy without integration detail |
| `/app/activity` | “Provider references where a partner was involved” | “A reference wherever one is available” |
| `/app/settings` | Developer docs link and developer-doc affordance | Customer support only |
| App navigation | Developer docs in the user menu, utility bar and mobile sheet | Removed |
| `/login`, `/signup` | “No email provider is configured on this deployment”; “service and provider notes”; “at provider rates” | Support path for sign-in help; product capability copy |
| `/docs` (internal) | Demo mode, sandbox tooling, sandbox deposit route, stale routes | Accurate engineering reference, allowlisted access |
| `/design` (internal) | Sandbox environment note, `/pay/demo` QR, fabricated amount specimens, “not connected” state | Truthful-state guidance and zeroed/specimen values |
| README / env example | Demo mode, `DAMFI_SANDBOX_TOOLS`, sandbox-ledger tooling | Honest provider-unavailable description and internal-access configuration |

The following terms no longer appear in rendered customer pages: demo, sandbox, mock, simulated, placeholder, preview
mode, test environment, provider-gated, not connected, coming soon, integration pending, under development, provider
unavailable, infrastructure status. A Playwright guard enforces this across every customer route.

---

## C. Routes and components cleaned

**Public**

- `/` — `src/app/page.tsx`, new `src/components/marketing/product-visual.tsx`.
- `/login`, `/signup` — `src/app/**/page.tsx`, `src/components/auth-form.tsx`.
- `/pay/[tag]` — reviewed; contains only the recipient's real DamFi data and sign-in actions.

**Customer app**

- `/app` — `src/app/app/overview-client.tsx`.
- `/app/wallet` — `src/app/app/wallet/page.tsx`.
- `/app/receive` — `src/app/app/receive/receive-client.tsx`.
- `/app/send` — `src/app/app/send/send-client.tsx`.
- `/app/swap`, `/app/bills` — unavailable states retained, no provider explanation.
- `/app/activity` — `src/app/app/activity/page.tsx`.
- `/app/settings` — `src/app/app/settings/page.tsx`.
- App shell and navigation — `src/components/shell/app-shell.tsx`.
- Shared states — `src/components/states.tsx` unchanged in behaviour; unavailable state remains honest.

**Internal surfaces**

- `/docs` — `src/app/docs/page.tsx`, now noindex, authenticated and allowlisted; route map and configuration corrected.
- `/design` — `src/app/design/page.tsx`, now noindex, authenticated and allowlisted; presentation specimens cleaned.
- `src/lib/internal-access.ts` — authorization helper for both routes.

**Server boundaries**

- `src/lib/http.ts` — provider errors are logged server-side and replaced with a generic customer message; no provider
  status or payload reaches the browser.
- `src/app/api/webhooks/noah/route.ts` — signature verification is now unconditional; the former environment bypass was
  removed.
- `src/app/api/receive/accounts/route.ts` — a missing settlement address is logged internally and returns a generic 503
  instead of leaking an environment variable name.
- Payout channel/country/form routes — unavailable reasons are customer-safe and contain no integration description.
- `src/lib/noah.ts` — removed the unused sandbox deposit helper and demo-mode comment; genuine environment mapping kept.
- `src/lib/accounts.ts` — customer projection for virtual accounts, so internal demo flags, payment-method ids and
  provider virtual-account ids never reach the browser.

---

## D. Demo images and visual assets

Deleted from `public/brand/`:

- `preview-home.png`
- `preview-home-dark.png`
- `preview-wallet.png`
- `preview-wallet-dark.png`
- `preview-activity.png`
- `preview-desktop.png`

All six contained an environment banner, a “DEMO” badge, fabricated balances and/or fabricated transaction rows.

Deleted stale screenshot sets that documented the former presentation:

- `docs/screenshots/` (16 images)
- `docs/screenshots-v2/` (32 images)
- `docs/screenshots-v3/` (11 images)

Replacement visual: an original composition built from the shipped design system. It uses the real DamFi mark, glass
material, typography, product actions and the real empty-balance state. It contains no balances, names, account numbers,
transactions, receiving addresses, charts or provider status.

Figma artwork could not be imported. The supplied files expose metadata and thumbnails only; frame/asset export requires
an authenticated session and `license` is `null`. The import requirement is **BLOCKED**, not satisfied. See
[figma-assets.md](figma-assets.md).

Current product screenshots: [`docs/screenshots-clean/`](screenshots-clean/).

---

## E. Financial integrity and internal diagnostics

### Preserved

- Customer-scoped queries on every customer route and API handler.
- Ledger-derived balances; the only source of funds is the `balances` table.
- Conditional debits (`UPDATE ... WHERE amount >= ?`) that cannot overdraw under concurrency.
- Signed transaction rows written in the same database transaction as the balance movement.
- Provider reference uniqueness; webhook event deduplication.
- ECDSA/SHA-384 webhook verification, now without an environment bypass.
- scrypt passwords, hashed session tokens, httpOnly/SameSite cookies, same-origin checks and rate limits.
- Capability gates: receiving, payouts, KYC and crypto withdrawal require a configured provider; conversion and bills are
  always unavailable.
- Real provider contracts, request signing, settlement lifecycle and refund logic.
- `GET /api/health` database liveness.
- Server-side provider error logging for operations.
- Repository engineering documentation, including architecture, route map, webhook contract, ledger rules and go-live
  checklist.

### Separated

`/docs` and `/design` are no longer linked from any customer surface and are excluded from search indexes. In a deployed
environment they return 404 unless the signed-in email is listed in `DAMFI_INTERNAL_EMAILS`. Without that allowlist they
are development-only. Unauthenticated requests return 404 in the production build.

### Legacy data isolation

The `virtual_accounts.demo` column and the `meta.sandbox` transaction filter remain in the schema and queries. They are
defensive isolation for legacy rows: such rows are excluded from every customer response. `NOAH_ENV=sandbox` and the test
asset/network mapping remain because they are genuine deployment configuration for provider integration, not customer
content. Neither value is rendered in a customer interface.

### Not fabricated

No wallet, deposit address, balance, transaction, quotation, receipt or provider confirmation was created to replace the
removed content. The temporary balance used by `npm run verify:integrity` exists only for the duration of the check and is
deleted in `finally`; the customer database is left at zero balances and zero transactions.

---

## F. Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** (Next.js production build, 36 routes) |
| `npm run test:e2e` | **PASS** — 75/75 tests, desktop 1440 and mobile 390 |
| `npm run verify:integrity` | **PASS** — 19/19 runtime checks |

The Playwright suite covers brand/metadata/PWA, the customer-content guard, former asset 404s, internal-route protection,
all five breakpoints (no horizontal overflow) and axe WCAG 2.0/2.1/2.2 AA on 11 routes in both viewports.

Runtime integrity checks:

- signup succeeds and starts at a zero balance with no accounts and no activity;
- receiving accounts, KYC, payouts, on-chain withdrawal, conversion and bill payments are refused with 501/503 and no
  environment-variable leakage;
- an unsigned webhook is rejected with 401;
- an overdraft transfer is refused with 400;
- a real internal transfer debits the sender, credits the recipient, and writes two signed ledger rows;
- `/api/wallet` reports the ledger value;
- `/api/health` reports the database healthy.

Browser verification used an isolated test customer created through the public signup API. That account has no seeded
balance, account or activity data. Browser verification was performed against the production build at 1440px and 390px,
light and dark:

| Route | Desktop | Mobile | Demo/status content |
| --- | --- | --- | --- |
| `/` | PASS | PASS | None |
| `/login` | PASS | PASS | None |
| `/signup` | PASS | PASS | None |
| `/app` | PASS | PASS | None |
| `/app/wallet` | PASS | PASS | None |
| `/app/receive` | PASS | PASS | None |
| `/app/send` | PASS | PASS | None |
| `/app/swap` | PASS | PASS | None |
| `/app/bills` | PASS | PASS | None |
| `/app/activity` | PASS | PASS | None |
| `/app/settings` | PASS | PASS | None |
| `/pay/[tag]` | PASS | PASS | None |
| `/docs` (allowlisted) | PASS | — | Internal reference only |
| `/design` (allowlisted) | PASS | — | Internal reference only |

---

## G. Remaining genuine blockers

These are real product or access limitations. They are not hidden by the cleanup.

1. **Figma asset import — BLOCKED.** No authenticated export session and no licence for the supplied reference files. The
   hero uses an original DamFi composition instead.
2. **Live payments-provider verification — BLOCKED.** No `NOAH_API_KEY`/production credentials in this environment.
   Receiving accounts, payouts, KYC and on-chain withdrawals are implemented but cannot be exercised against a live
   provider here. They remain safely unavailable. A signed webhook happy path is likewise **UNVERIFIED**; unsigned
   requests are rejected and the deduplication code is unchanged, but no valid provider signature can be produced here.
3. **Conversion and bill payments — BLOCKED.** No dealing or bill-payment provider is integrated. Both routes return 501;
   no quote, biller, rate or receipt is fabricated.
4. **Password recovery / email verification — BLOCKED.** No email provider is configured. Sign-in help routes customers to
   support; the deployment limitation is no longer exposed in the UI.
5. **Multi-instance rate limiting — OPERATIONAL.** The current limiter is in-process; a shared store is required before
   horizontal scaling.
6. **Two-factor authentication — NOT IMPLEMENTED.** Not part of this cleanup; recorded as a product gap.
7. **Native store apps — BLOCKED / OUT OF SCOPE.** The installable PWA is shipped; native packaging is not present.

---

## H. Requirement classification

| # | Requirement | Result |
| --- | --- | --- |
| 1 | Remove all demo presentation | **PASS** |
| 2 | Remove prototype/implementation-status language from customer interfaces | **PASS** |
| 3 | Replace fake visuals with actual product presentation | **PASS** for removal and replacement; **BLOCKED** for Figma asset import |
| 4 | Preserve actual financial integrity | **PASS** — ledger/gates/webhook/integrity checks pass; live provider flows **UNVERIFIED** |
| 5 | Separate internal diagnostics from customer UX | **PASS** |
| 6 | Landing page is concise and product-led | **PASS** |
| 7 | Repository-wide audit including images | **PASS** |
| 8 | Browser verification, desktop and mobile, plus lint/typecheck/build/tests | **PASS** |
| 9 | Final report with screenshots and blockers | **PASS** |

**Overall:** the cleanup objective is complete. The product is not represented as production-ready: provider-backed
financial operations remain blocked without credentials, conversion and bills remain unavailable by design, and live
provider contracts are unverified.

---

## I. Screenshot index

All screenshots are from the production build after cleanup.

**Public**

- [Landing 1440](screenshots-clean/landing-1440.png)
- [Landing 390](screenshots-clean/landing-390.png)
- [Landing dark 1440](screenshots-clean/landing-dark-1440.png)
- [Login 1440](screenshots-clean/login-1440.png)
- [Signup 1440](screenshots-clean/signup-1440.png)
- [Payment link 1440](screenshots-clean/pay-1440.png)

**Customer app**

- [Overview 1440](screenshots-clean/overview-1440.png) · [Overview 390](screenshots-clean/overview-390.png) · [Overview dark 1440](screenshots-clean/overview-dark-1440.png)
- [Balances 1440](screenshots-clean/wallet-1440.png) · [Balances 390](screenshots-clean/wallet-390.png)
- [Receive 1440](screenshots-clean/receive-1440.png) · [Receive 390](screenshots-clean/receive-390.png)
- [Send 1440](screenshots-clean/send-1440.png) · [Send 390](screenshots-clean/send-390.png)
- [Convert 1440](screenshots-clean/swap-1440.png) · [Convert 390](screenshots-clean/swap-390.png)
- [Bills 1440](screenshots-clean/bills-1440.png) · [Bills 390](screenshots-clean/bills-390.png)
- [Activity 1440](screenshots-clean/activity-1440.png) · [Activity 390](screenshots-clean/activity-390.png)
- [Settings 1440](screenshots-clean/settings-1440.png) · [Settings 390](screenshots-clean/settings-390.png)

**Internal**

- [Engineering reference 1440](screenshots-clean/docs-1440.png)
- [Design system 1440](screenshots-clean/design-1440.png)
