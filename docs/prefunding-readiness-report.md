# Pre-Funding Closure & Standard Workflow Readiness Report

**Date:** 2026-12-06 · **Environment:** Noah sandbox · **Overall verdict:** PARTIAL (implementation ready; provider-funded execution BLOCKED)

## 1. Executive verdict

| Area | Verdict |
| --- | --- |
| Crypto withdrawal reservation lifecycle | PARTIAL — implemented; no funded crypto balance to execute |
| Bank-onramp destination correction | PARTIAL — UI/document labels corrected; provider destination remains platform-controlled |
| Standard automated-payout readiness | PARTIAL / BLOCKED_PROVIDER_BALANCE — route, quote tables and admin monitor exist; no FormSessionID |
| Quote persistence and expiry | PARTIAL — persistence and server-side expiry implemented; no genuine provider quote obtained |
| Exact asset precision | BLOCKED — ledger numeric scale is 8; 18-decimal assets must not be enabled |
| Admin workflow/rule monitor | PASS (empty state; only persisted provider data shown) |
| Webhook readiness | PARTIAL / BLOCKED — local signature/dedupe/atomic path; no genuine delivery |
| Financial invariants | PASS — unchanged balances/transactions/journals |
| Tests | PASS for all runnable suites |
| Git provenance | BLOCKED — no .git |

## 2. Preflight evidence

- Git: fatal: not a git repository. No initialization performed.
- Users: 3. Transactions: 9. Journals: 5. Journal entries: 10.
- Balances: tester USD 7,399.35; recipient USD 1,351.00.
- Virtual accounts: 1. Webhook events: 0. Migrations before this work: 7.
- Noah business balances: Items=[] (empty).
- Customer model: Standard, Approved.
- Numeric ledger scale: 8 for balances, journal entries and transactions.

## 3. Files and migrations changed

- src/db/schema.ts — provider_quotes, provider_workflows.
- drizzle/0007_ambitious_kingpin.sql — quote/workflow tables (applied; current journal now 8 migrations).
- src/app/api/transfers/crypto/route.ts — shared reserve/settle/release lifecycle, deterministic idempotency, uncertain state.
- src/app/api/payouts/prepare/route.ts — persists SignedQuote/Expiry and returns only quote ID/expiry.
- src/lib/noah.ts — onchain-deposit workflow client contract.
- src/app/api/crypto/workflows/route.ts — Standard workflow creation, quote expiry/consumption, duplicate guard, no fabricated rule/address.
- src/app/admin/workflows/page.tsx and admin nav — quote/workflow monitor; no SignedQuote rendering.
- src/app/app/send/send-client.tsx — crypto withdrawal idempotency and uncertain-state copy.
- src/app/app/receive/receive-client.tsx and document page — platform-settlement warnings.
- scripts/verify-precision.mjs, scripts/verify-workflow-readiness.mjs; package scripts.
- docs/prefunding-readiness-report.md, docs/screenshots-prefunding/.

## 4. Crypto withdrawal lifecycle

Implemented:

1. Validates asset/network/address/amount and KYC.
2. Deterministic idempotency key from customer + asset + network + address + amount + recipient, or explicit header.
3. Projection debit plus reservation journal available -> reserved before provider call.
4. Stable provider Nonce/ExternalID and persisted transaction before submission.
5. Definite 4xx: release reserved -> available and mark failed.
6. Provider 5xx/network/timeout: reservation preserved; transaction phase uncertain; HTTP 202; no automatic retry.
7. Acceptance: reserved -> provider clearing; provider reference stored.
8. Webhook settlement/failure handles reserved/submitted/uncertain phases; failure reverses settlement and releases.
9. Duplicate request returns the existing transaction and does not call the provider again.
10. TravelRule and GrossAmount:true are sent as documented.

Limitation: no crypto balance exists, so no provider withdrawal was executed and no genuine webhook lifecycle was observed. Route-level tests are absent; the generic reserve/settle/release ledger test passes. This is **PARTIAL**, not PASS.

## 5. Bank-onramp destination correction

- The USD bank details are created through POST /workflows/bank-deposit-to-onchain-address with a platform settlement DestinationAddress.
- The receive page now warns that this is a platform settlement workflow, not a personal crypto address or spendable USD balance.
- The account document is titled USD bank deposit details and carries the same warning.
- The conversion page classifies it as SETUP, not AVAILABLE.
- No customer-owned destination model is documented or implemented; no hardcoded wallet/address was added.
- Exact remaining action: bind a verified customer-controlled destination or keep the workflow platform-only; the provider contract does not offer a standalone customer address endpoint.

## 6. Standard automated-payout readiness

Implemented before funding:

- POST /api/crypto/workflows builds the documented QuotedOnchainDepositSourceTriggerInput with SignedQuote, SourceAddress and Network conditions.
- Requires authenticated, KYC-verified owner; both quote lookup and workflow list are customer-scoped.
- Rejects missing, inactive, expired or already-used quotes server-side.
- Persists workflow intent before the provider call with unique ExternalID to prevent duplicate rules.
- Persists only genuine provider RuleID/Conditions[].DestinationAddress on success.
- Definite rejection marks failed; uncertain outcome marks uncertain and returns 202.
- Marks quote consumed only after a successful provider response.
- Admin monitor displays persisted workflow/rule/address/status only.
- No FormSessionID, RuleID or address was fabricated; tables are empty.

Blocked prerequisite: prepare returns 404 get current account balance because Noah business USDC_TEST is empty. Without a FormSessionID, the workflow cannot be created.

## 7. Quote persistence and expiry

- prepare sends Quoted:true, supports XOR FiatAmount/CryptoAmount and PaymentMethodID.
- Returns NextStep, Breakdown, rate, fees and quote metadata.
- SignedQuote is stored server-side and never returned in the API response or admin UI; the client receives only quote ID and expiry.
- Expiry is enforced server-side before workflow creation; expired quote test returns 409 before any provider call.
- Quote consumption is tied to a successful workflow creation.
- No genuine quote was obtained, so amount/asset/payment-method binding has not been proven end-to-end. Duplicate/quote-reuse tests beyond expiry are not complete.

## 8. Asset precision

- Ledger columns remain numeric(30,8).
- Test proves 6-decimal values are exact and an 18-decimal value is rounded to 0.00000000 at scale 8.
- ETH, CELO, FLOW, MATIC and XDAI cannot be credited/debited exactly until a safe migration to a higher scale or integer base-unit storage is implemented and rollback-tested.
- No precision migration was applied; no funded 18-decimal balance exists. Operations for those assets remain disabled in practice.

## 9. Admin workflow/rule monitor

/admin/workflows displays customer reference, RuleID, asset/network, generated destination address, source address, payment method, status, failure classification and timestamps. SignedQuote and provider credentials are never rendered. Current tables are empty, accurately reflecting that no workflow exists.

## 10. Webhook readiness

- Endpoint, ES384 verification, dedupe, atomic event+journal processing and replay safety remain in place.
- 0 genuine webhook events; no dashboard subscription.
- Automated-payout webhook fields (RuleExecutionID/Orchestration) are not yet explicitly mapped.
- Dashboard owner must register Customer, FiatDeposit and Transaction; genuine delivery is required for PASS.

## 11. Exact test results

| Check | Result |
| --- | --- |
| typecheck / lint / build | PASS |
| Playwright | 115/115 PASS |
| verify:ledger | PASS — 5 journals, 10 entries, 0 unbalanced |
| verify:webhooks | PASS — local signed flow + dedupe + cleanup |
| verify:security | 14/14 PASS |
| verify:lifecycle | 8/8 PASS rolled back |
| verify:precision | PASS — 6-decimal exact; 18-decimal flagged BLOCKED |
| verify:workflow | PASS — expired quote 409; no SignedQuote leakage |
| Fresh migrations | PASS — 8 migrations, schema match 140 columns / 34 indexes / 131 constraints / 1 trigger |
| Existing migration | PASS — no-op |

## 12. Before/after financial invariants

| Item | Before | After |
| --- | --- | --- |
| Users | 3 | 3 |
| Transactions | 9 | 9 |
| Journals | 5 | 5 |
| Journal entries | 10 | 10 |
| Tester USD | 7,399.35 | 7,399.35 |
| Recipient USD | 1,351.00 | 1,351.00 |
| Quotes | 0 | 0 (test row removed) |
| Workflows | 0 | 0 |

No funding/P2P was repeated; no new financial transaction was created.

## 13. Remaining external Noah prerequisites

1. Issue USDC_TEST test liquidity to the business account.
2. Confirm Standard automated-payout entitlement for the account.
3. Confirm FedNow/SWIFT customer eligibility and NGN 500 cause.
4. Dashboard owner registers webhooks.
5. Noah confirms conversion/onramp destination model or provides customer-owned destination support.

## 14. Operations still blocked by missing USDC_TEST

- prepare/FormSessionID,
- fixed-rate quote issuance,
- Standard automated-payout workflow creation,
- RuleID and generated deposit address,
- crypto-to-fiat payout execution,
- crypto deposit end-to-end lifecycle,
- webhook lifecycle for automated payout.

## 15. Git provenance

BLOCKED: no .git directory, remote, branch or commit exists. No fake history was created. Owner must restore the repository baseline.
