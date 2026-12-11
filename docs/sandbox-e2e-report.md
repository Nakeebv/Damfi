# DamFi — Noah Sandbox End-to-End Execution Report

**Date:** 2026-12-05
**Environment:** Noah **sandbox only** (https://api.sandbox.noah.com/v1), local production build, PostgreSQL 18.
**Verdict:** **PARTIAL** — pre-flight and the KYC-session half of Phases 1–2 executed against the real provider;
financial workflows (accounts, deposits, payouts, withdrawals) and provider-signed webhooks are **BLOCKED** on the
external authorizations listed in section K.

No production credential or endpoint was used. No secret, hosted URL, identity document or provider payload is
recorded in this document.

---

## A. Executive verdict

**PARTIAL.**

- Real provider calls executed: sandbox verification-model switch, hosted onboarding session creation (twice), customer
  read. All returned documented HTTP responses.
- The designated DamFi test customer (`tester@damfi.test`) is mapped to the business-defined Noah CustomerID. Its local
  app status is a deliberate test override (`verified` locally); the provider customer does not exist and Noah KYC is
  still pending/unperformed.
- Hosted KYC is a Sumsub identity flow; an agent cannot complete identity verification. No provider KYC was bypassed
  and no financial resource was created. At the operator's explicit request, the local test account was later marked
  `verified` **in the app database only** to unblock app-side API testing; this is not provider verification and does
  not unlock Noah operations.
- Every financial phase (receiving account, deposit, payout, withdrawal, provider webhook) is downstream of verified KYC
  and therefore **BLOCKED**. Webhook registration is also dashboard-only.
- Ledger is untouched: 0 transactions, 0 balances before and after. No fabricated provider or ledger data.

---

## B. Pre-flight

| Check | Result |
| --- | --- |
| Git branch, working tree, recent commits | **BLOCKED** — this directory is not a git repository |
| Provider docs, code, routes, schema, migrations, ledger rules reviewed | **PASS** |
| NOAH_ENV | **PASS** — sandbox |
| Provider host | **PASS** — documented sandbox host; key prefix apikey_sandbox_; no base-URL override |
| Production credentials in execution | **PASS** — none present; production key prefix absent; verify:env 14/14 |
| Signing key | Absent — sandbox key is unsigned, permitted by Noah in sandbox |
| Database backup before writes | **PASS** — backups/damfi-before-sandbox-2026-12-05T10-33-53-628Z.dump (15,514 bytes) |
| Baseline DB | 2 initial test fixtures; 0 virtual accounts, 0 transactions, 0 balances, 0 webhook events |
| Designated test customer | **PASS** — synthetic test account tester@damfi.test (created for operator testing); no real-person identity supplied |
| Ownership mapping | DamFi customer 16512049-c9b7-43d9-85ff-bab184ae4f61 mapped to Noah CustomerID (same UUID); kyc_status=pending |
| Unique mapping constraint | **PASS** — partial unique index users_noah_customer_id_key; duplicate update rejected with SQLSTATE 23505 and rolled back |
| Public tunnel | Opened for the HTTPS ReturnURL test; **closed** at cleanup; no local listener remains |
| Backup recovery | pg_dump custom-format backup present; not needed during this run |

Safety decision: the sandbox business verification model was switched to Standard (required for USD hosted onboarding)
via the documented sandbox-only endpoint. This is a sandbox business setting, not a financial transaction, and is kept
for the pending KYC.

---

## C. KYC

| Step | Actual result |
| --- | --- |
| POST /sandbox/verification-model with VerificationModel=Standard | **PASS** — HTTP 204 (documented sandbox-only endpoint) |
| Provider customers before onboarding | HTTP 200 — 0 items |
| First POST /api/kyc with HTTP ReturnURL | **FAIL (fixed)** — Noah returned 400 URL must use HTTPS; surfaced as app 502; no customer or session record persisted |
| HTTPS tunnel + app APP_URL set to the tunnel origin | **PASS** |
| POST /api/kyc (new code) | **PASS** — HTTP 200, HostedURL issued, status=pending, expiresAt exactly +24h |
| Hosted URL host | checkout.sandbox.noah.com; bearer session token (JWT) in the session query parameter |
| Session persistence | **PASS** — SHA-256 fingerprint (64 hex chars, prefix 651d7aa31c665cf1) plus created/expiry timestamps stored in users; full URL never stored in the database or logs |
| Session URL handling | Returned once to the authenticated customer request; saved to a local mode-600, gitignored file for the operator (`.sandbox/kyc-session.json`); not printed in any report or log |
| Provider GET /customers/{CustomerID} after session creation | HTTP 404 ResourceNotFound — Noah materializes the customer when the hosted flow starts, not at session mint |
| GET /api/kyc after application restart | HTTP 200 {status:"pending", available:true} — state survives restart |
| Duplicate session handling | Re-request minted a new session; the DB audit row holds the newest fingerprint/lifetime; no second customer row created |
| KYC completion (Sumsub) | **BLOCKED** — hosted identity verification requires an authorized human or documented Sumsub sandbox procedure; not attempted and not bypassed |
| Provider Approved / Declined outcome | **UNVERIFIED** — cannot occur until hosted KYC is completed |
| Duplicate/expiry behaviour after approval | **UNVERIFIED** — needs a completed or declined provider customer |

Session history: two sessions were minted for the previous fixture (`ada@damfi.test`) while testing the return-URL
fix and session audit; that designation was cleared before any provider customer materialized (provider GET returned
404) and no URL was retained. The operator test account `tester@damfi.test` then held the single active designation and
one pending session.

**Operator-requested local test override (2026-12-05):** the pending session was cleared and
`tester@damfi.test.kyc_status` was set to `verified` **locally only**, so app-side API testing is not blocked. This is
not Noah KYC: no hosted Sumsub flow was completed, the provider customer still does not exist, and provider-backed
financial operations will still be refused by Noah. The state is reversible
(`update users set kyc_status='unverified' where email='tester@damfi.test'`); the provider mapping UUID is retained for
a later real KYC session. A local note was written to `.sandbox/test-account.md` (gitignored).

---

## D. Receiving account

**BLOCKED — actual provider response verified.**

After the operator configured a throwaway Base Sepolia settlement destination
(`0x000000000000000000000000000000000000dead`, testnet only), the app reached Noah instead of failing locally:

| Request | Result |
| --- | --- |
| `POST /api/receive/accounts {currency:"USD"}` | app 502; server log `[provider] 404 not found` |
| `POST /api/receive/accounts {currency:"EUR"}` | app 502; server log `[provider] 404 not found` |

No provider account or DB row was created. Root cause: Noah has no customer record for the test CustomerID because the
hosted KYC flow was never started/completed; the local app-side `verified` override does not create a Noah customer.
Once hosted KYC exists and the customer is approved, this call is the documented workflow to retry.

---

## E. Deposits

**BLOCKED.** Noah's documented sandbox mechanism is POST /sandbox/fiat-deposit/simulate against a provider
PaymentMethodID, and DamFi credits the ledger only from a verified FiatDeposit webhook. No customer account exists and no
webhook subscription is registered. No deposit was simulated.

---

## F. Payouts and withdrawals

**BLOCKED.** Both require a verified customer and a funded ledger. No balance exists and none was fabricated. The
GrossAmount: true withdrawal change remains **UNVERIFIED against a live provider response**; it could not be tested.

---

## G. Webhooks

**BLOCKED (provider delivery).** Noah exposes no webhook-subscription API in the current OpenAPI document or docs; the
subscription is created in the Noah Business Dashboard. No dashboard credential is available, so no genuine provider
signature could be received. Local ES384 verification, dedup and ledger tests still pass (npm run verify:webhooks), but
they are not provider evidence.

---

## H. Frontend

- The application boots with the sandbox key and reports provider capabilities enabled (receiving, payouts,
  cryptoWithdrawals, kyc true; conversion/bills false).
- The provider-aware KYC state is persisted and the settings surface links to verification; no KYC completion or
  financial screen could be exercised.
- Forest Ledger design system untouched; no demo labels, fake balances or sandbox banners introduced.
- Full browser financial E2E (receive details, deposit activity, payout, withdrawal) remains **BLOCKED**.

---

## I. Financial integrity

- Ledger tables after execution: **0 transactions, 0 balances**; all financial rows unchanged.
- No provider account, deposit, payout, withdrawal or quote was created.
- New guards added in this milestone:
  - KYC creation refuses to call the provider when APP_URL is not HTTPS (verified: HTTP 503, no provider call, no
    session created).
  - Provider customer mapping has a partial unique index; duplicate mapping rejected (SQLSTATE 23505, rolled back).
  - KYC session bearer URL is never persisted; only a SHA-256 fingerprint and 24-hour expiry are stored.
  - Verified customers cannot open another KYC session through the route (guard implemented; not exercised because no
    verification exists).
- npm run verify:integrity was deliberately **not run** with sandbox capabilities enabled (execution rule 14).
- DB backup taken before writes; no record was deleted or altered to make checks pass.

---

## J. Automated tests

| Command | Result |
| --- | --- |
| npm run typecheck | **PASS** |
| npm run lint | **PASS** |
| npm run build | **PASS** |
| npm run test:e2e | **PASS** — 115/115 with sandbox provider configured |
| npm run verify:env | **PASS** — 14/14 isolation checks |
| npm run verify:webhooks | **PASS** — local cryptography/ledger only |
| npm run verify:sandbox | **PASS (read-only)** — re-ran successfully during pre-flight |
| npm run verify:integrity | **NOT RUN** — assumptions invalid while provider capabilities are enabled |
| Migration 0001_dear_amazoness.sql | Applied to local DB via schema push (session audit columns + unique mapping index) |

Database migration note: the local database was originally created outside Drizzle's migration journal, so
drizzle-kit migrate reports no applied entries; drizzle-kit push applied the same statements. The migration file exists
for fresh databases.

---

## K. Remaining blockers and required authorizations

1. **Hosted KYC completion — BLOCKED (human/identity).**
   Need an authorized operator to complete the hosted Sumsub session for the designated sandbox test customer, or
   Noah's documented sandbox KYC test procedure/test identity. On confirmation I mint a fresh 24-hour session (new
   tunnel) and poll GET /api/kyc and provider customer status. Without this, Phases 3–7 cannot start.
2. **Webhook subscription — BLOCKED (dashboard-only).**
   Need the sandbox webhook created at https://TEMPORARY-NGROK-HOST/api/webhooks/noah with events Customer, FiatDeposit
   and Transaction. I will start the tunnel and supply the exact host when this step is reached, then close it after
   testing.
3. **Settlement destination — BLOCKED (input).**
   Provide a Base Sepolia address you control (or explicitly authorize a throwaway testnet address) for
   NOAH_SETTLEMENT_ADDRESS; required for the USD virtual account.
4. **Write-flow harness — NOT BUILT.**
   The separate verify:sandbox:writes command with a --confirm safety gate is deferred until KYC and webhook access
   exist, so it cannot become a misleading stub.
5. **Git provenance — BLOCKED.** The checkout has no .git; branch/commit inspection is impossible. Add the project to
   version control before production work.

All temporary exposure has been removed: the app processes are stopped and the ngrok tunnel is closed. The provider KYC
session may remain valid provider-side until its 24-hour expiry; no full URL is retained locally.
