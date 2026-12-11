# DamFi — Your money. Your world.

A global financial application for holding digital dollars, sending money across borders and settling to local rails.
**DamFi is a product of Damcospace.**

- **Stack:** Next.js (App Router) · React 19 · TypeScript · Tailwind CSS v4 · PostgreSQL + Drizzle
- **Crypto infrastructure:** [Circle Wallets](https://developers.circle.com/wallets) — developer-controlled wallets,
  per-customer deposit addresses, on-chain USDC transactions, signed v2 webhooks. Circle Mint is integrated for
  business-level funding only; CPN and CCTP are documented but not enabled.
- **Ledger:** DamFi double-entry ledger (PostgreSQL). Circle is the provider source of truth for on-chain execution;
  DamFi is the source of truth for customer balances.
- **Apps:** Web + installable PWA (Android/iOS home screen).
- **Design system:** **"Forest Ledger"** — warm-paper canvas, deep forest identity, bone CTAs, IBM Plex Serif /
  Manrope / Plex Mono. Living guide at `/design` for allowlisted developers.

## Run

```bash
cp .env.example .env       # set DATABASE_URL; add Circle testnet credentials for provider work
npm install
npm run db:migrate         # apply the additive Circle migration
npm run dev
```

Open `http://localhost:3000`. If port 3000 is occupied, use `npm run dev -- -p 4310`.

### Provider availability is honest

Without valid Circle credentials **and** `CIRCLE_WALLETS_ENABLED=true`, crypto operations are unavailable and shown as
unavailable. No balance, address, transaction, account number or exchange rate is fabricated, and a new account starts at
zero.

- **USDC receive** returns a real Circle address per network.
- **USDC withdraw** reserves the balance, requires admin review, then submits a Circle transaction.
- **USD/EUR bank receiving, bank payouts, hosted KYC, conversion and bills** are unavailable. Circle Wallets does not
  provide customer bank accounts; Circle Mint is a business treasury product; CPN access is not enabled.
- **Internal DamFi transfers** are unchanged and never call Circle.
- Market prices are indicative display data and never settle a balance.

### Circle environments

Circle environment selection is server-controlled and validated at startup. Testnet keys (`TEST_API_KEY:`) and mainnet keys
(`LIVE_API_KEY:`) cannot be mixed, and there is no silent fallback. See
[authentication and configuration](docs/circle/authentication-and-configuration.md) and the
[capability matrix](docs/circle/official-product-capability-matrix.md).

```bash
npm run verify:env        # offline credential/environment isolation checks
npm run test:unit         # decimal, catalogue, client, entity secret, webhook tests
TEST_DATABASE_URL=postgresql://…/damfi_circle_test npm run test:integration
npm run verify:ledger     # double-entry invariants and balance reconciliation
npm run verify:security   # HTTP auth, CSRF, webhook, header, cache and rate-limit boundaries
npm run verify:send       # internal Send separation and no provider call
npm run verify:readiness  # local Circle configuration/capability/precision checks (no network)
DAMFI_INTEGRITY_TEST=1 npm run verify:integrity  # disposable database; never the shared DB
```

The ledger uses append-only journals; the database rejects an unbalanced journal at commit. The admin ledger view is at
`/admin/ledger` (admin allowlist only).

### What has and has not been verified

- **Verified:** exact decimal arithmetic, Circle request shape, entity-secret encryption, ECDSA-SHA256 webhook
  verification, deposit/withdrawal ledger accounting (isolated PostgreSQL + mocked Circle transport), migration
  preservation of historical rows, typecheck, lint and production build.
- **Not verified:** any live Circle call. There are no Circle credentials or account approvals in this checkout. Wallet
  creation, address generation, transaction submission, webhook delivery, Gas Station, Mint and CPN are untested against
  Circle. Readiness is local only; no external probe is permitted in the pre-API phase. Do not claim production readiness.

### Internal engineering surfaces

`/docs` (architecture, routes, Circle contracts, ledger rules, go-live checklist) and `/design` (living style guide) are
internal. In a deployed environment they require a signed-in account listed in `DAMFI_INTERNAL_EMAILS`; without that
allowlist they are development-only. Both are excluded from search indexes.

## Verify

```bash
npm run typecheck
npm run lint
npm run build
npm run test:unit
npm run preview            # http://127.0.0.1:4311
npm run check:preview      # CSS + fonts are served (guards stale build)
npm run test:e2e           # Playwright: brand, content, PWA, responsive, a11y, navigation
```

The E2E suite starts its own production server and creates a test customer through the public API. It does not require
seeded financial data or provider credentials.

## Documentation

Current reference:

- [Circle documentation index](docs/circle/README.md)
- [Pre-API readiness report](docs/circle/pre-api-readiness-report.md)
- [Configuration reference](docs/circle/configuration-reference.md)
- [Credential inventory](docs/circle/credential-inventory.md)
- [Configuration reconciliation](docs/circle/configuration-reconciliation.md)
- [Sandbox credential verification status](docs/circle/sandbox-credential-verification.md)
- [Official Circle product research](docs/circle/official-product-research.md)
- [Circle capability and eligibility matrix](docs/circle/official-product-capability-matrix.md)
- [Circle architecture](docs/circle/architecture.md)
- [Deposit lifecycle](docs/circle/deposit-lifecycle.md)
- [Withdrawal lifecycle](docs/circle/withdrawal-lifecycle.md)
- [Webhook processing](docs/circle/webhook-setup.md)
- [Ledger integration](docs/circle/ledger-integration.md)
- [Database changes](docs/circle/database-changes.md)
- [API routes](docs/circle/api-routes.md)
- [Admin operations](docs/circle/admin-operations.md)
- [Testing](docs/circle/testing.md)
- [Security](docs/circle/security.md)
- [Production activation](docs/circle/production-setup.md)
- [Rollback and recovery](docs/circle/rollback-and-recovery.md)
- [Legacy provider removal](docs/circle/legacy-provider-removal.md)
- [Design system — Forest Ledger](docs/design-system.md)
- [Frontend architecture](docs/frontend-architecture.md)
- [Architecture and scalability](docs/architecture-and-scalability.md)
- [Security review](docs/security-review.md)
- [Dependency report](docs/dependency-compatibility.md)
- [Rebrand report](docs/rebrand.md)
- [Native platforms](docs/native-platforms.md)

## Key files

| Path | Purpose |
| --- | --- |
| `src/lib/brand.ts` | Product name, tagline, attribution, contact addresses |
| `src/app/globals.css` | Design tokens, typography, surfaces, motion |
| `src/lib/capabilities.ts` | The only place that decides whether a money feature is available |
| `src/lib/circle/config.ts` | Circle environment, credentials and operator switches |
| `src/lib/circle/client.ts` | Circle REST transport and error contract |
| `src/lib/circle/wallets.ts` | Wallet set, customer/treasury wallets, balances |
| `src/lib/circle/deposits.ts` | Authoritative inbound deposit processing |
| `src/lib/circle/withdrawals.ts` | Reservation, approval, submission and settlement |
| `src/lib/circle/webhooks.ts` | Signature verification and v2 envelope parsing |
| `src/lib/circle/ledger.ts` | Balanced journals for Circle activity |
| `src/lib/decimal.ts` | Exact financial arithmetic |
| `src/db/schema.ts` | Ledger, account and Circle evidence schema |
| `src/app/api/circle/` | Customer Circle routes |
| `src/app/api/webhooks/circle/` | Verified Circle webhook receiver |
| `src/app/admin/circle/` | Circle operations, withdrawals, webhooks, reconciliation, Mint |
| `scripts/verify-env.mjs` | Environment isolation checks |
| `scripts/generate-brand-assets.mjs` | Regenerates SVG/PNG brand assets (`npm run brand:assets`) |

## Brand assets

`public/brand/` contains the mark (light/inverse/mono), app tile, lockups, favicon, PWA icons (192/512/maskable), Apple
touch icon and Open Graph image. They are generated from one geometry source; edit `scripts/generate-brand-assets.mjs`
and run `npm run brand:assets`.

> DamFi is a financial technology product, not a bank. Circle provides the crypto wallet and on-chain execution
> infrastructure. Availability depends on your country, verification and the deployed provider configuration.
