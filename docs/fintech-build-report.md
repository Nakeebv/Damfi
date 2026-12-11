# DamFi — Noah Conversion, Payment Rails, Pricing and Administration Report

**Date:** 2026-12-05
**Environment:** Noah sandbox only; local production build; PostgreSQL 18; designated customer tester@damfi.test.
**Overall verdict:** **PARTIAL / BLOCKED on provider execution.** No production write, credential or deployment occurred.

---

## A. Executive verdict

| Area | Verdict |
| --- | --- |
| Noah documentation and repository audit | PASS |
| Currency conversion | PROVIDER_UNAVAILABLE — no documented Noah conversion execution API/entitlement |
| ACH | PARTIAL — customer channel and form discovered; provider prepare failed 404 |
| Domestic wire (Fedwire) | PARTIAL — customer channel and distinct form discovered; no successful quote |
| International wire (SWIFT) | BLOCKED — business-scoped only; designated customer not eligible |
| FedNow | NOT AVAILABLE — no channel returned for the customer |
| Quote lifecycle | NOT IMPLEMENTED / BLOCKED — all prepare attempts failed before a quote was issued |
| Settlement lifecycle | UNVERIFIED — no provider webhook subscription; no settled payout |
| Pricing engine | PASS (configuration/calculation); NOT APPLIED to transactions because no rail executes |
| Provider costs | PARTIAL — observed channel fees recorded; commercial USD 2 + 0.05% unverified |
| Admin pricing/channels/health/reconciliation/audit | PASS for actual backed pages |
| Customer US wallet/payout form | PARTIAL — real USD balance and real rail schema, quote blocked |
| Account document | PASS — printable document from the real active USD account |
| P2P and sandbox funding | PASS (from prior verified ledger work) |
| Webhooks | BLOCKED — dashboard subscription absent; no genuine Noah-signed event |

---

## B. Initial audit findings

- No administration surface existed. A separate /admin shell was added behind a server-side admin email allowlist.
- Conversion was hard-coded false in capabilities and rendered a generic unavailable page. No conversion service existed.
- Payout was a generic channel/form/prepare/sell flow. It did not persist quotes, did not map rail-specific pricing, and did not enforce provider quote expiry.
- ACH, Fedwire, SWIFT and FedNow were not individually modelled; rail identity was only the provider channel method.
- The ledger is signed single-entry rows, not a balanced double-entry journal. P2P is atomic and idempotent, but the double-entry schema gap remains.
- Crypto receive has no Noah deposit-address endpoint. Crypto withdrawal exists but had no crypto balance for a live test.
- Webhook verification/dedup code exists, but no subscription was configured, so no provider event was delivered.
- Existing USD virtual account, KYC, P2P, funding and Forest Ledger UI were preserved.

---

## C. Exact reason conversion is unavailable

Noah's current documented API has no endpoint that converts one customer balance into another:

- /prices returns indicative prices only; it does not execute.
- /transactions/sell and /transactions/sell/prepare convert crypto to fiat through a payout channel.
- /transactions/withdraw sends crypto to an external address.
- The hosted-workflow endpoints orchestrate fiat-to-crypto or crypto-to-fiat on-ramps/off-ramps; they are not a customer balance conversion.

Therefore DamFi has no documented provider execution contract to call. This is **PROVIDER_UNAVAILABLE**, not a DamFi feature flag, and it was not simulated.

Customer UI now says conversion is not enabled for the account and explains the missing provider entitlement; the admin provider health page shows the exact technical reason. Admin cannot switch it on.

Required provider action: Noah must confirm a conversion API/entitlement for the configured sandbox account and environment.

---

## D. Is conversion functional? No.

**BLOCKED by provider capability.** No quote, ledger movement or fake conversion was created.

---

## E. What was wrong with ACH

ACH was not a configured rail; it was a provider channel that could appear in a generic list. There was no customer-specific rail mapping, no exact rail form verification and no successful quote.

Actual discovery for the verified customer:

- GET /channels/sell?Country=US&FiatCurrency=USD&CryptoCurrency=USDC_TEST&CustomerID=... → HTTP 200
- Returned BankFedwire and BankAch customer-scoped channels.
- ACH channel ID observed: 214eab50-e22b-5e0f-b487-37dc1addee90
- Channel form requires AccountHolderName, AccountHolderAddress, BankDetails (AccountNumber, routing BankCode, AccountType Checking/Savings) and PaymentPurpose.

With the complete documented form, POST /transactions/sell/prepare returned:

    HTTP 404 {"Quote":null,"Type":"ResourceNotFound","Detail":"not found"}

No provider transaction or ledger debit occurred. The exact provider-side reason is not exposed by the 404 response. This is a provider execution blocker, not a DamFi success.

---

## F. ACH implementation and test result

**PARTIAL / BLOCKED.** Implemented actual customer channel discovery, schema-driven form rendering and channel labels. The UI does not hardcode channel IDs. A complete documented ACH form was submitted to prepare; provider 404. No rail is marked working.

---

## G. What was wrong with wire

Wire was treated identically to ACH. The provider returns a distinct BankFedwire channel (ID e9480746-e6d8-5ebd-b010-3ab34d209e1a in the business-scoped result) and a distinct form schema. No quote was successfully generated, so no wire execution was attempted and no fees or settlement were invented.

---

## H. Domestic wire test result

**PARTIAL / BLOCKED.** Customer-scoped BankFedwire channel discovered. The UI renders the provider's Fedwire schema (account holder type, address, bank details, payment purpose). Prepare was not successful; no settlement test.

---

## I. International SWIFT

**BLOCKED / BUSINESS-ONLY.** BankSwift appeared in the business-scoped channel result (channel 1269c7e1-cd53-5c2e-8cb5-2ca3c5f59675, country XX). The designated customer-scoped US/USD query did not return SWIFT. No BIC/intermediary payload or customer execution was attempted.

---

## J. FedNow

**NOT AVAILABLE.** The designated customer US/USD channel query returned only BankFedwire and BankAch. No FedNow channel exists in the observed customer response; the UI does not claim instant FedNow capability.

---

## K. Quote endpoint and lifecycle

The only documented payout quote endpoint used is POST /transactions/sell/prepare. The existing route forwards ChannelID, CryptoCurrency, CustomerID, FiatAmount and Form. A quoted request can return Quote.Expiry and SignedQuote only when the provider completes all form steps; no request reached that state.

Statuses: **NOT IMPLEMENTED / BLOCKED**. No quote was successfully obtained, so no quote ID, expiry, binding or reconfirmation could be verified. The misleading customer note was corrected to explain that a provider quote is requested at review and that no expiry is shown unless Noah returns one. Do not claim quote expiry works.

---

## L. Quote expiry and reconfirmation tests

**NOT RUN.** Provider prepare failed before returning a quote. No fake fixed-five-minute expiry was introduced.

---

## M. Provider status mapping and settlement

Existing webhook mapping: FiatDeposit Settled → completed; Failed → failed; other statuses → pending. Transaction Settled → completed; Failed → failed and ledger refund. Returned/reversed statuses are not separately mapped (schema has only pending/completed/failed).

Provider lifecycle evidence: **UNVERIFIED** for payouts because no provider transaction was created. The only actual provider event test was a sandbox deposit simulation, which created FiatDepositID 265f1973-c400-535a-9f35-43aa97a1e4b6 but no webhook and no ledger credit. No completed payout was claimed.

---

## N. Noah processing fees and verification

Observed sandbox channel fee configurations (2026-12-05):

| Rail | Fee pct | Fixed | Limits |
| --- | --- | --- | --- |
| ACH customer channel | 0.03% | 0 | min 0, max 1,000,000 |
| Fedwire customer channel | 0.03% | 20 | min 20, max 5,000,000 |
| SWIFT business channel | 0.15% | 35 | business-scoped |
| NGN BankLocal customer channel | 0.2% | 0 | min 1,487.7 NGN |

These are provider channel fees, not DamFi revenue. The reported commercial fee of USD 2 + 0.05% with 1–2 business days processing is recorded as **unverified commercial input** and is not applied automatically to any rail.

---

## O. DamFi pricing engine and administration

Implemented:

- Central server-side pricing module with percentage, flat, min fee, max fee, min/max amount, versioning, effective date and audit.
- Initial ACH/FedNow 0.8% min USD 2 max USD 10; domestic/international wire flat USD 20; FX 0.75%; crypto conversion 1.4%; crypto withdrawal 3%.
- Database tables pricing_rules and admin_audit_logs (migration 0003).
- /admin/pricing with versioned save action, required reason, old/new audit entry, bounds validation.
- /admin/provider-costs, /admin/revenue, /admin/payment-channels, /admin/provider-health, /admin/reconciliation and /admin/audit.
- Saved ACH version 1 as ada@damfi.test with audit row: before null, after {pct 0.8, flat 0, minFee 2, maxFee 10, version 1}, reason recorded.
- Pricing engine check rendered ACH: USD 100 → 2.00, USD 1,000 → 8.00, USD 5,000 → 10.00; FedNow same.

Pricing is **not applied** to a transaction because no payout rail or conversion can currently execute at Noah. Revenue page therefore shows zero recorded customer fees; no revenue was fabricated. Admin cannot enable a rail Noah has not authorized.

---

## P. Provider channel synchronization

/admin/payment-channels performs live business-scoped channel reads for US/USD and NG/NGN, displays actual channel IDs, methods, fee config and limits, and labels the response business-scoped. A separate observed rail registry records customer-specific findings and exact evidence. Channel IDs are never hardcoded in the customer flow.

---

## Q. Money-flow explanation and destinations

- USD virtual account: customer-specific Noah virtual account issued in the customer's name; provider VirtualAccountID and PaymentMethodID persisted. ACH deposit would settle from the provider to that account configuration.
- ACH/Fedwire/SWIFT payouts: the provider's sell workflow would convert customer crypto to fiat and send to the beneficiary through the selected channel. DamFi does not hold a treasury balance or count it as customer funds.
- NGN BankLocal payout: provider channel exists, prepare returns 500; no destination or settlement was reached.
- Conversion: no provider execution path; no destination.
- P2P: internal DamFi ledger only; no Noah call.
- Sandbox funding: internal ledger credit only; not a Noah deposit and not counted as provider money.
- No provider master/treasury balance was re-labelled as a customer balance.

---

## R. Account issuance and document

The real active USD virtual account was used. A DamFi-printed account details page was implemented at /app/receive/document with the real account holder, account number, routing number, bank, bank address, rail and active status, plus explicit non-bank and not-an-official-bank-letter disclaimers. Playwright generated an A4 PDF (81,272 bytes). No fake account letter or sample PDF was turned into a valid bank document. The receiving UI links to it.

---

## S. Ledger and reconciliation

- Funding and P2P entries are the only financial rows; no provider payout was settled.
- P2P balances after tests: tester USD 7,400.35; recipient USD 1,350.00; 7 transaction rows in the clean run.
- Admin reconciliation shows actual pending transactions (0) and webhook events (0). It does not auto-resolve anything.
- The ledger remains signed single-entry rows, not a true double-entry journal. Idempotency is enforced by a unique transaction key; P2P debit/credit/rows are atomic.
- No duplicate credit or debit occurred in the final P2P evidence.

---

## T. P2P results (preserved)

- Funding transaction: 1960e86a-4b20-4e95-abaf-f7a99d9b86f1, USD 8,750.35, source INTERNAL_SANDBOX_TEST_FUNDING.
- P2P transfer: 1e43ea62-0da2-44cf-afa0-72a00c5c3c14, USD 1,250.00.
- Same-key replay returned duplicate true and did not debit again.
- Concurrent 2×USD 50 succeeded; overdraft, self-transfer and invalid recipient rejected.
- Recipient sees sender handle/reference; sender sees recipient.

---

## U. Security and permissions

- Provider credentials remain server-only; no secret is printed in this report or rendered in admin pages.
- Admin access uses a server-side email allowlist (DAMFI_ADMIN_EMAILS or internal allowlist). Browser test: admin ada@damfi.test HTTP 200; customer tester@damfi.test /admin HTTP 404.
- Sandbox funding script refuses production, requires explicit flag and --confirm, and is idempotent.
- No production credential, endpoint, write or deployment was used.

---

## V. Files and migrations changed

- src/db/schema.ts — pricing_rules, admin_audit_logs; earlier idempotency/KYC columns.
- drizzle/0003_rainy_blade.sql — pricing and audit tables (applied locally with drizzle-kit push).
- src/lib/pricing.ts, src/lib/provider-costs.ts, src/lib/conversion.ts, src/lib/rail-capabilities.ts, src/lib/provider-health.ts, src/lib/admin-access.ts.
- src/app/admin/** — shell, overview, pricing, provider costs, revenue, payment channels, provider health, reconciliation, audit.
- src/app/app/swap/page.tsx — accurate conversion reason.
- src/app/app/receive/document/page.tsx, src/components/print-document-button.tsx, Receive link.
- src/app/app/send/send-client.tsx — rail label and accurate quote copy; home-country default.
- Tests/evidence: docs/screenshots-fintech/, this report.

---

## W. Tests and build results

| Check | Result |
| --- | --- |
| npm run typecheck | PASS |
| npm run lint | PASS |
| npm run build | PASS |
| npm run test:e2e | PASS — 115/115 |
| Admin access / unauthorized check | PASS — 200 for admin, 404 for customer |
| Admin pricing save + audit | PASS — DB version 1 and immutable audit row |
| Pricing engine examples | PASS — ACH 2.00 / 8.00 / 10.00 |
| Account document PDF | PASS — 81,272 bytes from real account |
| ACH channel/form discovery | PASS |
| ACH prepare | BLOCKED — provider 404 ResourceNotFound |
| Fedwire channel/form discovery | PASS |
| NGN channel/form discovery | PASS |
| NGN prepare | BLOCKED — provider 500 Unexpected, instances b0678b94… and 6e74f690… |
| FedNow discovery | NOT OFFERED |
| SWIFT customer eligibility | BUSINESS-ONLY |
| Conversion | PROVIDER_UNAVAILABLE |
| Real provider webhook | BLOCKED — no subscription |
| Live payout settlement | UNVERIFIED |

---

## X. Remaining blockers

1. **Noah conversion execution contract/entitlement** — required. Current API has no execution endpoint.
2. **ACH/Fedwire prepare** returns provider 404 with a complete documented form. Noah support/account manager must investigate; no retry loop is enabled.
3. **FedNow** is not offered for the designated customer/channel query.
4. **SWIFT** is business-scoped only; customer eligibility must be granted or a different customer used.
5. **NGN prepare** returns provider HTTP 500; provide Noah correlation instances b0678b94-8e31-473a-8f2f-4859ba7c3f6c and 6e74f690-239f-457e-92f3-2f679257e2ec.
6. **Webhook subscription** is dashboard-only; without it, settlement and reconciliation cannot be proven. A temporary tunnel was tested and closed.
7. **Crypto deposit addresses** are not provided by Noah; no address was fabricated.
8. **Crypto withdrawal** lacks a crypto ledger balance for a live test.
9. **Quote persistence/expiry** cannot be verified because no prepare returned a quote.
10. **Double-entry journal and migration journal** gaps remain.
11. Provider costs USD 2 + 0.05% are unverified commercial input and are not applied automatically.

---

## Y. Production confirmation

No production Noah credential, production endpoint, mainnet transaction, live customer money movement or deployment occurred. All provider writes were sandbox-scoped or intentionally refused by the provider. Temporary tunnels/proxies were closed. No real customer data was used beyond the designated synthetic sandbox test account.

**Screenshots:** docs/screenshots-fintech/ (admin rail registry, admin pricing, user conversion reason, US rail form, wallet, reconciliation).
