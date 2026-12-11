# DamFi — Your money. Your world.

A global financial application for receiving USD and EUR, holding digital assets, sending money across borders and
settling to local rails. **DamFi is a product of Damcospace.**

- **Stack:** Next.js (App Router) · React 19 · TypeScript · Tailwind CSS v4 · PostgreSQL + Drizzle
- **Payments partner:** [Noah Business API](https://docs.noah.com) — KYC, virtual bank accounts, payouts, withdrawals,
  signed webhooks. Sandbox and production are isolated by server-side configuration.
- **Apps:** Web + installable PWA (Android/iOS home screen), with store packaging documented internally.
- **Design system:** **"Forest Ledger"** — warm-paper canvas, deep forest identity, bone CTAs, IBM Plex Serif /
  Manrope / Plex Mono. Living guide at `/design` for allowlisted developers.

## Run

```bash
cp .env.example .env       # set DATABASE_URL; add Noah sandbox keys for provider work
npm install
npm run db:generate        # emit SQL from src/db/schema.ts
npm run db:migrate         # apply it
npm run dev
```

Open `http://localhost:3000`. If port 3000 is occupied by another local app, use `npm run dev -- -p 4310`.

### Provider availability is honest

Without a configured Noah key, provider-backed operations — receiving accounts, payouts, identity verification and
on-chain withdrawals — are **unavailable and shown as unavailable**. No balance, transaction, account number or exchange
rate is fabricated, and a new account starts at zero. Conversion and bill payments are not offered; their routes return
`501`.

Market prices are indicative reference data only. They never settle a balance.

### Sandbox and production

Provider environment selection is server-controlled and validated at startup. Sandbox credentials cannot be sent to
production hosts (or the reverse), and there is no silent fallback. See
[provider environments and sandbox testing](docs/provider-environment.md) for the verified provider contract,
variables, setup steps and current test status.

The short version:

```bash
npm run verify:env        # offline isolation checks, no credentials required
npm run verify:sandbox    # read-only sandbox calls; refuses production
npm run verify:webhooks   # local ES384 webhook signature, dedup and ledger test
npm run verify:ledger      # double-entry invariants, balance reconciliation and rejection test
npm run verify:security    # HTTP auth, CSRF, webhook, header, cache and rate-limit boundaries
npm run verify:lifecycle   # rolled-back reserve/settle/release ledger lifecycle test
npm run verify:precision   # ledger decimal-scale and 18-decimal asset precision check
npm run verify:workflow    # expired quote rejection and workflow list secret-leak check
npm run verify:send        # internal Send separation, no-quote/no-Noah checks and no-write regression
npm run sandbox:fund       # dry run; --confirm posts the authorized USD 8,750.35 test funding (sandbox only)
```

The ledger uses append-only journals; the database rejects an unbalanced journal at commit. The admin ledger view is at
/admin/ledger (admin allowlist only).

The sandbox funding command refuses production, requires an explicit flag plus --confirm, and is idempotent. It writes
an auditable INTERNAL_SANDBOX_TEST_FUNDING ledger entry, never a Noah deposit.

With a sandbox key configured, `verify:sandbox` performs real read-only requests (auth, balances, countries,
customers, virtual accounts, transactions, error contract). **Do not run `verify:integrity` while a live provider key
is configured**: it expects provider-backed operations to be unavailable, and some of its checks would hit provider
capability paths. Unset `NOAH_API_KEY` first. Screenshots in `docs/screenshots/` were captured in the zero-provider
configuration; with a sandbox key, verification and receiving CTAs become available but no balance is invented.

### Internal engineering surfaces

`/docs` (architecture, routes, environments, webhook contract, ledger rules, go-live checklist) and `/design`
(living style guide) are internal surfaces, not customer navigation. In a deployed environment they require a signed-in
account listed in `DAMFI_INTERNAL_EMAILS`; without that allowlist they are available only in development. Both are
excluded from search indexes.

## Verify

```bash
npm run typecheck
npm run lint
npm run build
npm run preview            # http://127.0.0.1:4311
npm run check:preview      # CSS + fonts are served (guards stale build)
npm run test:e2e           # Playwright: brand, content, PWA, responsive, a11y (light + dark), navigation
npm run verify:integrity   # runtime ledger and capability checks
```

The E2E suite starts its own production server on port 4312, creates a test customer through the public API, and does
not require seeded financial data. Screenshots are captured with:

```bash
DAMFI_INTERNAL_EMAILS=ada@damfi.test npm run start -- -p 4312
npm run capture:screenshots   # docs/screenshots: 1440 / 1280 / 768 / 390 / 360, light and dark
```

## Documentation

Current reference:

- [Design system — Forest Ledger](docs/design-system.md)
- [Frontend architecture](docs/frontend-architecture.md)
- [Provider environments and sandbox testing](docs/provider-environment.md)
- [Release readiness report](docs/release-readiness-report.md)
- [Banking implementation and reliability report](docs/banking-implementation-report.md)
- [Banking API inventory](docs/banking-api-inventory.md)
- [Noah documentation coverage](docs/noah-documentation-coverage.md)
- [Noah OpenAPI inventory](docs/noah-openapi-inventory.md)
- [Noah implementation gap analysis](docs/noah-implementation-gap-analysis.md)
- [Noah capability matrix](docs/noah-capability-matrix.md)
- [Send flow correction](docs/send-flow-correction.md)
- [Pre-funding readiness report](docs/prefunding-readiness-report.md)
- [Crypto portfolio report](docs/crypto-portfolio-report.md)
- [Conversion workflow report](docs/conversion-workflow-report.md)
- [Architecture and scalability](docs/architecture-and-scalability.md)
- [Security review](docs/security-review.md)
- [Banking test evidence](docs/banking-test-evidence.md)
- [Double-entry accounting and migration repair](docs/double-entry-migration-report.md)
- [Noah sandbox support package](docs/noah-support-package.md)
- [Noah conversion, rails, pricing and administration report](docs/fintech-build-report.md)
- [Noah integration milestone report](docs/noah-integration-report.md)
- [Sandbox end-to-end execution report](docs/sandbox-e2e-report.md)
- [Redesign and sandbox report](docs/redesign-and-sandbox-report.md)
- [Figma asset access](docs/figma-assets.md)

Historical engineering notes (kept for provenance):

- [Demo removal and production cleanup report](docs/final-report.md)
- [Original visual directions](docs/visual-directions.md)
- [Dependency report](docs/dependency-compatibility.md)
- [Installation report](docs/installation-report.md)
- [UI reference audit](docs/ui-reference-audit.md)
- [Rebrand report](docs/rebrand.md)
- [Root cause: unstyled preview](docs/root-cause-styling.md)
- [Figma research](docs/figma-research.md)
- [Native platforms](docs/native-platforms.md)
- [Motion and 3D](docs/motion-and-3d.md)

## Key files

| Path | Purpose |
| --- | --- |
| `src/lib/brand.ts` | Product name, tagline, attribution, contact addresses |
| `src/app/globals.css` | Design tokens, typography, surfaces, motion |
| `src/components/brand/` | Mark, tile, wordmark and lockup components |
| `src/components/marketing/product-visual.tsx` | Original hero composition (no account data) |
| `src/lib/capabilities.ts` | The only place that decides whether a money feature is available |
| `src/lib/env.ts` | Server-side provider environment contract and startup validation |
| `src/lib/internal-access.ts` | Authorization for `/docs` and `/design` |
| `src/lib/noah.ts` | Partner client, request signing, typed endpoints |
| `src/app/api/` | Route handlers (auth, wallet, transfers, payouts, webhooks) |
| `src/app/api/webhooks/noah/route.ts` | Signature-verified, deduplicated settlement webhooks |
| `src/db/schema.ts` | Ledger and account schema |
| `scripts/generate-brand-assets.mjs` | Regenerates SVG/PNG brand assets (`npm run brand:assets`) |
| `scripts/verify-env.mjs` | Environment isolation checks |
| `scripts/verify-webhooks.mjs` | Local webhook cryptography and ledger test |
| `scripts/capture-screenshots.mjs` | Canonical screenshot set |

## Brand assets

`public/brand/` contains the mark (light/inverse/mono), app tile, lockups, favicon, PWA icons (192/512/maskable), Apple
touch icon and Open Graph image. They are generated from one geometry source; edit `scripts/generate-brand-assets.mjs`
and run `npm run brand:assets`.

> DamFi is a financial technology product, not a bank. Receiving accounts, payouts and identity verification are
> provided by licensed partners. Availability depends on your country and completed verification.
