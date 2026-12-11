# DamFi — Forest Ledger Redesign and Provider Sandbox Report

**Date:** 2026-12-04
**Scope:** complete customer-facing redesign, internal design system, provider environment configuration and sandbox
readiness. Built on the existing Next.js / PostgreSQL ledger; no backend was replaced and no financial service was
rewritten for visual reasons.
**Environment:** local production build (`next build` / `next start`), PostgreSQL 18, Playwright Chromium. A
sandbox-only Noah key was supplied after the first pass; live read-only calls were then verified (see §9A). No
production credentials exist. Screenshots were captured in the zero-provider configuration, so provider-backable
surfaces show their unavailable states; the visual system is unchanged when the sandbox key enables verification and
receiving CTAs.

---

## 1. Executive status

| Objective | Result |
| --- | --- |
| Premium visual identity from the exact supplied palette | **PASS** |
| White/warm-white customer experience with forest branding | **PASS** |
| Equally polished dark theme | **PASS** |
| Professionally art-directed landing page | **PASS** |
| Customer application redesigned consistently | **PASS** |
| No demo content or fabricated financial activity | **PASS** (existing guard suite, 0 records in the ledger) |
| Sandbox environment configurable and documented from real provider contracts | **PASS** — configuration and contract verified |
| Sandbox and production credential/endpoint isolation | **PASS** — 14/14 offline isolation checks |
| Live sandbox read API calls | **PASS** — actual sandbox requests on 2026-12-05 (auth, balances, countries, customers, virtual accounts, transactions, error contract) |
| Sandbox write flows (customer/KYC/deposit/payout/withdrawal) | **NOT EXECUTED** — would create persistent sandbox records |
| Ledger and security guarantees preserved | **PASS** — 19/19 runtime integrity checks; webhook crypto/ledger 14/14 |
| Real browser inspection of changed routes | **PASS** — 68 screenshots, light and dark, 1440/1280/768/390/360 |
| Figma asset import | **BLOCKED** — anonymous access is metadata-only and `license: null` |

No provider response, balance, account, transaction, rate or confirmation was manufactured at any point.

---

## 2. Design direction — "Forest Ledger"

The previous interface used a blue/teal gradient canvas, floating glass pill navigation and translucent preview cards.
It read as a generic SaaS/AI fintech template. The rebuild replaces that with an editorial, bank-grade system:

- **Warm paper canvas** (`#F6F5EF`) as the primary surface, with white cards and hairline rules.
- **Deep forest identity** (`#1E3A2E`, `#0F1F17`) for balance, profile and high-emphasis statements.
- **Bone** (`#C7CBB8`) as the primary action colour and selected neutral surface.
- **Prestige** (`#6B7F67`) only as restrained accent, indicator and secondary emphasis.
- **IBM Plex Serif** for statements and balances, **Manrope** for UI, **IBM Plex Mono** for references and metadata.
  Every financial figure uses tabular numerals.
- Solid surfaces, 1px hairlines, radius scale 2/4/6/10/12/16. No gradients, glassmorphism, glow, unrelated accents or
  decorative charts.
- The dark theme is hand-designed from the same palette: forest ground, distinct surface layers, light hairlines,
  bone type. It is not an inverted light page.

### Exact palette implemented in `src/app/globals.css`

```css
--bank-canvas: #0F1F17;          /* deep ground, inverse sections, dark canvas */
--bank-card-primary: #1E3A2E;    /* balance, profile, active navigation */
--bank-card-secondary: #3D4337;  /* secondary dark surface */
--bank-cta-bg: #C7CBB8;          /* primary CTA, selected neutral surface */
--bank-cta-text: #0F1F17;        /* type on bone / light canvas */
--bank-prestige-accent: #6B7F67; /* restrained accent and indicators */
--bank-text-main: #C7CBB8;       /* type on forest and deep canvas */
```

Derived light surfaces: `--canvas: #F6F5EF`, `--surface: #FFFFFF`, `--surface-2: #EFEFE7`,
`--ink: #0F1F17`, `--ink-muted: #5C6759`, `--line: rgba(15,31,23,.12)`. Derived dark surfaces:
`--surface: #152A20`, `--surface-2: #1A3226`, `--ink: #C7CBB8`, `--line: rgba(199,203,184,.16)`.

All customer pages consume tokens from this file. There are no per-page brand colours.

---

## 3. Routes redesigned

| Route | Result |
| --- | --- |
| `/` | New editorial hero, account-brief composition, four capabilities, ledger band, bone CTA, minimal footer |
| `/login`, `/signup` | Split editorial auth surface; forest statement panel, paper form panel; stateful validation |
| `/app` | Greeting, forest position, account status, gated next step, holdings, available to send, recent activity |
| `/app/wallet` | Portfolio hero, holdings table, receiving-account status, move-between-balances panel |
| `/app/receive` | Currency/mode tabs, honest unavailable state, account details, receiving rules, QR/tag artefact |
| `/app/send` | DamFi / bank-mobile / on-chain modes; compose → review → result; explicit unavailable states |
| `/app/swap` | Plain unavailable state; no quote or execution invented |
| `/app/bills` | Plain unavailable state; no biller listed |
| `/app/activity` | Search, status/type filters, day-grouped rows, transaction detail sheet |
| `/app/settings` | Forest profile card, verification, security, appearance, install, support |
| `/pay/[tag]` | Public payment-request surface in the same system |
| `/docs` | Internal engineering reference, now including an Environments section; solid header |
| `/design` | Living style guide rewritten for Forest Ledger; light and dark specimens; axe-clean |

---

## 4. Components and interactions

Created or substantially replaced:

- **Brand:** `logo.tsx` (mark, tile, wordmark, lockup) with tone-aware parent label and settlement square.
- **Primitives:** button (bone primary, outline, secondary, ghost, destructive, loading, icon sizes), input, badge,
  select, tabs, sheet, dialog, dropdown menu, field, tooltip, sonner toasts (all restyled to solid geometry).
- **Shell:** 15.5rem solid sidebar with Account / Move money groups, 4.5rem utility bar, breadcrumb, account menu,
  theme toggle, mobile bottom tab bar, More sheet, skip link.
- **Financial:** money/amount, status word (text + dot), asset mark (typographic, no invented logos), copy field,
  server-rendered QR, amount input, asset select, transaction list, transaction detail.
- **Feedback:** empty state, unavailable state, note, error state, skeleton loading.
- **Marketing:** `product-visual.tsx` — original account-brief composition using the real brand and empty-ledger state.
- **States covered:** default, hover, active, focus-visible, disabled, loading, empty, unavailable, error, pending,
  completed, failed, unknown.

Interaction behaviour is consistent: 44px touch targets, 2px visible focus ring, reduced-motion respected, theme
available in Settings, mobile More sheet and tab bar reach every primary section.

---

## 5. Landing page

The homepage is intentionally short and product-led:

1. Minimal sticky header with the lockup, Product / The ledger anchors, Sign in and a bone `Open account` action.
2. Editorial hero: **Your money. Your world.** / **Receive globally. Spend locally.**, two actions and a four-item
   Receive · Hold · Send · Spend index.
3. Original account-brief visual: real mark, forest/bone surfaces, tabular figures, empty-ledger language. It contains
   no customer name, balance, account number, transaction, address or provider status.
4. Four capabilities in a ledger row.
5. Forest ledger band — "No entries yet" is the real empty state, with an explicit statement on pending vs completed.
6. Bone registration CTA.
7. Minimal footer with support, legal and the licensing disclaimer.

Removed and not reintroduced: demo dashboards/devices, fake balances or transactions, provider-status labels, technical
implementation notes, FAQ walls, flag walls and trust strips.

Before/after:

| View | Before (previous direction) | After (Forest Ledger) |
| --- | --- | --- |
| 1440 light | [before](screenshots-clean/landing-1440.png) | [after](screenshots/landing-1440-light.png) |
| 1440 dark | [before](screenshots-clean/landing-dark-1440.png) | [after](screenshots/landing-1440-dark.png) |
| 390 light | [before](screenshots-clean/landing-390.png) | [after](screenshots/landing-390-light.png) |

---

## 6. Authenticated application

The application now prioritises account state over decoration:

- Available balance is the first and largest figure on the overview and wallet, in a forest surface.
- Account status (identity, USD/EUR receiving) is a compact statement table, not a card grid.
- Receive and Send are the two primary actions in the page header and inside the balance surface.
- Holdings show only real settled balances; a zero-balance account gets a prepared empty state with the supported
  assets listed as "No balance" — never invented amounts.
- Recent activity shows the authoritative status; empty activity is an intentional state with a clear next step.
- Unavailable capabilities render a bone `Not available` surface with a support route; no fake feature is exposed.
- Account menu, security, appearance and install live in Settings; the same navigation is available on mobile via the
  tab bar and More sheet.

A new account with no transactions was used for every screenshot and test. The test database contains zero balances and
zero transactions before and after verification.

---

## 7. Responsive and accessibility verification

| Width | Reference | Result |
| --- | --- | --- |
| 1440 | Desktop | No horizontal overflow; full capture inspected |
| 1280 | Desktop | No horizontal overflow; capture inspected |
| 768 | Tablet | Mobile composition scales cleanly; no overflow |
| 390 | Mobile (reference) | Deliberate mobile layout: compact header, tab bar, stacked cards |
| 360 | Small mobile | No overflow; controls remain reachable |

- Axe WCAG 2.0/2.1/2.2 AA: **0 violations** on 11 customer/internal routes in light, 8 key routes in dark, and
  signed-out `/login` + `/signup` in both projects.
- Navigation tests: sidebar, account menu, theme toggle, mobile More sheet and tab bar.
- Signed-out authentication pages are now included in responsive and a11y tests (previously redirected to `/app`).
- One contrast defect was found and fixed during this work: the "Damcospace" lockup label and settlement square on the
  forest auth panel. Another was fixed in the previous cut-off state: the design-system palette card used bone text on a
  white surface.

---

## 8. Provider environment and sandbox configuration

Detailed reference: [provider-environment.md](provider-environment.md). Internal developer view: `/docs`.

### Environment model (implemented in `src/lib/env.ts`, validated at startup)

- `NOAH_ENV` is server-controlled and may be `sandbox` or `production` only; required in production.
- API key prefix must match `NOAH_ENV` (`apikey_sandbox_…` / `apikey_prod_…`).
- Production requires `NOAH_SIGNING_PRIVATE_KEY`; sandbox signing is optional when the key has no public key.
- `NOAH_BASE_URL` is optional but must be HTTPS, `/v1`, credential-free and the documented host for that environment.
- No client-supplied environment/base URL exists; no fallback between environments; invalid config fails closed.
- Webhook verification uses the configured environment's public key (or documented `NOAH_WEBHOOK_PUBLIC_KEY` override).

### Variables (names only; no values are recorded in this report)

Retained/added: `DATABASE_URL`, `APP_URL`, `NEXT_PUBLIC_APP_URL`, `COOKIE_SECURE`,
`NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_LEGAL_EMAIL`, `DAMFI_INTERNAL_EMAILS`, `NOAH_ENV`,
`NOAH_API_KEY`, `NOAH_SIGNING_PRIVATE_KEY`, `NOAH_WEBHOOK_PUBLIC_KEY`, `NOAH_BASE_URL`,
`NOAH_SETTLEMENT_ADDRESS`, `NOAH_DEPOSIT_NETWORK`, `DAMFI_DEPOSIT_FEE_PCT`.

`.env.example` and `.env.local.example` were revised; `.env`, `.env.*` and auth state are gitignored. No secret is in a
`NEXT_PUBLIC_*` variable, client component, log path or error response.

### Provider contract checked against official docs

- Sandbox `https://api.sandbox.noah.com/v1`, production `https://api.noah.com/v1`.
- `X-Api-Key` + `Api-Signature` JWT (`aud=https://api.noah.com`, `iat`, `exp` ≤15 min, `method`, `path`,
  optional `queryParams`, hex SHA-256 `bodyHash`; ES384/ES256).
- Webhooks: ECDSA/SHA-384 over the raw body, base64 `Webhook-Signature`; published sandbox and production public keys
  are embedded in the webhook route.
- Sandbox currency/network names (`_TEST`, `BaseTestSepolia`, `SolanaDevnet`, …) are mapped centrally.
- Endpoints used by the app exist in the current API reference (balances, customers, onboarding, bank-deposit workflow,
  channels, form, sell prepare/sell, withdraw).
- Withdrawal request now uses `GrossAmount: true` so the provider's debit equals the ledger debit; the network fee is
  deducted by the provider from that amount and the UI says so. This was an unverified contract mismatch in the cut-off
  state and is corrected here.

---

## 9. Test results (actually executed)

| Command | Result |
| --- | --- |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** — Next.js 16.4.6 production build |
| `npm run check:preview` | **PASS** — compiled CSS and all four font files served by the production preview |
| `npm run test:e2e` | **PASS** — 115/115 Playwright tests (desktop + mobile) |
| `npm run verify:integrity` | **PASS** — 19/19 runtime checks |
| `npm run verify:env` | **PASS** — 14/14 environment isolation checks |
| `npm run verify:webhooks` | **PASS** — 14/14 local ES384 webhook + ledger checks |
| `npm run verify:sandbox` | **PASS (read-only)** — actual sandbox requests: auth/balances 200, countries 200, customers 200, virtual accounts 200, transactions 200, unknown customer 404 with the documented error envelope |

E2E coverage: brand/metadata/PWA, no demo/implementation copy, no fabricated former figures, internal-route protection,
responsive overflow (including signed-out auth), navigation interactions, axe WCAG AA light/dark/signed-out.

Webhook local test (not a provider sandbox event): starts the production build with a generated ES384 key pair through
`NOAH_WEBHOOK_PUBLIC_KEY`, signs raw bodies as documented, then verifies unsigned/tampered rejection, a settled
`FiatDeposit` credit, replay deduplication, contradiction safety, a signed `Customer` verification update and exactly
one ledger row.

Integrity test: zero starting balance, provider operations refused with no environment leakage, unsigned webhook
rejected, overdraft refused, atomic internal transfer debits/credits and writes two signed ledger rows, health and
wallet values correct. Test fixtures are removed in `finally`. This check is meaningful in the **zero-provider**
configuration; with a live key it must not be run, because several checks intentionally exercise provider capability
paths.

### 9A. Live sandbox verification (after the first pass)

A sandbox key (unsigned, `apikey_sandbox_…`) was supplied locally and never committed. `npm run verify:sandbox`
then made real requests to `https://api.sandbox.noah.com/v1`:

| Probe | Response |
| --- | --- |
| Authentication + `GET /balances?PageSize=1` | 200 · 0 items |
| `GET /channels/sell/countries` | 200 · 250 entries |
| `GET /customers?PageSize=1` | 200 · 0 items |
| `GET /virtual-accounts?PageSize=1` | 200 · 1 item |
| `GET /transactions?PageSize=1` | 200 · 0 items |
| `GET /customers/{unknown}` | 404 · `ResourceNotFound` · `not found` |

Additional read-only probes returned a `BankLocal` NGN channel, channel-by-id details and a channel form schema. The
app was started with the key and `/api/wallet` reported `receiving/payouts/cryptoWithdrawals/kyc = true`; the test
customer remained at zero. No customer, deposit, payout, withdrawal, KYC session or quote was created.

---

## 10. Browser evidence

68 captures in [`docs/screenshots/`](screenshots/): 1440 and 390 for every route in light and dark, plus 1280, 768 and
360 checks for landing, overview, wallet and send.

Key captures:

- Landing: [1440 light](screenshots/landing-1440-light.png) · [1440 dark](screenshots/landing-1440-dark.png) ·
  [390 light](screenshots/landing-390-light.png) · [390 dark](screenshots/landing-390-dark.png) ·
  [768](screenshots/landing-768-light.png) · [360](screenshots/landing-360-light.png)
- Authentication: [login 1440](screenshots/login-1440-light.png) · [signup 390](screenshots/signup-390-light.png)
- Overview: [1440 light](screenshots/app-1440-light.png) · [1440 dark](screenshots/app-1440-dark.png) ·
  [390 light](screenshots/app-390-light.png) · [390 dark](screenshots/app-390-dark.png)
- Wallet: [1440 light](screenshots/app-wallet-1440-light.png) · [390 dark](screenshots/app-wallet-390-dark.png)
- Receive: [1440 light](screenshots/app-receive-1440-light.png) · [1440 dark](screenshots/app-receive-1440-dark.png)
- Send: [1440 light](screenshots/app-send-1440-light.png) · [390 dark](screenshots/app-send-390-dark.png)
- Activity: [1440 light](screenshots/app-activity-1440-light.png) · [390 dark](screenshots/app-activity-390-dark.png)
- Settings: [1440 light](screenshots/app-settings-1440-light.png) · [390 dark](screenshots/app-settings-390-dark.png)
- Convert/Bills: [convert](screenshots/app-swap-1440-light.png) · [bills](screenshots/app-bills-1440-light.png)
- Internal: [design](screenshots/design-1440-light.png) · [docs](screenshots/docs-1440-light.png)
- Payment link: [1440](screenshots/pay-adanwosu2836-1440-light.png)

Every capture was taken at a fixed viewport with reduced motion, against the production build, using the zero-balance
test customer. Screenshots were inspected visually; two defects found by inspection (dark-mode contact link contrast and
the dark ledger band surface) were fixed and re-captured.

---

## 11. Figma assets

**BLOCKED — no asset imported.** Anonymous requests to all three supplied files return HTTP 200 metadata with
`license: null` and `link_access: "view"`; frame trees, image fills and export endpoints require an authenticated
session (canvas/embed returns 403). Nothing from the reference products is used or copied. The hero is an original
DamFi composition. Full evidence: [figma-assets.md](figma-assets.md).

To complete the import: provide an authenticated Figma session/token with export permission, or exported SVG/PNG assets
with written usage rights.

---

## 12. Regressions

- **None found by the automated suite.** Typecheck, lint, build and all 115 Playwright tests pass.
- Intentional behaviour change: on-chain withdrawal requests now declare `GrossAmount: true` to align the provider debit
  with the ledger debit. The UI states that the provider deducts its network fee from the submitted amount. This cannot
  be exercised without sandbox credentials.
- No routes deleted, no security control removed, no new runtime dependency added, no fake data introduced.

---

## 13. Remaining blockers and gaps

1. **Live Noah sandbox writes — NOT EXECUTED.** A sandbox key was supplied after the first report and read-only
   authentication/balances/countries/customers/virtual-accounts/transactions/error-contract checks now **PASS** against
   the real sandbox. Creating customers, KYC sessions, virtual accounts, deposits, payouts or withdrawals would create
   persistent sandbox records, so those write flows remain the next deliberate step. A provider-signed webhook still
   needs a public webhook URL.
2. **Provider-triggered webhook — UNVERIFIED.** Verification code and keys match the documentation and the local
   cryptographic test passes, but no real Noah signature has been received here.
3. **Figma asset import — BLOCKED.** No authenticated export session and `license: null`.
4. **Conversion and bill payments — not implemented.** No dealing/bill provider; routes return 501 and the UI is honest.
5. **Email/password recovery and email verification — unavailable.** No email provider configured.
6. **Two-factor authentication — not implemented.**
7. **Multi-instance rate limiting — in-process only.** Replace with a shared store before horizontal scaling.
8. **Native store apps — out of scope.** The installable PWA is shipped; no iOS/Android project exists.

Read-only sandbox integration is now live-verified. Write flows and provider-signed webhooks remain unexecuted, so the
integration should be treated as **read-verified, write-unverified**, and production must not be enabled until those
flows are exercised.
