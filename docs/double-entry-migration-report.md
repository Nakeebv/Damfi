# DamFi — Double-Entry Accounting, Migration Repair and Noah Resolution Report

**Date:** 2026-12-06
**Environment:** local production build, PostgreSQL 18, Noah sandbox only.
**Overall verdict:** **PARTIAL — accounting and migrations PASS; provider execution remains BLOCKED.**

No production credential, production endpoint, mainnet transaction or deployment was used. One additional USD 1.00
P2P transfer was posted specifically to test the new double-entry route; no funding was repeated and no historical amount
was altered.

---

## A. Overall verdict

| Area | Verdict |
| --- | --- |
| Double-entry ledger architecture | PASS |
| Historical journal reconstruction and balance preservation | PASS |
| Unbalanced-journal rejection | PASS |
| Drizzle migration history repair | PASS |
| Fresh database initialization | PASS |
| USD account / KYC / pricing / admin regression | PASS |
| P2P regression and idempotency | PASS |
| P2P new double-entry posting | PASS |
| ACH prepare | BLOCKED — provider HTTP 404 ResourceNotFound |
| Fedwire prepare | BLOCKED / NOT VERIFIED |
| NGN prepare | BLOCKED — provider HTTP 500 Unexpected |
| FedNow | NOT AVAILABLE — no customer channel |
| SWIFT | BLOCKED — business-scoped only |
| Conversion | PROVIDER_UNAVAILABLE |
| Webhook delivery | BLOCKED — no dashboard subscription |
| Quote lifecycle | BLOCKED — no provider quote obtained |
| Settlement lifecycle | UNVERIFIED — no provider payout executed |
| Crypto deposit address | PROVIDER_UNAVAILABLE |
| Crypto withdrawal | UNVERIFIED — no crypto balance |
| Git provenance | BLOCKED — directory is not a git repository |

---

## B. Double-entry architecture

Added:

- ledger_accounts — chart of accounts with code, name, type (asset/liability/equity/revenue/expense), currency,
  optional customer owner and system flag.
- journals — append-only journal header with reference, kind, description, status, idempotency key, reversal reference,
  metadata and posting timestamps.
- journal_entries — account, currency, debit and credit, linked to a journal.
- Database constraints: debit >= 0, credit >= 0, exactly one side positive.
- Deferred constraint trigger damfi_journal_balance_guard: at commit, every journal must have equal debits and credits
  in each currency. An intentionally unbalanced journal was rejected and rolled back in testing.

System chart accounts created: sandbox funding source (equity); provider clearing, provider settlement, reconciliation
suspense (assets); DamFi fee revenue (revenue); provider expense and network fee expense (expense). Customer available
balances are per-customer USD liability accounts. Pending customer liabilities are representable but not yet populated
because no provider transaction is pending.

The existing signed transaction rows remain as the customer-facing history/projection. Every new P2P posting writes both
the journal and the projection atomically. Corrections use new reversing journals; no posted journal is edited.

---

## C. Existing balance preservation and reconstruction

Existing history before accounting work:

- 7 transactions: 1 sandbox funding and 3 P2P send/receive pairs.
- tester@damfi.test USD 7,400.35; kelechi@damfi.test USD 1,350.00.

Reconstruction (scripts/reconstruct-double-entry.mjs):

- 4 journals created from the exact existing transaction rows.
- 8 journal entries.
- Funding journal: debit sandbox funding source 8,750.35; credit tester liability 8,750.35.
- Three P2P journals: debit tester liability and credit recipient liability for 1,250, 50 and 50.
- No opening-balance invention; the balances were reproduced exactly from existing transactions.
- All 7 original transaction rows were linked to their journal ID in metadata.

After the targeted double-entry regression transfer of USD 1.00:

- New journal p2p:d9c8d684-8efe-41f8-8675-c70305fea182, entries balanced.
- tester liability 7,399.35; recipient liability 1,351.00; total customer liabilities 8,750.35.
- Sandbox funding source balance -8,750.35 (a source account, not a customer balance).
- 5 journals, 10 entries total.

Database evidence: 0 unbalanced journals; 0 liability-projection mismatches; 0 unlinked historical transactions; no
negative available balances; no empty journals.

---

## D. Drizzle migration journal repair

Before repair: drizzle.__drizzle_migrations existed but contained 0 rows; the original schema had been created outside
Drizzle's journal.

Repair evidence:

- Created a fresh temporary database damfi_fresh_test and ran the maintained migration sequence.
- Fresh database: 11 public tables, 5 applied migration rows, journal balance trigger present.
- Schema comparison with the existing sandbox DB: 100 columns, 27 indexes, 101 constraints and 1 non-internal trigger
  all MATCH.
- Copied the five migration hashes and timestamps from the fresh database into the existing database's migration journal.
- Re-ran drizzle-kit migrate on the existing database; no new migration rows and no schema changes.
- Dropped the temporary fresh database after evidence collection.
- Existing sandbox data intact: users, virtual account, balances, transactions, journals and pricing/audit rows unchanged.

The migration sequence now bootstraps a fresh database and the existing database is recorded as current.

---

## E. ACH exact failure analysis

Discovery PASS: customer-scoped BankAch channel 214eab50-e22b-5e0f-b487-37dc1addee90; form schema returned HTTP 200.

Request: POST /v1/transactions/sell/prepare, content-type application/json, documented form fields supplied
(AccountHolderName, AccountHolderAddress, BankDetails with AccountNumber/BankCode/AccountType, PaymentPurpose).

Response: HTTP 404

    {"Quote":null,"Type":"ResourceNotFound","Detail":"not found"}

Quoted:true produced the same 404. No transaction or ledger row was created. No repeated retries were performed.
Likely missing resource/prerequisite cannot be identified from the error; exact endpoint and method match the current
documentation. Outcome: BLOCKED, support package provided.

---

## F. Fedwire exact failure analysis

Customer-scoped BankFedwire channel a4c3f754-094b-5f73-9da9-e0f1cb367f31 discovered; form schema differs from ACH and
was retrieved. Prepare was not submitted because the ACH prepare failure must be resolved first; no repeated unverified
execution was attempted. Outcome: PARTIAL / BLOCKED, customer eligibility and prepare contract unverified.

---

## G. NGN exact failure analysis

Customer-scoped BankLocal channel 6345a991-0d2d-520e-8d84-f92c9c8c3172 discovered; actual form schema retrieved.
Prepare for 5000 and 2000 NGN returned HTTP 500 Unexpected with Noah correlation IDs:

- b0678b94-8e31-473a-8f2f-4859ba7c3f6c
- 6e74f690-239f-457e-92f3-2f679257e2ec

No ledger/provider transaction was created; no further submissions. Support package documented.

---

## H. FedNow eligibility

Customer-specific US/USD discovery returned BankFedwire and BankAch only. No FedNow channel. Outcome: NOT AVAILABLE.
No substitution with ACH or Fedwire was made.

---

## I. SWIFT eligibility

BankSwift appears in business-scoped discovery (ID 1269c7e1-cd53-5c2e-8cb5-2ca3c5f59675, country XX) but not in the
designated customer-scoped result. Outcome: business-only; customer eligibility/onboarding required. No execution.

---

## J. Conversion capability

Current Noah OpenAPI paths: /prices (quote only), /transactions/sell and /transactions/sell/prepare (crypto-to-fiat
payout), /transactions/withdraw (crypto out), /workflows/* (on-ramp/off-ramp orchestration). No documented endpoint
converts one existing customer balance into another. Outcome: PROVIDER_UNAVAILABLE; customer UI explains the missing
entitlement; no fake quotes.

---

## K. Webhook activation and signed delivery

No sandbox webhook subscription exists; webhook_events count is 0. A fiat-deposit simulation earlier returned
FiatDepositID 265f1973-c400-535a-9f35-43aa97a1e4b6 but no signed event arrived and no ledger credit posted. Local
signature/dedup tests pass (verify:webhooks) but are not provider delivery evidence.

Required action: owner must create the dashboard webhook for Customer, FiatDeposit and Transaction. No registration API
was invented. Outcome: BLOCKED.

---

## L. Quote lifecycle

No prepare request returned Quote, Quote.Expiry or SignedQuote. No quote persistence/expiry can be verified. The
customer review copy now explicitly says a provider quote is requested and no expiry is displayed unless Noah returns
one. No fixed expiry invented. Outcome: BLOCKED for provider reasons.

---

## M. Settlement lifecycle

No provider payout was accepted; no transaction progressed beyond request failure. Existing webhook mapping code maps
settled/failed/pending, but no real lifecycle event has been observed. Not marked working.

---

## N. Pricing and revenue integrity

Central pricing engine and admin pages preserved. ACH version 1 saved with audit; engine examples ACH USD 100 → 2.00,
1,000 → 8.00, 5,000 → 10.00. No customer fee was charged because no transaction can execute; revenue remains zero
recorded customer fees. Provider costs remain separate; the reported USD 2 + 0.05% is unverified and not applied.

---

## O. Crypto workflow

No new crypto provider or fake address was added. Noah still exposes no customer deposit-address API. Crypto withdrawal
remains implemented but unverified due no crypto balance. Crypto-to-fiat automated payout remains unimplemented and
blocked by the same quote/webhook constraints.

---

## P. P2P and USD account regression

- USD account: active, real provider VA, persists.
- Funding: USD 8,750.35 original record preserved.
- Historical P2P amounts and rows preserved.
- New USD 1.00 P2P transfer posted through the double-entry route; same key replay returned duplicate true and did not
  post again; journal is balanced.
- Overdraft, self-transfer and invalid recipient regression: 400/400/404; no balance change.
- Customer balances after tests: tester 7,399.35; recipient 1,351.00.
- Admin ledger page shows chart of accounts and journals; admin access 200, customer access 404.

---

## Q. Tests and browser tests

| Check | Result |
| --- | --- |
| typecheck | PASS |
| lint | PASS |
| build | PASS |
| Playwright | PASS — 115/115 |
| verify:ledger | PASS — 8 invariants |
| verify:webhooks | PASS — local only |
| admin /admin/ledger | PASS — HTTP 200 |
| customer /admin | PASS — HTTP 404 |
| account document | PASS — HTTP 200 (real USD account) |
| fresh database migration | PASS — 5 migrations, schema match |
| existing database migrate | PASS — no-op after journal repair |
| unbalanced journal | PASS — rejected by database |
| P2P regressions | PASS |

---

## R. Remaining Noah support requirements

1. Trace ACH prepare 404 with the supplied package; confirm the missing prerequisite/resource.
2. Confirm Fedwire prepare contract and customer eligibility.
3. Investigate NGN prepare 500 with the two Instance IDs.
4. Confirm whether a conversion API/entitlement exists for this sandbox account.
5. Confirm FedNow is not enabled and SWIFT customer eligibility requirements.
6. Owner action: create the sandbox webhook subscription.

Support package: docs/noah-support-package.md.

---

## S. Files and migrations changed

- src/db/schema.ts — ledger_accounts, journals, journal_entries.
- drizzle/0004_dizzy_wallflower.sql — journal tables, constraints, deferred balance trigger.
- src/lib/double-entry.ts — account/postJournal/reverseJournal helpers.
- src/app/api/transfers/internal/route.ts — balanced P2P journal posting.
- scripts/reconstruct-double-entry.mjs — exact historical reconstruction.
- scripts/verify-double-entry.mjs — invariant checks.
- src/app/admin/ledger/page.tsx and nav — chart of accounts and journal view.
- scripts/sandbox-fund-test-account.mjs — future funding also writes a journal.
- docs/noah-support-package.md, docs/screenshots-accounting/admin-ledger.png.

Migration repair modified only the migration journal rows; no table or data was dropped.

---

## T. Git state and commit

BLOCKED: the working directory is not a git repository; no branch, diff or commit can be verified.

---

## U. Production and mainnet confirmation

No production Noah credential or endpoint was used. No mainnet transaction, production financial write, deployment or
customer-money movement occurred. All provider calls were sandbox-only and failed or remained read-only. Temporary
databases/tunnels were removed. No secret is recorded in this report.
