# Banking Test Evidence

**Date:** 2026-12-06 · **Environment:** sandbox/local production build · **Financial state unchanged this milestone**

## Baseline

| Check | Result |
| --- | --- |
| Users / transactions / journals / entries | 3 / 9 / 5 / 10 |
| Customer balances | tester USD 7,399.35; recipient USD 1,351.00 |
| Migrations applied | 5 before this milestone |
| Existing Playwright | 115/115 PASS |
| Ledger verification | PASS |
| Git | not a repository |

## Final checks

| Check | Result |
| --- | --- |
| typecheck | PASS |
| lint | PASS |
| production build | PASS |
| Playwright | 115/115 PASS |
| npm run verify:ledger | PASS — 5 journals, 10 entries, 0 unbalanced, 0 mismatches, 0 unlinked, 0 negative, 0 empty, unbalanced rejected |
| npm run verify:webhooks | PASS — signed deposit, dedup, replay, contradicting event inert, Customer status |
| npm run verify:security | PASS — 14/14 |
| Fresh DB migrations | PASS — 7 migrations; 104 columns, 29 indexes, 106 constraints, 1 trigger match |
| Existing DB migrate | PASS — no-op after journal repair |
| Customers after webhook fixture cleanup | 3 users; no webhook-verify user |
| Transactions after cleanup | 9 (unchanged) |
| Journals after cleanup | 5 (unchanged) |
| Balances | tester 7,399.35; recipient 1,351.00 (unchanged) |

## Security checks (`npm run verify:security`)

- unauthenticated wallet 401; unauthenticated transactions 401; unauthenticated admin 404
- customer login 200; authenticated wallet returns own balances only
- customer admin page 404
- cross-origin transfer 403
- unsigned webhook 401; invalid signature 401
- security headers present; authenticated API private, no-store
- login rate limit returns 429 (isolated forwarded IP; bucket removed after test)

## Webhook checks

- signed FiatDeposit accepted (HTTP 200)
- settled deposit credits USD 5.25 in a balanced journal
- duplicate event returns duplicate true and cannot credit twice
- contradicting event accepted but inert
- signed Customer event updates verification state
- test fixture cleaned up: synthetic user, transaction, journal, entries and account removed

## Provider checks (actual sandbox)

- KYC: verified
- USD virtual account: real account; PDF 200
- ACH: channel + full form -> HTTP 404 ResourceNotFound
- NGN: channel + form -> HTTP 500 Unexpected; instances b0678b94…, 6e74f690…
- Fedwire: channel + form discovered; prepare not submitted
- FedNow: no customer channel
- SWIFT: business-scoped only
- Conversion: no documented execution endpoint
- Webhooks: 0 real provider events (no subscription)

## Payout lifecycle test (rolled back)

`npm run verify:lifecycle` passes 8/8 checks:

- reserve journal available -> reserved balances
- settle journal reserved -> provider clearing balances
- release journal reserved -> available balances
- partial settle/release leaves provider claim USD 1, released reserve USD 0, net customer debit USD 1
- no synthetic journal residue remains (transaction rolled back)

The payout route now reserves before the provider call; definite 4xx releases, 5xx/network/timeout leaves the reservation and marks the transaction uncertain. The crypto-withdrawal route still uses a direct available -> provider-clearing journal; its reservation lifecycle remains unverified because no funded crypto balance exists.

Final Playwright: 115/115 PASS (3.5m). Security: 14/14 PASS. Webhooks: PASS. Ledger: 5 journals / 10 entries, unchanged.

## 2026-12-06 docs-audit evidence

| Check | Result |
| --- | --- |
| Noah sitemap pages retrieved | 110 / 110 (74 Markdown, 36 HTML fallback) |
| Current OpenAPI | v0.1.3, 28 paths, 189 schemas, SHA-256 ed972e55… |
| Customer model | Standard, Approved |
| Business balances | empty |
| Corrected prepare | HTTP 404 Action=get current account balance, instance 9a4753ff…; mapped to provider_balance_required 409 |
| Crypto catalogue UI | 14 assets / 25 network routes, all zero |
| Conversion UI | four distinct products |
| Admin treasury | business balances separated, empty |
| Playwright | 115/115 PASS |
| ledger / webhooks / security / lifecycle | PASS |
| Financial state | 3 users, 9 transactions, 5 journals, balances 7,399.35 / 1,351.00 unchanged |


## 2026-12-06 pre-funding verification

| Check | Result |
| --- | --- |
| typecheck / lint / build | PASS |
| Playwright | 115/115 PASS |
| verify:ledger | PASS |
| verify:webhooks | PASS |
| verify:security | 14/14 PASS |
| verify:lifecycle | 8/8 PASS |
| verify:precision | PASS; 18-decimal assets BLOCKED at scale 8 |
| verify:workflow | PASS; expired quote 409; no SignedQuote leak |
| Fresh migrations | PASS — 8 migrations, schema match |
| Financial state | unchanged: 9 transactions, 5 journals, USD 7,399.35 / 1,351.00 |


## 2026-12-06 Send separation verification

- npm run verify:send: internal route has no noah/prepare/quote/FormSession/SignedQuote dependency.
- Internal Send review made zero /api/transfers, /api/payouts or /api/crypto requests.
- Bank payout and on-chain withdrawal are separate routes.
- Idempotent replay returned duplicate true; self/invalid/insufficient rejected.
- Financial rows unchanged: transactions 9, journals 5, balances 2.
- Playwright: 115/115 PASS after the split.

## No repeats / no fixtures presented as live

- No sandbox funding and no P2P transfer was repeated in this milestone.
- Webhook test is a local signed fixture; it is cleaned up and was never represented as a live deposit.
- No mock provider response is used as evidence of live rail capability.